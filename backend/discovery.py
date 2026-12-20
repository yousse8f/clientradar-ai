from .db import *
from research_engine.sources import safe, fetch, parse, endpoint
import hashlib, re


def hashtext(text):
    return hashlib.sha256(text.encode()).hexdigest()


def remote(text):
    t = text.lower()
    if re.search(
        r"(?i)\b(?:home based|remote)\s*[-–,( /]+(?:americas|apac|emea|europe|canada|us|usa|uk|united states|australia|india)\b",
        text,
    ) or re.search(
        r"\b(us|usa|u\.s\.|uk|canada|europe|emea|eu|united states|india)[ -]only|must (be|reside|live)|work authorization|authorized to work|remote\s*[-(,:/ ]+\s*(us\b|usa|uk\b|europe|canada|united states|emea|india)",
        t,
    ):
        return "Restricted / check"
    if re.search(r"\b(remote|home based)\b", t):
        if re.search(
            r"worldwide|anywhere in the world|globally remote|global remote|remote anywhere",
            t,
        ):
            return "Worldwide signal"
        return "Remote / unknown"
    return "Unknown"


def eligibility(title, location, body):
    signal = remote(title + " " + location + " " + body)
    if signal == "Restricted / check":
        return signal
    if re.search(
        r"\b(us|usa|uk|canada|united states|americas|apac|emea|europe|australia|india)\b",
        location,
        re.I,
    ) and re.search(r"\b(remote|home based)\b", location, re.I):
        return "Restricted / check"
    # An explicit place next to "remote" still needs eligibility review.
    if re.search(r"\bremote\b", location, re.I) and not re.search(
        r"\b(worldwide|anywhere|global|egypt)\b", location, re.I
    ):
        if re.sub(
            r"\b(remote|fully|work|from|home|based)\b|[\W\d_]", "", location, flags=re.I
        ):
            return "Restricted / check"
    if location and not re.search(
        r"\b(remote|worldwide|anywhere|global|home based)\b", location, re.I
    ):
        return "Restricted / check" if signal != "Unknown" else signal
    if re.search(r"\b(?:hybrid|on.site|in.office)\b", title + " " + location, re.I):
        return "Restricted / check"
    return signal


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
    title, body, key, fields = listing_data(company, x)
    existing = one(c, opps, fingerprint=key)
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
        for label in keywords(body):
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


def keywords(body):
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
            yield label


def listing_data(company, x):
    text = re.sub(r"\S+@\S+", "[redacted]", x.body)[:30000]
    title = re.sub(r"\S+@\S+", "[redacted]", x.title)[:250]
    key = hashtext(
        str(company) + "|" + x.url.split("?utm_")[0] + "|" + title.casefold().strip()
    )
    fields = dict(
        listed=1,
        seen=now(),
        location=x.location,
        remote=eligibility(title, x.location, text),
        market=market(x.location),
    )

    return title, title + " " + x.location + " " + text, key, fields


def board_batch(c, s, items):
    """Batch new board rows. Changed evidence uses the normal update path."""
    from types import SimpleNamespace
    from .ranking import evaluate, context

    pending = {}
    results = []
    for x in items:
        safe(x.url)
        if "@" in x.location or "@" in x.url:
            results.append("skipped")
            continue
        title, body, key, fields = listing_data(s.company, x)
        if key in pending:
            results.append("duplicates")
        pending[key] = (x, title, body, fields)
    if not pending:
        return results
    latest = (
        sa.select(evidence.c.digest)
        .where(evidence.c.opportunity == opps.c.id)
        .order_by(evidence.c.id.desc())
        .limit(1)
        .scalar_subquery()
    )
    query = sa.select(opps, latest.label("digest")).where(
        opps.c.fingerprint.in_(pending.keys())
    )
    existing = {r.fingerprint: r for r in c.execute(query)}
    known = set(
        c.scalars(
            sa.select(contacts.c.channel).where(
                contacts.c.company == s.company,
                contacts.c.channel.in_([x.url for x in items]),
            )
        )
    )
    fresh = []
    for key, (x, title, body, fields) in pending.items():
        old = existing.get(key)
        if old:
            if (
                old.digest == hashtext(body)
                and x.url in known
                and old.remote == fields["remote"]
                and old.market == fields["market"]
            ):
                results.append("duplicates")
            else:
                results.append(ingest(c, s, x))
        else:
            fresh.append(
                dict(
                    company=s.company,
                    title=title,
                    url=x.url,
                    category=x.category,
                    fingerprint=key,
                    status="New",
                    adjustment=0,
                    feedback=0,
                    **fields,
                )
            )
    if not fresh:
        return results
    weights = config(c)["weights"]
    ctx = context(c)
    proofs, signals_batch, channels, ratings = [], [], [], []
    ids = dict(
        c.execute(opps.insert().returning(opps.c.fingerprint, opps.c.id), fresh).all()
    )
    for data in fresh:
        o = SimpleNamespace(**data)
        oid = ids[o.fingerprint]
        body = pending[o.fingerprint][2]
        proofs.append(
            dict(
                opportunity=oid,
                url=o.url,
                source=s.id,
                body=body,
                digest=hashtext(body),
            )
        )
        labels = set(keywords(body))
        signals_batch.append(dict(opportunity=oid, label=o.category, mode="listing"))
        signals_batch.extend(
            dict(opportunity=oid, label=k, mode="keyword") for k in labels
        )
        if o.url not in known:
            channels.append(
                dict(
                    company=s.company,
                    channel=o.url,
                    url=o.url,
                    status="Published",
                    checked=now(),
                )
            )
            known.add(o.url)
        ratings.append(
            dict(
                opportunity=oid,
                **evaluate(o, body, ctx, weights, True),
            )
        )
        results.append("new")
    for table, batch in [
        (evidence, proofs),
        (signals, signals_batch),
        (contacts, channels),
        (scores, ratings),
    ]:
        if batch:
            c.execute(table.insert().values(batch))
    return results


def reconcile(c, source, items):
    """Only a successful full-board pass may mark a posting absent."""
    if source.kind not in ("greenhouse", "ashby", "lever") or not source.company:
        return
    known = sa.select(evidence.c.opportunity).where(evidence.c.source == source.id)
    scope = sa.and_(opps.c.company == source.company, opps.c.id.in_(known))
    current = {x.url for x in items}
    c.execute(opps.update().where(scope, opps.c.url.not_in(current)).values(listed=0))
    c.execute(
        opps.update().where(scope, opps.c.url.in_(current)).values(listed=1, seen=now())
    )
