"""Read-only smoke check against the public Greenhouse API. No persistent data."""

import tempfile, os, runpy, secrets
from pathlib import Path
from alembic import command
from alembic.config import Config

with tempfile.TemporaryDirectory() as tmp:
    os.environ.update(
        DATABASE_URL="sqlite:///" + Path(tmp, "live.db").as_posix(),
        INITIAL_PASSWORD=secrets.token_urlsafe(),
    )
    from backend.db import engine, add, sources, companies, one, jobs, rows, opps
    from backend.jobs import start, run

    command.upgrade(Config("alembic.ini"), "head")
    runpy.run_module("backend.setup", run_name="__main__")
    with engine.begin() as c:
        cid = add(
            c,
            companies,
            name="Stripe",
            website="https://stripe.com",
            domain="stripe.com",
        )
        add(c, sources, kind="greenhouse", board="stripe", company=cid, enabled=1)
    for i in range(2):
        with engine.begin() as c:
            jid = start(c)
        run(jid)
        with engine.connect() as c:
            j = one(c, jobs, id=jid)
            print(j.status, j.stats, j.errors, flush=True)
            assert (
                j.status == "Complete"
                and len(rows(c, opps)) > 0
                and (not i or not j.stats.get("new"))
            )
    engine.dispose()
