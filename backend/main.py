from typing import Literal
from fastapi.staticfiles import StaticFiles
from .auth import *
from .db import *
import re

providers = Literal["off", "ollama", "llama", "gemini", "groq", "openai"]


class Options(Input):
    weights: list[int] = Field(min_length=5, max_length=5)
    provider: providers
    fallback: providers
    model: str = Field(pattern=r"^[\w.:/-]{0,120}$")
    retention: int = Field(ge=1, le=3650)
    target: int = Field(ge=1, le=10000)
    hour: int = Field(ge=-1, le=23)
    email: bool


class Profile(Input):
    experience: str
    portfolio: str
    projects: str
    availability: str
    markets: dict[str, int]
    skills: list[str] = Field(max_length=100)


@api.post("/profile")
def save_profile(p: Profile):
    if sum(p.markets.values()) != 100 or min(p.markets.values()) < 0:
        raise HTTPException(422, "Markets must total 100")
    with engine.begin() as c:
        edit(c, profile, 1, **p.model_dump(exclude={"skills"}))
        c.execute(skills.delete())
        for name in set(s.strip() for s in p.skills if s.strip()):
            add(c, skills, owner=1, name=name)
        rescore(c)


@api.post("/settings")
def save_settings(p: Options):
    if sum(p.weights) != 100 or min(p.weights) < 0:
        raise HTTPException(422, "Weights must total 100")
    if p.email and not all(
        env(k) for k in ("OWNER_EMAIL", "SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD")
    ):
        raise HTTPException(422, "Configure owner SMTP first")
    with engine.begin() as c:
        edit(c, settings, 1, value=p.model_dump())
        rescore(c)


@api.get("/state")
def state():
    with engine.connect() as c:
        data = {
            t.name: rows(c, t)
            for t in [
                profile,
                skills,
                companies,
                sources,
                jobs,
                opps,
                contacts,
                checks,
                research,
                scores,
                signals,
                activities,
                followups,
                reports,
            ]
        }
        data.update(
            settings=config(c),
            today=summary(c, "daily"),
            backend=engine.dialect.name,
            external=external,
            queue=bool(env("REDIS_URL")),
            providers=available(),
            verifier=bool(env("VERIFIER_URL") and env("VERIFIER_KEY")),
            audit=[
                dict(r)
                for r in c.execute(
                    sa.select(audit).order_by(audit.c.id.desc()).limit(30)
                ).mappings()
            ],
        )
        return data


@api.get("/evidence/{id}")
def proof(id: int):
    with engine.connect() as c:
        return rows(c, evidence, opportunity=id)


@api.delete("/contact/{id}")
def forget(id: int):
    with engine.begin() as c:
        c.execute(contacts.delete().where(contacts.c.id == id))
        rescore(c)


from ai_engine.providers import infer, available, params
from .discovery import hashtext
from .ranking import rescore
from research_engine.sources import safe, endpoint, gated, boards
import httpx


@api.get("/providers")
def health_ai():
    result = {}
    for p in available():
        try:
            base, h = params(p)
            result[p] = httpx.get(
                base + "/models", headers=h, timeout=3, trust_env=False
            ).is_success
        except Exception:
            result[p] = False
    return result


@api.post("/research/{oid}")
def analyze(oid: int):
    throttle("research", 10)
    with engine.connect() as c:
        o = one(c, opps, id=oid)
        if not o:
            raise HTTPException(404)
        ev = rows(c, evidence, opportunity=oid)[0]
        cfg = config(c)
    if cfg["provider"] == "off" or not cfg["model"]:
        raise HTTPException(409, "Configure AI provider and model")
    for p in dict.fromkeys([cfg["provider"], cfg["fallback"]]):
        if p == "off":
            continue
        model = cfg["model"] if p == cfg["provider"] else env(p.upper() + "_MODEL")
        if not model:
            continue
        key = hashtext(p + ":" + model + ":" + ev["digest"])
        with engine.connect() as c:
            cached = one(c, requests, cachekey=key, error=None)
        try:
            result, tokens = (
                (cached.result, 0) if cached else infer(p, model, ev["body"])
            )
        except Exception as ex:
            with engine.begin() as c:
                add(c, requests, provider=p, model=model, error=type(ex).__name__)
            continue
        with engine.begin() as c:
            add(
                c,
                requests,
                provider=p,
                model=model,
                tokens=tokens,
                cachekey=key,
                result=result,
            )
            add(
                c,
                research,
                company=o.company,
                evidence=ev["id"],
                provider=p,
                result=result,
            )
        return result
    raise HTTPException(502, "Provider unavailable or response rejected")


class Source(Input):
    kind: str
    board: str
    name: str
    website: str


@api.post("/sources")
def create(s: Source):
    try:
        endpoint(s.kind, s.board)
        domain = safe(s.website) if s.kind != "hn" else None
        if s.kind in ["careers", "contact", "company"] and safe(s.board) != domain:
            raise ValueError()
    except ValueError:
        raise HTTPException(
            422, "Check official HTTPS site, board slug or approved URL"
        )
    with engine.begin() as c:
        if one(c, sources, kind=s.kind, board=s.board):
            raise HTTPException(409, "Already configured")
        cid = None
        if domain:
            if not s.name.strip():
                raise HTTPException(422, "Company required")
            old = one(c, companies, domain=domain)
            cid = (
                old.id
                if old
                else add(c, companies, name=s.name, website=s.website, domain=domain)
            )
        add(c, sources, kind=s.kind, board=s.board, company=cid, enabled=1)


@api.get("/kinds")
def kinds():
    return [
        *boards,
        "careers",
        "contact",
        "jobs",
        "funding",
        "launch",
        "freelance",
        "directory",
        "company",
        *gated,
    ]


