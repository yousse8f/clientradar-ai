from .db import *
from .discovery import collect, ingest
from .verify import purge
from celery import Celery
from types import SimpleNamespace
from datetime import timedelta

celery = Celery("radar", broker=env("REDIS_URL", "redis://localhost:6379/0"))
celery.conf.update(
    beat_schedule={"clock": {"task": "backend.jobs.tick", "schedule": 60.0}},
    broker_connection_retry_on_startup=True,
)


def start(c):
    return add(c, jobs, status="Queued", done=[], errors={}, stats={}, updated=now())


@celery.task
def run(id):
    with engine.begin() as c:
        if not c.execute(
            jobs.update()
            .where(jobs.c.id == id, jobs.c.status == "Queued")
            .values(status="Running", updated=now())
        ).rowcount:
            return
        job = one(c, jobs, id=id)
        batch = rows(c, sources, enabled=1)
        purge(c)
    stats = dict(job.stats)
    done = list(job.done)
    errors = {}
    for record in batch:
        s = SimpleNamespace(**record)
        if s.id in done:
            continue
        try:
            with engine.connect() as c:
                if one(c, jobs, id=id).status != "Running":
                    return
            items = collect(s)
            for offset in range(0, len(items), 20):
                with engine.begin() as c:
                    if one(c, jobs, id=id).status != "Running":
                        return
                    pending = dict(stats)
                    for x in items[offset : offset + 20]:
                        name = ingest(c, s, x)
                        pending[name] = pending.get(name, 0) + 1
                    edit(c, jobs, id, stats=pending, updated=now())
                stats = pending
            done.append(s.id)
        except Exception as exc:
            errors[str(s.id)] = type(exc).__name__
        with engine.begin() as c:
            edit(c, sources, s.id, error=errors.get(str(s.id)), checked=now())
            if s.company and s.id in done:
                edit(c, companies, s.company, checked=now())
            edit(c, jobs, id, errors=errors, done=done, stats=stats, updated=now())
    with engine.begin() as c:
        c.execute(
            jobs.update()
            .where(jobs.c.id == id, jobs.c.status == "Running")
            .values(status="Partial" if errors else "Complete", updated=now())
        )


@celery.task
def tick():
    from .reports import generate, deliver

    local = datetime.now(cairo)
    jid = None
    report = None
    with engine.begin() as c:
        cfg = config(c)
        if local.minute == 0:
            purge(c)
        if (
            local.hour == cfg["hour"]
            and local.minute == 0
            and one(c, sources, enabled=1)
            and not one(c, jobs, status="Running")
            and not one(c, jobs, status="Queued")
        ):
            jid = start(c)
        if local.hour == 7 and local.minute == 0:
            report = generate(c, "daily")
            if local.weekday() == 0:
                generate(c, "weekly")
            if local.day == 1:
                generate(c, "monthly")
    if jid:
        (run.delay if env("REDIS_URL") else run)(jid)
    if report and cfg["email"]:
        deliver(report)


if __name__ == "__main__":
    import time

    while True:
        tick()
        time.sleep(60 - datetime.now().second)
