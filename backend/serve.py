"""Run migrations and owner provisioning before binding the public socket."""

import os
import sys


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
    finally:
        db.dispose()
    os.environ.pop("INITIAL_PASSWORD", None)


if __name__ == "__main__":
    try:
        port = int(os.getenv("PORT", "8000"))
        if not 1 <= port <= 65535:
            raise ValueError()
        from .main import app

        prepare()
        import uvicorn
    except Exception as exc:
        sys.exit(
            f"Startup failed ({type(exc).__name__}). Check PORT, TLS, migrations and owner configuration."
        )
    print("Schema and owner ready")
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=port,
        workers=1,
        access_log=False,
        limit_concurrency=16,
        timeout_keep_alive=3,
    )
