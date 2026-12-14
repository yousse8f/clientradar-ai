from .db import *
from research_engine.sources import safe, fetch, parse, endpoint
import hashlib, re


def hashtext(text):
    return hashlib.sha256(text.encode()).hexdigest()


def remote(text):
    t = text.lower()
    if re.search(
        r"(us|usa|u\.s\.|uk|canada|europe|emea|eu|united states|india)[ -]only|must (be|reside|live)|work authorization|authorized to work|remote\s*[-(,:/ ]+\s*(us\b|usa|uk\b|europe|canada|united states|emea|india)",
        t,
    ):
        return "Restricted / check"
    if re.search(r"\b(remote|distributed)\b", t):
        if re.search(
            r"worldwide|anywhere in the world|globally remote|global remote|remote anywhere",
            t,
        ):
            return "Worldwide signal"
        return "Remote / unknown"
    return "Unknown"


def market(loc):
    for region, pattern in {
        "US": r"us|usa|united states|new york|san francisco",
        "UK": "uk|united kingdom|london",
        "Canada": "canada|toronto",
        "Australia": "australia|sydney",
        "EU": "eu|germany|france|netherlands|spain|ireland|sweden|denmark|finland|italy|poland|portugal|belgium|austria|greece",
        "Egypt": "egypt",
        "UAE": "uae|dubai",
        "Singapore": "singapore",
        "Saudi Arabia": "saudi arabia",
        "Switzerland": "switzerland",
        "Norway": "norway",
    }.items():
        if re.search(r"\b(" + pattern + r")\b", loc, re.I):
            return region
    return "Unknown"


def ingest(c, s, x):
    from .ranking import rank
    from .verify import publish

    safe(x.url)
    company = s.company
    if "@" in x.company or "@" in x.location or "@" in x.url:
        return "skipped"
    if x.company:
        key = "hn:" + hashtext(x.company.casefold())
        found = one(c, companies, domain=key)
        company = found.id if found else add(c, companies, name=x.company, domain=key)
    if x.category == "company":
        if one(c, companies, id=company).domain != safe(x.url):
            raise ValueError("Official site required")
        facts = {k: v for k, v in x.facts.items() if "@" not in str(v)}
        edit(
            c, companies, company, facts={**facts, "source": x.url, "collected": now()}
        )
        return "pages"
    if x.category == "contact":
        publish(c, company, x.url, x.body)
        return "pages"
    text = re.sub(r"\S+@\S+", "[redacted]", x.body)[:30000]
    title = re.sub(r"\S+@\S+", "[redacted]", x.title)[:250]
    key = hashtext(
        str(company) + "|" + x.url.split("?utm_")[0] + "|" + title.casefold().strip()
    )
    existing = one(c, opps, fingerprint=key)
    fields = dict(
        location=x.location,
        remote=remote(title + " " + x.location + " " + text),
        market=market(x.location),
    )
    if existing:
        oid = existing.id
        edit(c, opps, oid, **fields)
    else:
        oid = add(
            c,
            opps,
            company=company,
            title=title,
            url=x.url,
            category=x.category,
            fingerprint=key,
            status="New",
            adjustment=0,
            feedback=0,
            **fields,
        )
    body = title + " " + x.location + " " + text
    digest = hashtext(body)
    if not one(c, evidence, opportunity=oid, digest=digest):
        add(
            c,
            evidence,
            opportunity=oid,
            url=x.url,
            source=s.id,
            body=body,
            digest=digest,
        )
        c.execute(signals.delete().where(signals.c.opportunity == oid))
        add(
            c,
            signals,
            opportunity=oid,
            label=x.category,
            mode="listing" if x.category in ["job", "freelance"] else "review",
        )
        for label, pattern in {
            "Backend": "backend|back-end",
            "Cloud": "aws|azure|cloud|gcp",
            "DevOps": "devops|kubernetes|docker",
            "Mobile": "android|ios|mobile",
            "MVP": "mvp",
            "Integration": "api|integration",
            "Data": "postgres|database|sql",
            "Contract": "contractor|freelance",
            "Expansion": "expanding|team growth",
            "Collaboration": "collaborat(e|ion)",
        }.items():
            if re.search(r"\b(" + pattern + r")\b", body, re.I):
                add(c, signals, opportunity=oid, label=label, mode="keyword")
    if x.category in ["job", "freelance"] and not one(
        c, contacts, company=company, channel=x.url
    ):
        add(
            c,
            contacts,
            company=company,
            channel=x.url,
            url=x.url,
            status="Published",
            checked=now(),
        )
    rank(c, oid)
    return "duplicates" if existing else "new"


def collect(s):
    url = endpoint(s.kind, s.board)
    return list(parse(s.kind, fetch(url), url))
