"""Run migrations and owner provisioning before binding the public socket."""

import os
import sys
import time


def prepare():
    from alembic import command
    from alembic.config import Config
    from .db import database_engine, one, users, production
    from .setup import initialize

    if production and os.getenv("SECURE_COOKIE") != "1":
        raise ValueError("Secure cookies required")
    db = database_engine(direct=True)
    try:
        with db.begin() as c:
            config = Config("alembic.ini")
            config.attributes["connection"] = c
            command.upgrade(config, "head")
            password = os.getenv("INITIAL_PASSWORD", "")
            if not one(c, users, id=1):
                if len(password.strip()) < (20 if production else 14):
                    raise ValueError("Check INITIAL_PASSWORD")
                initialize(c, password)
            from .db import settings, config, edit, add, audit
            from .ranking import rescore, WEIGHTS

            cfg = config(c)
            if len(cfg["weights"]) == 5:
                add(c, audit, action="Previous weights " + str(cfg["weights"]))
                edit(c, settings, 1, value={**cfg, "weights": WEIGHTS})
            if not one(c, audit, action="Matching revision 3"):
                rescore(c)
                add(c, audit, action="Matching revision 3")
    finally:
        db.dispose()
    os.environ.pop("INITIAL_PASSWORD", None)


def prepare_with_retry():
    from sqlalchemy.exc import OperationalError

    reasons = (
        "password authentication failed",
        "channel binding",
        "certificate verify failed",
        "root certificate",
        "permission denied",
        "connection refused",
        "timeout",
        "timed out",
        "could not translate",
        "name resolution",
        "resolve host",
        "network is unreachable",
        "connection is insecure",
        "endpoint is disabled",
        "could not receive",
        "closed the connection",
        "ssl error",
        "ssl connection",
        "no pg_hba.conf",
        "does not exist",
        "quota",
        "connection reset",
        "sni",
    )
    for attempt in range(3):
        try:
            return prepare()
        except OperationalError as exc:
            detail = str(exc.orig).lower()
            reason = next((r for r in reasons if r in detail), "other")
            print(f"PostgreSQL attempt {attempt + 1}: {reason}", file=sys.stderr)
            if attempt == 2 or reason in reasons[:5]:
                raise
            time.sleep(2)


if __name__ == "__main__":
    try:
        port = int(os.getenv("PORT", "8000"))
        if not 1 <= port <= 65535:
            raise ValueError()
        from .main import app

        prepare_with_retry()
        import uvicorn
    except Exception as exc:
        sys.exit(
            f"Startup failed ({type(exc).__name__}). Check PORT, TLS, migrations and owner configuration."
        )
    print("Schema and owner ready")
    from .db import external, production

    if (
        production
        and not external
        and not os.getenv("REDIS_URL")
        and os.getenv("HOSTED_SCHEDULER", "1") == "1"
    ):
        from threading import Thread
        from .scheduled import hosted_worker

        Thread(target=hosted_worker, name="discovery-scheduler", daemon=True).start()
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=port,
        workers=1,
        access_log=False,
        limit_concurrency=16,
        timeout_keep_alive=3,
    )
