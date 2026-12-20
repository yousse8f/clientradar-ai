from .db import *
from .discovery import collect, ingest, board_batch, reconcile
from .verify import purge
from celery import Celery
from types import SimpleNamespace
from datetime import timedelta

import ssl
import certifi
from urllib.parse import urlsplit
from .discovery import hashtext


def broker_options(url):
    parsed = urlsplit(url)
    if parsed.scheme == "rediss":
        if (
            parsed.query
            or parsed.fragment
            or not parsed.hostname
            or not parsed.password
        ):
            raise ValueError("Use a TLS Redis URL with credentials and no options")
        return dict(
            ssl_cert_reqs=ssl.CERT_REQUIRED,
            ssl_check_hostname=True,
            ssl_ca_certs=certifi.where(),
        )
    if production and url:
        raise ValueError("Production brokers require rediss")
    return None


broker = env("REDIS_URL", "")
celery = Celery("radar", broker=broker or "memory://")
celery.conf.update(
    broker_use_ssl=broker_options(broker),
    broker_transport_options={"polling_interval": 30, "socket_connect_timeout": 8},
    broker_pool_limit=1,
    worker_prefetch_multiplier=1,
    worker_enable_remote_control=False,
    task_ignore_result=True,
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
    cursor = job.cursor or {}

    def locked_running(c):
        return (
            c.scalar(sa.select(jobs.c.status).where(jobs.c.id == id).with_for_update())
            == "Running"
        )

    for record in batch:
        s = SimpleNamespace(**record)
        if s.id in done:
            continue
        try:
            with engine.connect() as c:
                if one(c, jobs, id=id).status != "Running":
                    return
            items = collect(s)
            signature = hashtext(str(s.id) + "".join(hashtext(repr(x)) for x in items))
            first = (
                cursor.get("offset", 0) if cursor.get("signature") == signature else 0
            )
            for offset in range(first, len(items), 20):
                with engine.begin() as c:
                    if not locked_running(c):
                        return
                    pending = dict(stats)
                    chunk = items[offset : offset + 20]
                    outcomes = (
                        board_batch(c, s, chunk)
                        if s.kind in ("greenhouse", "lever", "ashby") and s.company
                        else [ingest(c, s, x) for x in chunk]
                    )
                    for name in outcomes:
                        pending[name] = pending.get(name, 0) + 1
                    next_cursor = {"offset": offset + 20, "signature": signature}
                    edit(c, jobs, id, stats=pending, cursor=next_cursor, updated=now())
                cursor = next_cursor
                stats = pending
            done.append(s.id)
            cursor = {}
        except Exception as exc:
            errors[str(s.id)] = type(exc).__name__
        with engine.begin() as c:
            if not locked_running(c):
                return
            edit(c, sources, s.id, error=errors.get(str(s.id)), checked=now())
            if s.company and s.id in done:
                reconcile(c, s, items)
                edit(c, companies, s.company, checked=now())
            edit(
                c,
                jobs,
                id,
                errors=errors,
                cursor=cursor,
                done=done,
                stats=stats,
                updated=now(),
            )
    from .analysis import analyze_new

    with engine.connect() as c:
        if one(c, jobs, id=id).status != "Running":
            return
    if stats.get("new") or stats.get("duplicates"):
        stats.update(analyze_new())
    with engine.begin() as c:
        c.execute(
            jobs.update()
            .where(jobs.c.id == id, jobs.c.status == "Running")
            .values(
                stats=stats, status="Partial" if errors else "Complete", updated=now()
            )
        )


@celery.task
def tick():
    from .reports import generate, deliver

    local = datetime.now(cairo)
    jid = None
    report = None
    with engine.begin() as c:
        c.execute(sa.select(settings.c.id).where(settings.c.id == 1).with_for_update())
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
