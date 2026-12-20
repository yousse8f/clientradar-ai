from .db import *
from collections import Counter
from datetime import timedelta
import json, smtplib, ssl
from email.message import EmailMessage


def summary(c, period, brief=False):
    local = datetime.now(cairo)
    cutoff = (
        (
            local.replace(hour=0, minute=0, second=0, microsecond=0)
            - timedelta(days={"daily": 0, "weekly": 6, "monthly": 29}[period])
        )
        .astimezone(timezone.utc)
        .isoformat()
    )

    def recent(t, *columns):
        return [
            dict(x)
            for x in c.execute(
                sa.select(*(columns or (t,))).where(t.c.created >= cutoff)
            ).mappings()
        ]

    listings = recent(opps)
    sc = {
        x["opportunity"]: x
        for x in c.execute(
            sa.select(scores).join(opps).where(opps.c.created >= cutoff)
        ).mappings()
    }
    channels = recent(contacts, contacts.c.status)
    from .ranking import candidate

    relevant = [o for o in listings if candidate(o, sc[o["id"]]["breakdown"])]
    unique = len({o["company"] for o in relevant})
    target = config(c)["target"] * {"daily": 1, "weekly": 7, "monthly": 30}[period]
    distribution = Counter(o["market"] for o in listings)
    base = dict(
        since=cutoff,
        companies=len(recent(companies, companies.c.id)),
        new=len(listings),
        relevant=unique,
        matching_listings=len(relevant),
        target=target,
        rejected=sum(x["breakdown"].get("Decision") == "Rejected" for x in sc.values()),
        unverified=sum(x["breakdown"].get("Decision") == "Review" for x in sc.values()),
        completion=round(len(relevant) * 100 / target, 1),
        published=sum(
            x["status"] in ("Published", "Domain Valid", "Verified") for x in channels
        ),
        verified=sum(x["status"] == "Verified" for x in channels),
        markets=distribution,
        demand=dict(
            Counter(
                n for o in listings for n in sc[o["id"]]["breakdown"]["Matched"]
            ).most_common()
        ),
    )
    if brief:
        return base
    ai = recent(requests, requests.c.error, requests.c.tokens)
    runs = recent(jobs)
    return dict(
        **base,
        allocation=one(c, profile, owner=1).markets,
        analyzed=len({x["company"] for x in recent(research, research.c.company)}),
        top=sorted(
            [
                dict(title=o["title"], url=o["url"], score=sc[o["id"]]["total"])
                for o in listings
            ],
            key=lambda x: -x["score"],
        )[:10],
        stages=Counter(o["status"] for o in listings),
        won=sum(o["status"] == "Won" for o in listings),
        sources=Counter(x["source"] for x in recent(evidence, evidence.c.source)),
        conversion_percent=round(
            100 * sum(o["status"] == "Won" for o in listings) / len(listings), 2
        )
        if listings
        else None,
        source_errors=sum(len(j["errors"]) for j in runs),
        duplicates=sum(j["stats"].get("duplicates", 0) for j in runs),
        ai_requests=len(ai),
        ai_failed=sum(bool(a["error"]) for a in ai),
        tokens=sum(a["tokens"] or 0 for a in ai),
        jobs=Counter(j["status"] for j in runs),
        processing_seconds=sum(
            (
                datetime.fromisoformat(j["updated"])
                - datetime.fromisoformat(j["created"])
            ).total_seconds()
            for j in runs
        ),
        database=c.dialect.name,
    )


def generate(c, period):
    data = summary(c, period)
    add(c, reports, period=period, data=data)
    return data


def deliver(data):
    msg = EmailMessage()
    msg["To"] = env("OWNER_EMAIL")
    msg["From"] = env("SMTP_USER")
    msg["Subject"] = "ClientRadar daily report"
    msg.set_content(json.dumps(data, indent=2))
    with smtplib.SMTP_SSL(
        env("SMTP_HOST"),
        int(env("SMTP_PORT", "465")),
        context=ssl.create_default_context(),
        timeout=20,
    ) as smtp:
        smtp.login(env("SMTP_USER"), env("SMTP_PASSWORD"))
        smtp.send_message(msg)
