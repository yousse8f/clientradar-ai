import time, re, threading, os, ipaddress, socket
from urllib.parse import urlsplit
from html import unescape
import httpx, feedparser
from bs4 import BeautifulSoup
from pydantic import BaseModel

boards = {
    "greenhouse": "https://boards-api.greenhouse.io/v1/boards/{}/jobs?content=true",
    "lever": "https://api.lever.co/v0/postings/{}?mode=json",
    "ashby": "https://api.ashbyhq.com/posting-api/job-board/{}",
    "hn": "https://hn.algolia.com/api/v1/search?tags=comment,story_{}&hitsPerPage=100",
}
gated = "Y Combinator|Wellfound|Product Hunt|GitHub|Reddit|LinkedIn|Upwork|Fiverr|Crunchbase|Remote OK|Stack Overflow".split(
    "|"
)


def safe(url):
    u = urlsplit(url)
    if (
        u.scheme != "https"
        or not u.hostname
        or u.username
        or u.password
        or u.port not in (443, None)
        or "\\" in url
        or any(ch.isspace() for ch in url)
    ):
        raise ValueError("HTTPS required")
    return u.hostname.lower().removeprefix("www.")


def endpoint(kind, board):
    if kind == "hn" and not board.isascii() or kind == "hn" and not board.isdigit():
        raise ValueError("Thread id required")
    if kind in boards and re.fullmatch(r"[\w-]{1,90}", board):
        return boards[kind].format(board)
    if kind in [
        "jobs",
        "funding",
        "launch",
        "freelance",
        "directory",
        "company",
        "contact",
        "careers",
        *gated,
    ] and board in os.getenv("AUTHORIZED_URLS", "").split(","):
        safe(board)
        return board
    raise ValueError("Use board slug or operator-approved HTTPS URL")


cache = {}
last = {}
mutex = threading.Lock()


def fetch(url):
    host = urlsplit(url).hostname
    safe(url)
    with mutex:
        if url in cache and time.monotonic() - cache[url][0] < 900:
            return cache[url][1]
        for addr in socket.getaddrinfo(host, 443):
            if not ipaddress.ip_address(addr[4][0]).is_global:
                raise ValueError("Non-public host")
        for i in range(3):
            time.sleep(max(0, last.get(host, 0) + 2 - time.monotonic()))
            last[host] = time.monotonic()
            try:
                with httpx.stream("GET", url, timeout=15, trust_env=False) as r:
                    r.raise_for_status()
                    buf = bytearray()
                    for chunk in r.iter_bytes():
                        buf.extend(chunk)
                        if len(buf) > 16000000:
                            raise ValueError("Response too large")
                    if len(cache) >= 4:
                        cache.pop(next(iter(cache)))
                    cache[url] = (time.monotonic(), bytes(buf))
                    return bytes(buf)
            except (httpx.TransportError, httpx.HTTPStatusError) as e:
                if (
                    i == 2
                    or isinstance(e, httpx.HTTPStatusError)
                    and e.response.status_code < 500
                ):
                    raise
                time.sleep(2**i)


def plain(s):
    return BeautifulSoup(unescape(s or ""), "html.parser").get_text(" ", strip=True)


class Item(BaseModel):
    title: str
    url: str
    body: str
    location: str = ""
    category: str = "job"
    company: str = ""
    facts: dict = {}


def parse(kind, raw, url):
    import json

    if kind in boards:
        d = json.loads(raw)
        if kind == "hn":
            for x in d["hits"]:
                body = plain(x["comment_text"])
                if (
                    not re.match(
                        r"^Ask HN: Who is hiring\?", x.get("story_title") or "", re.I
                    )
                    or "|" not in body
                    or not re.search(
                        r"\b(hiring|apply|open roles|we.re looking for)\b", body, re.I
                    )
                ):
                    continue
                yield Item(
                    company=body.split("|")[0].strip()[:100],
                    title=body[:110],
                    url="https://news.ycombinator.com/item?id=" + x["objectID"],
                    body=body,
                    category="request",
                )
        elif kind == "lever":
            for x in d:
                yield Item(
                    title=x["text"],
                    url=x["hostedUrl"],
                    body=plain(x["description"] + " " + x.get("additional", "")),
                    location=x["categories"].get("location") or "",
                )
        else:
            for x in d["jobs"]:
                if x.get("isListed", True):
                    loc = x.get("location") or ""
                    yield Item(
                        title=x["title"],
                        url=x.get("absolute_url") or x["jobUrl"],
                        location=loc.get("name", "") if isinstance(loc, dict) else loc,
                        body=plain(x.get("content") or x.get("descriptionPlain")),
                    )
    elif kind == "company":
        soup = BeautifulSoup(raw, "html.parser")
        facts = {}
        desc = soup.select_one('meta[name="description"]')
        if desc:
            facts["description"] = desc.get("content", "")[:1200]
        for tag in soup.select('script[type="application/ld+json"]'):
            try:
                data = json.loads(tag.string or "{}")
            except ValueError:
                continue
            nodes = (
                data
                if isinstance(data, list)
                else data.get("@graph", [data])
                if isinstance(data, dict)
                else []
            )
            for node in nodes:
                if not isinstance(node, dict) or node.get("@type") not in (
                    "Organization",
                    "Corporation",
                    "LocalBusiness",
                ):
                    continue
                if not node.get("url") or safe(node["url"]) != safe(url):
                    continue
                for k in ("description", "foundingDate", "industry", "slogan"):
                    if isinstance(node.get(k), str):
                        facts[k] = node[k][:1200]
                address = node.get("address")
                if isinstance(address, dict):
                    for k in ("addressCountry", "addressLocality"):
                        if isinstance(address.get(k), str):
                            facts[k] = address[k][:120]
                size = node.get("numberOfEmployees")
                if isinstance(size, dict):
                    for k in ("minValue", "maxValue", "value"):
                        if isinstance(size.get(k), int):
                            facts["employees_" + k] = size[k]
        if not facts:
            raise ValueError("No structured organization data")
        yield Item(
            title="Company profile",
            category="company",
            url=url,
            body=json.dumps(facts),
            facts=facts,
        )
    elif kind in ("contact", "careers"):
        soup = BeautifulSoup(raw, "html.parser")
        if kind == "contact":
            yield Item(
                title="Official contact",
                url=url,
                body=plain(str(soup))
                + " "
                + " ".join(a["href"][7:] for a in soup.select('a[href^="mailto:"]')),
                category="contact",
            )
        else:
            for tag in soup.select('script[type="application/ld+json"]'):
                data = json.loads(tag.string or "{}")
                for x in data if isinstance(data, list) else [data]:
                    if x.get("@type") == "JobPosting":
                        yield Item(
                            title=x["title"],
                            url=x.get("url") or url,
                            body=plain(x["description"]),
                        )
    else:
        feed = feedparser.parse(raw)
        if not feed.version:
            raise ValueError("Expected approved RSS or Atom feed")
        for x in feed.entries:
            yield Item(
                title=x.title,
                url=x.link,
                body=plain(x.get("summary", "")),
                category={
                    "jobs": "job",
                    "freelance": "freelance",
                    "funding": "funding",
                    "launch": "launch",
                }.get(kind, "research"),
            )
