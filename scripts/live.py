"""Read-only smoke check against the public Greenhouse API. No persistent data."""

import tempfile, os, runpy, secrets, time, sys
from pathlib import Path
from alembic import command
from alembic.config import Config

with tempfile.TemporaryDirectory() as tmp:
    os.environ.update(
        APP_ENV="test",
        REDIS_URL="",
        SECURE_COOKIE="0",
        DATABASE_URL="sqlite:///" + Path(tmp, "live.db").as_posix(),
        INITIAL_PASSWORD=secrets.token_urlsafe(),
    )
    from backend.db import engine, add, sources, companies, one, jobs, rows, opps
    from backend.jobs import start, run
    from backend.reports import summary
    from backend.db import contacts, scores, evidence
    from backend.ranking import candidate

    command.upgrade(Config("alembic.ini"), "head")
    runpy.run_module("backend.setup", run_name="__main__")
    with engine.begin() as c:
        for board, name, domain in [
            ("stripe", "Stripe", "stripe.com"),
            ("remotecom", "Remote", "remote.com"),
            ("canonical", "Canonical", "canonical.com"),
        ]:
            cid = add(
                c, companies, name=name, website="https://" + domain, domain=domain
            )
            add(c, sources, kind="greenhouse", board=board, company=cid, enabled=1)
    if "--company" in sys.argv:
        from research_engine.sources import fetch, parse
        from backend.discovery import ingest

        with engine.begin() as c:
            co = one(c, companies, domain="canonical.com")
            for kind, url in [
                ("company", "https://canonical.com/"),
                ("contact", "https://canonical.com/contact-us"),
            ]:
                source = add(c, sources, kind=kind, board=url, company=co.id, enabled=0)
                ingest(
                    c, one(c, sources, id=source), next(parse(kind, fetch(url), url))
                )
            assert one(c, companies, id=co.id).facts["description"]
            assert one(c, contacts, company=co.id, channel=url).status == "Published"
            print("Official company description and public contact page confirmed")
    if "--ai" in sys.argv:
        from dotenv import dotenv_values
        from backend.db import settings, edit, config
        from backend.analysis import probe

        os.environ["GROQ_KEY"] = dotenv_values(".env.cloud", interpolate=False)[
            "GROQ_KEY"
        ]
        model = "openai/gpt-oss-20b"
        check = probe("groq", model)
        print({k: v for k, v in check.items() if k != "result"})
        assert not check["error"]
        with engine.begin() as c:
            edit(
                c,
                settings,
                1,
                value={
                    **config(c),
                    "provider": "groq",
                    "model": model,
                    "automatic": True,
                },
            )
    for i in range(2):
        started = time.perf_counter()
        with engine.begin() as c:
            jid = start(c)
        run(jid)
        print("elapsed", round(time.perf_counter() - started, 2))
        with engine.connect() as c:
            j = one(c, jobs, id=jid)
            print(j.status, j.stats, j.errors, flush=True)
            data = summary(c, "daily")
            print(
                {
                    k: data[k]
                    for k in (
                        "new",
                        "relevant",
                        "matching_listings",
                        "published",
                        "duplicates",
                    )
                }
            )
            print(
                "Errors",
                [(x["board"], x["error"]) for x in rows(c, sources) if x["error"]],
            )
            byid = {x["opportunity"]: x for x in rows(c, scores)}
            for item in rows(c, opps):
                if item["url"].endswith("/6076909"):
                    rating = byid[item["id"]]
                    assert "Python" in rating["breakdown"]["Preferred"]
                    print("Kernel regression", rating["total"], rating["breakdown"])
                    assert (
                        rating["total"] <= 20 and "C" in rating["breakdown"]["Missing"]
                    )
            for co in rows(c, companies):
                matches = [
                    o
                    for o in rows(c, opps, company=co["id"])
                    if candidate(o, byid[o["id"]]["breakdown"])
                ]
                print(co["name"], len(matches))
                if matches:
                    o = max(matches, key=lambda o: byid[o["id"]]["total"])
                    print(
                        o["title"],
                        o["location"],
                        o["url"],
                        byid[o["id"]]["total"],
                        flush=True,
                    )
                    assert (
                        one(c, evidence, opportunity=o["id"]).url
                        == one(c, contacts, company=co["id"], channel=o["url"]).url
                    )
            assert (
                j.status == "Complete"
                and len(rows(c, opps)) > 0
                and (not i or not j.stats.get("new"))
            )
    from fastapi.testclient import TestClient
    from backend.main import app

    with TestClient(app, headers={"x-radar": "1"}) as client:
        assert client.post(
            "/api/login", json={"password": os.environ["INITIAL_PASSWORD"]}
        ).is_success
        for route in ["overview", "state"]:
            t = time.perf_counter()
            res = client.get("/api/" + route)
            print(
                route,
                res.status_code,
                len(res.content),
                res.headers.get("content-length"),
                round(time.perf_counter() - t, 3),
            )
            assert res.is_success
        from backend.main import description

        with engine.connect() as c:
            co = one(c, companies, domain="canonical.com")
            print("Attributed employer statement", bool(description(co.id)))
            print(
                "Contact addresses", sum("@" in x["channel"] for x in rows(c, contacts))
            )
            print(
                "Unique listing companies", len({x["company"] for x in rows(c, opps)})
            )
            print("Rejected", data["rejected"], "review", data["unverified"])
        if "--ai" in sys.argv:
            d = res.json()
            print(
                "AI",
                len(d["research"]),
                d["today"]["tokens"],
                [x["error"] for x in d["ai_history"]],
            )
            assert any(r["result"]["requirements"] for r in d["research"])
    engine.dispose()
