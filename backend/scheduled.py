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
        add(c, audit, action="Scheduler heartbeat")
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
                add(c, audit, action=f"Recovered interrupted job {active.id}")
                edit(
                    c,
                    jobs,
                    active.id,
                    status="Queued",
                    updated=now(),
                    stats={
                        **active.stats,
                        "recoveries": active.stats.get("recoveries", 0) + 1,
                    },
                )
                active = None
        queued = one(c, jobs, status="Queued")
        if not queued and not active and not manual and cfg["hour"] >= 0:
            recent = c.execute(
                sa.select(jobs).order_by(jobs.c.id.desc()).limit(1)
            ).first()
            if (
                recent
                and recent.status == "Partial"
                and recent.stats.get("retries", 0) < 2
                and datetime.fromisoformat(recent.updated)
                > local.astimezone(timezone.utc) - timedelta(hours=18)
            ):
                edit(
                    c,
                    jobs,
                    recent.id,
                    status="Queued",
                    updated=now(),
                    stats={
                        **recent.stats,
                        "retries": recent.stats.get("retries", 0) + 1,
                    },
                )
                queued = recent
        # Claim the latest day even when an invocation was delayed or missed.
        slot = local if local.hour >= cfg["hour"] else local - timedelta(days=1)
        key = "discovery " + slot.date().isoformat()
        due = (
            0 <= cfg["hour"]
            and one(c, sources, enabled=1)
            and not one(c, audit, action=key)
        )
        if not active and queued:
            jid = queued.id
        if manual and not active and not jid and one(c, sources, enabled=1):
            jid = start(c)
        if due and not active:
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


def hosted_worker():
    """Catch up on startup and every six hours while this web process is running."""
    from .db import cairo
    import time

    failures = 0
    while True:
        try:
            once(datetime.now(cairo))
            failures = 0
        except SystemExit:
            # A partial source run is recorded, retry in the next normal window.
            print("Partial discovery. Check source status.", file=sys.stderr)
        except Exception as exc:
            failures += 1
            print(f"Worker unavailable ({type(exc).__name__})", file=sys.stderr)
        time.sleep(60 * 2 ** (failures - 1) if 0 < failures <= 3 else 21600)


if __name__ == "__main__":
    try:
        from .db import cairo, external, env

        if not external:
            raise ValueError()
        once(datetime.now(cairo), env("GITHUB_EVENT_NAME") == "workflow_dispatch")
    except Exception as exc:
        sys.exit(f"Scheduled run failed ({type(exc).__name__})")
