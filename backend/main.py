from typing import Literal
from fastapi.staticfiles import StaticFiles
from .auth import *
from .db import *
import re

providers = Literal["off", "ollama", "llama", "gemini", "groq", "openai"]


class Options(Input):
    weights: list[int] = Field(min_length=7, max_length=7)
    provider: providers
    fallback: providers
    model: str = Field(pattern=r"^[\w.:/-]{0,120}$")
    retention: int = Field(ge=1, le=3650)
    target: int = Field(ge=1, le=10000)
    hour: int = Field(ge=-1, le=23)
    email: bool
    automatic: bool = False
    company_limit: int = Field(default=10, ge=1, le=1000)
    source_limit: int = Field(default=40, ge=1, le=2000)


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
        changed = config(c)["weights"] != p.weights
        edit(c, settings, 1, value=p.model_dump())
        if changed:
            rescore(c)


@api.get("/progress")
def progress():
    with engine.connect() as c:
        return progress_rows(c)


def progress_rows(c):
    return [
        dict(r)
        for r in c.execute(
            sa.select(jobs).where(jobs.c.status.in_(["Queued", "Running"]))
        ).mappings()
    ]


@api.get("/overview")
def overview():
    from datetime import timedelta

    with engine.connect() as c:
        fresh = sa.and_(
            opps.c.listed == 1,
            opps.c.seen
            >= (datetime.now(timezone.utc) - timedelta(hours=48)).isoformat(),
        )
        top = (
            sa.select(scores.c.opportunity)
            .join(opps)
            .where(opps.c.listed.is_distinct_from(0))
            .order_by(
                sa.case((fresh, 1), else_=0).desc(),
                scores.c.total.desc(),
                scores.c.opportunity.desc(),
            )
            .limit(8)
        )

        def select_rows(t, condition):
            return [
                dict(row)
                for row in c.execute(
                    sa.select(t).where(condition).order_by(t.c.id.desc())
                ).mappings()
            ]

        listings = select_rows(opps, opps.c.id.in_(top))
        ids = [o["id"] for o in listings]
        ratings = select_rows(scores, scores.c.opportunity.in_(ids))
        by_id = {o["id"]: o for o in listings}
        for row in ratings:
            apply_availability(by_id[row["opportunity"]], row)
        return dict(
            compact=True,
            external=external,
            profiles=[{"markets": one(c, profile, owner=1).markets}],
            settings=config(c),
            today=summary(c, "daily", brief=True),
            sources=rows(c, sources),
            jobs=progress_rows(c),
            opportunities=listings,
            companies=select_rows(
                companies, companies.c.id.in_([o["company"] for o in listings])
            ),
            scores=ratings,
            high=c.scalar(
                sa.select(sa.func.count())
                .select_from(scores)
                .join(opps)
                .where(scores.c.priority == "High", fresh)
            ),
        )


def apply_availability(o, row):
    if row["breakdown"].get("Decision") == "Qualified" and not candidate(
        o, row["breakdown"]
    ):
        row["breakdown"]["Decision"] = "Review"
        row["priority"] = "Low"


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
        by_id = {o["id"]: o for o in data["opportunities"]}
        for row in data["scores"]:
            apply_availability(by_id[row["opportunity"]], row)
        data.update(
            settings=config(c),
            today=summary(c, "daily"),
            hosted=production
            and not external
            and not env("REDIS_URL")
            and env("HOSTED_SCHEDULER", "1") == "1",
            scheduler=c.scalar(
                sa.select(sa.func.max(audit.c.created)).where(
                    audit.c.action == "Scheduler heartbeat"
                )
            ),
            backend=engine.dialect.name,
            external=external,
            queue=bool(env("REDIS_URL")),
            providers=available(),
            kinds=kinds(),
            ai_history=history(c),
            verifier=bool(env("VERIFIER_URL") and env("VERIFIER_KEY")),
            audit=[
                dict(r)
                for r in c.execute(
                    sa.select(audit).order_by(audit.c.id.desc()).limit(30)
                ).mappings()
            ],
        )
        return data


