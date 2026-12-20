"""One bounded Actions invocation. No broker, web requests or sleep loop."""

import sys
from datetime import datetime, timedelta, timezone


def once(local, manual=False):
    from .db import (
        engine,
        sa,
        settings,
        config,
        audit,
        jobs,
        sources,
        one,
        add,
        edit,
        now,
    )
    from .jobs import start, run, purge
    from .reports import generate, deliver

    day = local.date().isoformat()
    report = None
    jid = None
    with engine.begin() as c:
        c.execute(sa.select(settings.c.id).where(settings.c.id == 1).with_for_update())
        cfg = config(c)
        report_key = "reports " + day
        if local.hour >= 7 and not one(c, audit, action=report_key):
            purge(c)
            report = generate(c, "daily")
            if local.weekday() == 0:
                generate(c, "weekly")
            if local.day == 1:
                generate(c, "monthly")
            add(c, audit, action=report_key)

        # Actions enforces a ten-minute timeout. A later run can reclaim a killed job.
        active = one(c, jobs, status="Running")
        if active:
            cutoff = local.astimezone(timezone.utc) - timedelta(minutes=15)
            if datetime.fromisoformat(active.updated) < cutoff:
                edit(c, jobs, active.id, status="Queued", updated=now())
                active = None
        queued = one(c, jobs, status="Queued")
        # Each invocation covers the most recent six-hour schedule window.
        slot = local if local.hour >= cfg["hour"] else local - timedelta(days=1)
        key = "discovery " + slot.date().isoformat()
        due = (
            0 <= cfg["hour"]
            and (local.hour - cfg["hour"]) % 24 < 6
            and one(c, sources, enabled=1)
            and not one(c, audit, action=key)
        )
        if not active and queued:
            jid = queued.id
        if manual and not active and not jid and one(c, sources, enabled=1):
            jid = start(c)
        if due:
            if not active and not jid:
                jid = start(c)
            add(c, audit, action=key)
    if jid:
        run(jid)
    if report and cfg["email"]:
        deliver(report)
    if jid:
        with engine.connect() as c:
            job = one(c, jobs, id=jid)
            status = job.status
            print("Counts", job.stats)
        print("Discovery:", status)
        if status == "Partial":
            raise SystemExit("Review source errors in the dashboard and resume")
    else:
        print("No discovery due")


if __name__ == "__main__":
    try:
        from .db import cairo, external, env

        if not external:
            raise ValueError()
        once(datetime.now(cairo), env("GITHUB_EVENT_NAME") == "workflow_dispatch")
    except Exception as exc:
        sys.exit(f"Scheduled run failed ({type(exc).__name__})")
