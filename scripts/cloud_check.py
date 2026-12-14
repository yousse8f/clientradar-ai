"""Opt-in connectivity checks. Never start a worker or read owner data."""

import os
import secrets
import sys
from dotenv import dotenv_values


def check():
    values = dotenv_values(".env.cloud", interpolate=False)
    os.environ.update(
        APP_ENV="production",
        DATABASE_URL=values["DATABASE_URL"],
        REDIS_URL=values.get("REDIS_URL") or "",
    )
    from backend.db import database_engine

    for direct in (False, True):
        engine = database_engine(direct)
        try:
            with engine.connect() as c:
                if c.exec_driver_sql("SELECT 1").scalar_one() != 1:
                    raise ValueError()
        finally:
            engine.dispose()
    print("PostgreSQL runtime and migration endpoints verified")
    if not os.environ["REDIS_URL"]:
        print("Redis skipped")
        return
    from backend.jobs import celery

    probe(celery)


def probe(celery):
    from kombu import Queue

    name = "clientradar-probe-" + secrets.token_hex(16)
    with celery.connection_for_write() as conn:
        conn.connect()
        with conn.channel() as channel:
            queue = Queue(name, routing_key=name)(channel)
            try:
                queue.declare()
                with conn.Producer(channel) as producer:
                    producer.publish(
                        {"probe": name},
                        exchange="",
                        routing_key=name,
                        serializer="json",
                        expiration=60,
                    )
                message = queue.get(no_ack=False)
                if not message or message.payload != {"probe": name}:
                    raise ValueError()
                message.ack()
            finally:
                queue.delete()
    print("Celery broker TLS publish, receive and acknowledgement verified")


if __name__ == "__main__":
    try:
        check()
    except Exception as exc:
        sys.exit(f"Cloud check failed ({type(exc).__name__})")
