from .db import *
import re

aliases = {
    "backend engineering": "backend|back-end",
    "full stack development": "full.stack",
    "rest apis": "restful|rest api",
    "database engineering": "database|sql",
    "mobile development": "mobile",
    "cloud infrastructure": "cloud|azure|gcp",
    "api integration": "api|integration",
    "saas development": "saas",
    "mvp development": "mvp",
    "ai integration": "llm|machine learning|ai",
    "workflow automation": "automation",
    "postgresql": "postgresql|postgres",
}


def match(names, text):
    return [
        n
        for n in names
        if re.search(
            r"\b(?:" + aliases.get(n.lower(), re.escape(n)) + r")\b", text, re.I
        )
    ]


def calculate(weights, values, adjustment):
    parts = dict(
        zip(
            ["Skills", "Need", "Remote", "Growth", "Contact"],
            [round(w * v, 1) for w, v in zip(weights, values)],
        )
    )
    parts["Adjustment"] = adjustment
    total = max(0, min(100, round(sum(parts.values()))))
    return total, parts


def rank(c, oid):
    o = one(c, opps, id=oid)
    body = rows(c, evidence, opportunity=oid)[0]["body"]
    names = match([s["name"] for s in rows(c, skills)], body)
    labels = {s["label"] for s in rows(c, signals, opportunity=oid)}
    reliable = bool(one(c, contacts, company=o.company, channel=o.url)) or any(
        x["status"] in ("Domain Valid", "Verified")
        for x in rows(c, contacts, company=o.company)
    )
    learned = (
        c.scalar(
            sa.select(sa.func.avg(opps.c.feedback)).where(
                opps.c.company == o.company, opps.c.id != oid, opps.c.feedback != 0
            )
        )
        or 0
    )
    data = score(o, names, labels, reliable, learned, config(c)["weights"])
    prev = one(c, scores, opportunity=oid)
    if prev:
        edit(c, scores, prev.id, **data)
    else:
        add(c, scores, opportunity=oid, **data)


def score(o, names, labels, reliable, learned, weights):
    listing = o.category in ("job", "freelance")
    values = [
        min(1, len(names) / 3),
        1 if listing else 0.5 if o.category == "request" else 0,
        {"Worldwide signal": 1, "Remote / unknown": 0.4}.get(o.remote, 0),
        int(bool(labels & {"funding", "launch", "Expansion"})),
        int(reliable),
    ]
    total, parts = calculate(
        weights,
        values,
        o.adjustment + o.feedback * 5 + round(float(learned) * 3),
    )
    parts["Matched"] = names
    parts["Reliable"] = reliable
    return dict(
        total=total,
        breakdown=parts,
        priority="High" if total >= 70 else "Medium" if total >= 45 else "Low",
        confidence="Medium"
        if listing and names and o.remote == "Worldwide signal"
        else "Review",
        quality="Listing" if listing else "Secondary",
    )


def rescore(c):
    for o in rows(c, opps):
        rank(c, o["id"])


def candidate(o, breakdown):
    return bool(
        breakdown["Matched"]
        and breakdown["Reliable"]
        and o["category"] in ("job", "freelance")
        and o["remote"] in ("Worldwide signal", "Remote / unknown")
        and re.search(
            r"\b(engineer|developer|devops|architect|sre|programmer|mlops|full.stack|software|automation)\b",
            o["title"],
            re.I,
        )
        and not re.search(
            r"\b(sales|marketing|recruiter|account executive|solutions consultant)\b",
            o["title"],
            re.I,
        )
    )
