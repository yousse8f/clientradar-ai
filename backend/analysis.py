"""Keep model output tied to a specific evidence snapshot."""

import time
import httpx
from ai_engine.providers import infer
from .db import (
    engine,
    config,
    requests,
    research,
    evidence,
    opps,
    scores,
    sa,
    one,
    add,
    env,
)
from .discovery import hashtext
from .ranking import candidate


def history(c):
    query = sa.select(requests).order_by(requests.c.id.desc()).limit(12)
    return [
        dict(
            provider=r.provider,
            model=r.model,
            created=r.created,
            tokens=r.tokens,
            error=r.error,
            latency_ms=(r.result or {}).get("latency_ms"),
            purpose=(r.result or {}).get("purpose", "analysis"),
        )
        for r in c.execute(query)
    ]


def request(p, model, body, key=None):
    start = time.monotonic()
    result = {}
    tokens = error = None
    try:
        result, tokens = infer(p, model, body)
        if not key and not result["requirements"]:
            error = "No requirement identified"
    except httpx.HTTPStatusError as exc:
        error = f"HTTP {exc.response.status_code}"
    except Exception as exc:
        error = type(exc).__name__
    meta = dict(
        latency_ms=round(1000 * (time.monotonic() - start)),
        purpose="analysis" if key else "test",
    )
    fields = dict(provider=p, model=model, tokens=tokens, error=error)
    with engine.begin() as c:
        add(c, requests, **fields, cachekey=key, result={**result, **meta})
    return {**fields, **meta, "result": result}


def probe(p, model):
    return request(p, model, "Technical requirement: build REST APIs in Python.")


def investigate(oid):
    with engine.connect() as c:
        o = one(c, opps, id=oid)
        ev = c.execute(
            sa.select(evidence)
            .where(evidence.c.opportunity == oid)
            .order_by(evidence.c.id.desc())
            .limit(1)
        ).first()
        if not o or not ev:
            raise LookupError()
        cfg = config(c)
    if cfg["provider"] == "off" or not cfg["model"]:
        raise ValueError()
    for p in dict.fromkeys([cfg["provider"], cfg["fallback"]]):
        model = cfg["model"] if p == cfg["provider"] else env(p.upper() + "_MODEL")
        if p == "off" or not model:
            continue
        key = hashtext(p + ":" + model + ":" + ev.digest)
        with engine.connect() as c:
            cached = one(c, requests, cachekey=key, error=None)
        if cached:
            result = {k: cached.result[k] for k in ("product", "requirements")}
        else:
            outcome = request(p, model, ev.body, key)
            if outcome["error"]:
                continue
            result = outcome["result"]
        with engine.begin() as c:
            previous = c.execute(
                sa.select(research)
                .where(research.c.evidence == ev.id, research.c.provider == p)
                .order_by(research.c.id.desc())
                .limit(1)
            ).first()
            if not previous or previous.result != result:
                add(
                    c,
                    research,
                    company=o.company,
                    evidence=ev.id,
                    provider=p,
                    result=result,
                )
        return result
    raise RuntimeError("No usable response")


def analyze_new(limit=3):
    # Only send evidence after the owner explicitly opts into automatic research.
    with engine.connect() as c:
        cfg = config(c)
        if not cfg.get("automatic") or cfg["provider"] == "off":
            return {}
        from datetime import datetime, timedelta, timezone

        cutoff = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
        used = c.scalar(
            sa.select(sa.func.count())
            .select_from(requests)
            .where(requests.c.created >= cutoff)
        )
        limit = min(limit, (12 - used) // 2)
        if limit <= 0:
            return {"ai_budget_exhausted": 1}
        latest = (
            sa.select(sa.func.max(evidence.c.id))
            .where(evidence.c.opportunity == opps.c.id)
            .correlate(opps)
            .scalar_subquery()
        )
        query = (
            sa.select(opps, scores.c.breakdown)
            .join(scores)
            .where(
                ~sa.exists().where(research.c.evidence == latest),
                opps.c.status == "New",
            )
            .order_by(scores.c.total.desc(), opps.c.id.desc())
            .limit(500)
        )
        selected = {}
        for row in c.execute(query).mappings():
            if candidate(row, row.breakdown):
                selected.setdefault(row.company, row.id)
            if len(selected) >= limit:
                break
    stats = {"analyzed": 0}
    for oid in selected.values():
        try:
            investigate(oid)
            stats["analyzed"] += 1
        except (RuntimeError, ValueError, LookupError):
            stats["ai_errors"] = 1
            break
    return stats
