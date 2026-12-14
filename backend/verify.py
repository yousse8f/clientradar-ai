from .db import *
import re
from datetime import timedelta
import dns.resolver
from email_validator import validate_email, EmailNotValidError
from research_engine.sources import safe


def validate(address, domain):
    try:
        email = validate_email(address, check_deliverability=False).normalized
    except EmailNotValidError:
        return "Invalid", "Syntax"
    if email.split("@")[1] != domain:
        return "Uncertain", "Domain mismatch"
    try:
        mx = dns.resolver.resolve(domain, "MX", lifetime=4)
        if any(str(r.exchange) != "." for r in mx):
            return "Domain Valid", "Published with MX, mailbox untested"
        return "Invalid", "Null MX"
    except dns.resolver.NXDOMAIN:
        return "Invalid", "No domain"
    except dns.exception.DNSException:
        return "Uncertain", "MX unavailable"


def publish(c, company, url, body):
    domain = one(c, companies, id=company).domain
    if domain != safe(url):
        raise ValueError("Official site required")
    for addr in [
        url,
        *sorted(
            set(
                re.findall(
                    r"(?<![\w.+-])(?:jobs|careers|info|business|contact|hello|hiring|talent|recruitment|partnerships)@[\w.-]+\.[a-z]{2,}",
                    body.lower(),
                )
            )
        )[:12],
    ]:
        if addr != url and not addr.endswith("@" + domain):
            continue
        status, detail = (
            ("Published", "Official page") if addr == url else validate(addr, domain)
        )
        old = one(c, contacts, company=company, channel=addr)
        if old:
            cid = old.id
            if old.status == "Verified" and status == "Domain Valid":
                status = "Verified"
            edit(c, contacts, cid, status=status, checked=now(), url=url)
            add(c, checks, contact=cid, status="Duplicate", detail="Merged publication")
        else:
            cid = add(
                c,
                contacts,
                company=company,
                channel=addr,
                status=status,
                checked=now(),
                url=url,
            )
        add(c, checks, contact=cid, status=status, detail=detail)


def purge(c):
    cutoff = (
        datetime.now(timezone.utc) - timedelta(days=config(c)["retention"])
    ).isoformat()
    if c.execute(contacts.delete().where(contacts.c.created < cutoff)).rowcount:
        from .ranking import rescore

        rescore(c)