@api.post("/toggle/{sid}")
def toggle(sid: int):
    with engine.begin() as c:
        s = one(c, sources, id=sid)
        if not s:
            raise HTTPException(404)
        edit(c, sources, sid, enabled=1 - s.enabled)


from .jobs import start, run
from fastapi import BackgroundTasks


@api.post("/run")
def launch(tasks: BackgroundTasks, resume: int = 0):
    throttle("runs", 5)
    with engine.begin() as c:
        c.execute(sa.select(settings.c.id).where(settings.c.id == 1).with_for_update())
        if not one(c, sources, enabled=1):
            raise HTTPException(409, "Enable a source first")
        if one(c, jobs, status="Running") or one(c, jobs, status="Queued"):
            raise HTTPException(409, "Already running")
        if resume:
            j = one(c, jobs, id=resume)
            if not j or j.status not in ("Partial", "Cancelled"):
                raise HTTPException(409)
            edit(c, jobs, resume, status="Queued")
            id = resume
        else:
            id = start(c)
    if not external:
        tasks.add_task(run.delay if env("REDIS_URL") else run, id)
    return id


@api.post("/cancel/{id}")
def cancel(id: int):
    with engine.begin() as c:
        c.execute(
            jobs.update()
            .where(jobs.c.id == id, jobs.c.status.in_(["Running", "Queued"]))
            .values(status="Cancelled", updated=now())
        )


from datetime import date
from .ranking import rank


class Change(Input):
    status: Literal[
        "New",
        "Reviewing",
        "Shortlisted",
        "Contacted",
        "Replied",
        "Meeting Scheduled",
        "Negotiating",
        "Won",
        "Lost",
        "Archived",
    ]
    adjustment: int = Field(ge=-100, le=100)
    feedback: Literal[-1, 0, 1]
    note: str = ""
    tags: str = ""
    due: date | Literal[""] = ""


@api.post("/crm/{id}")
def update(id: int, b: Change):
    with engine.begin() as c:
        o = one(c, opps, id=id)
        if not o:
            raise HTTPException(404)
        edit(c, opps, id, status=b.status, adjustment=b.adjustment, feedback=b.feedback)
        add(c, activities, opportunity=id, status=b.status, note=b.note, tags=b.tags)
        if b.due:
            add(c, followups, opportunity=id, due=str(b.due), closed=0)
        for row in rows(c, opps, company=o.company):
            rank(c, row["id"])


@api.post("/close/{id}")
def close(id: int):
    with engine.begin() as c:
        edit(c, followups, id, closed=1)


from .reports import summary, generate
from fastapi.responses import Response
import io, csv, json


@api.post("/reports/{period}")
def report(period: Literal["daily", "weekly", "monthly"]):
    with engine.begin() as c:
        return generate(c, period)


@api.get("/export/{kind}/{ext}")
def export(
    kind: Literal["reports", "opportunities", "contacts"],
    ext: Literal["csv", "json"],
    ids: str = "",
):
    with engine.connect() as c:
        records = rows(
            c, {"reports": reports, "opportunities": opps, "contacts": contacts}[kind]
        )
        if ids:
            records = [x for x in records if str(x["id"]) in ids.split(",")]
        if kind == "opportunities":
            byid = {s["opportunity"]: s for s in rows(c, scores)}
            for x in records:
                x["score"] = byid[x["id"]]["total"]
    buf = io.StringIO()
    if ext == "csv" and records:
        w = csv.writer(buf)
        w.writerow(records[0].keys())
        for row in records:
            values = [
                json.dumps(x, ensure_ascii=False)
                if isinstance(x, dict)
                else str(x or "")
                if x is None
                else str(x)
                for x in row.values()
            ]
            w.writerow(
                [
                    "'" + x if x.lstrip().startswith(("=", "+", "-", "@")) else x
                    for x in values
                ]
            )
    return Response(
        buf.getvalue() if ext == "csv" else json.dumps(records),
        media_type="text/csv" if ext == "csv" else "application/json",
        headers={"Content-Disposition": f"attachment; filename={kind}.{ext}"},
    )


@api.post("/verify/{id}")
def verify(id: int):
    throttle("verification", 5)
    url = env("VERIFIER_URL")
    key = env("VERIFIER_KEY")
    if not url or not key or not url.startswith("https://"):
        raise HTTPException(409, "Configure authorized verifier")
    with engine.connect() as c:
        record = one(c, contacts, id=id)
        if not record or record.status != "Domain Valid" or "@" not in record.channel:
            raise HTTPException(422, "Require validated official address")
    try:
        result = (
            httpx.post(
                url,
                headers={"Authorization": "Bearer " + key},
                json={"email": record.channel},
                timeout=10,
                trust_env=False,
            )
            .raise_for_status()
            .json()
        )
        if (
            result["email"] != record.channel
            or type(result["mailbox_verified"]) is not bool
        ):
            raise ValueError()
    except (httpx.HTTPError, KeyError, ValueError, TypeError):
        raise HTTPException(502, "Verifier failed")
    state = "Verified" if result["mailbox_verified"] else "Uncertain"
    with engine.begin() as c:
        current = one(c, contacts, id=id)
        if not current or current.channel != record.channel:
            raise HTTPException(409)
        edit(c, contacts, id, status=state, checked=now())
        add(c, checks, contact=id, status=state, detail="Authorized mailbox service")
        for o in rows(c, opps, company=current.company):
            rank(c, o["id"])
    return state


app.include_router(api)
app.mount("/", StaticFiles(directory="frontend/dist", html=True, check_dir=False))