@api.get("/company/{id}/description")
def description(id: int):
    """Find an attributed employer statement in an already authorized listing."""
    with engine.connect() as c:
        company = one(c, companies, id=id)
        if not company:
            raise HTTPException(404)
        statement = re.compile(
            r"(?<!\w)"
            + re.escape(company.name)
            + r"\s+(?:is|provides|builds|offers|develops|creates|operates)\s+[^.!?\n]{18,450}[.!?]",
            re.I,
        )
        recent = (
            sa.select(evidence.c.body, evidence.c.url, evidence.c.created)
            .join(opps)
            .where(opps.c.company == id)
            .order_by(evidence.c.id.desc())
            .limit(20)
        )
        for row in c.execute(recent):
            found = statement.search(row.body)
            if found and "@" not in found[0]:
                return {
                    "description": found[0],
                    "source": row.url,
                    "collected": row.created,
                }
    return None


@api.get("/evidence/{id}")
def proof(id: int):
    with engine.connect() as c:
        return rows(c, evidence, opportunity=id)


@api.delete("/contact/{id}")
def forget(id: int):
    with engine.begin() as c:
        c.execute(contacts.delete().where(contacts.c.id == id))
        rescore(c)


from ai_engine.providers import available
from .analysis import history, investigate, probe
from .ranking import rescore, candidate
from research_engine.sources import safe, endpoint, gated, boards
import httpx


@api.get("/providers")
def health_ai():
    return {"configured": available()}


@api.post("/providers/test")
def test_ai(p: Options):
    throttle("research", 10)
    if p.provider == "off" or not p.model:
        raise HTTPException(409, "Select a provider and model")
    return probe(p.provider, p.model)


@api.post("/research/{oid}")
def analyze(oid: int):
    throttle("research", 10)
    try:
        return investigate(oid)
    except LookupError:
        raise HTTPException(404)
    except ValueError:
        raise HTTPException(409, "Configure AI provider and model")
    except RuntimeError:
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
        if b.feedback != o.feedback or b.adjustment != o.adjustment:
            rank(c, id)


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
            firms = {r["id"]: r for r in rows(c, companies)}
            channels = {
                (x["company"], x["channel"]): x["status"] for x in rows(c, contacts)
            }
            analyses = {}
            for r in c.execute(
                sa.select(
                    evidence.c.opportunity, research.c.result, research.c.provider
                )
                .join(research)
                .order_by(research.c.id)
            ):
                analyses[r.opportunity] = {"provider": r.provider, **r.result}
            for x in records:
                sc = byid[x["id"]]
                apply_availability(x, sc)
                co = firms[x["company"]]
                facts = co["facts"] or {}
                skills = sc["breakdown"]["Matched"]
                x.update(
                    score=sc["total"],
                    decision=sc["breakdown"].get("Decision"),
                    missing=sc["breakdown"].get("Missing"),
                    supporting_projects=sc["breakdown"].get("Supporting"),
                    company_name=co["name"],
                    published_channel=x["url"]
                    if (co["id"], x["url"]) in channels
                    else None,
                    verification=channels.get((co["id"], x["url"])),
                    website=co["website"],
                    country=facts.get("addressCountry"),
                    industry=facts.get("industry"),
                    description=facts.get("description"),
                    analysis=analyses.get(x["id"]),
                    approach=(
                        "Discuss "
                        + ", ".join(skills[:3])
                        + " for "
                        + x["title"]
                        + " and confirm eligibility."
                    )
                    if skills and sc["breakdown"].get("Decision") == "Qualified"
                    else "Review fit first.",
                )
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


from . import professional  # register owner-only document routes

app.include_router(api)
app.mount("/", StaticFiles(directory="frontend/dist", html=True, check_dir=False))
