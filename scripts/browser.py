import os, subprocess, tempfile, sys, secrets, time, threading
from pathlib import Path
import uvicorn

sys.path.insert(0, str(Path.cwd()))
with tempfile.TemporaryDirectory() as tmp:
    os.environ.update(
        APP_ENV="test",
        DATABASE_URL="sqlite:///" + Path(tmp, "browser.db").as_posix(),
        INITIAL_PASSWORD=secrets.token_urlsafe(),
        SECURE_COOKIE="0",
        REDIS_URL="",
    )
    for args in [["alembic", "upgrade", "head"], ["backend.setup"]]:
        subprocess.run([sys.executable, "-m", *args], check=True)
    from backend.main import app, engine

    server = uvicorn.Server(uvicorn.Config(app, port=8793, log_level="warning"))
    thread = threading.Thread(target=server.run)
    thread.start()
    try:
        for i in range(50):
            if server.started:
                break
            if not thread.is_alive():
                raise RuntimeError("Startup failed")
            time.sleep(0.1)
        if not server.started:
            raise TimeoutError()
        subprocess.run(
            [
                "node",
                "node_modules/@playwright/test/cli.js",
                "test",
                "e2e.spec.ts",
                "--reporter=list",
            ],
            cwd="frontend",
            check=True,
        )
    finally:
        server.should_exit = True
        thread.join()
        engine.dispose()
