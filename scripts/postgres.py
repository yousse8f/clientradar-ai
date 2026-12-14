"""Run the test suite against a transient, password-protected Windows cluster."""

import os, subprocess, tempfile, secrets, socket, sys
from pathlib import Path

binary = Path(".local/node_modules/@embedded-postgres/windows-x64/native/bin").resolve()
with tempfile.TemporaryDirectory(dir=".local") as folder:
    root = Path(folder).resolve()
    db = root / "cluster"
    pw = secrets.token_hex(24)
    password = root / "pw"
    password.write_text(pw + "\n", encoding="ascii")
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    subprocess.run(
        [
            binary / "initdb.exe",
            "-D",
            db,
            "-U",
            "postgres",
            "--auth=scram-sha-256",
            "--pwfile",
            password,
            "--locale=C",
            "--encoding=UTF8",
        ],
        check=True,
    )
    ctl = [binary / "pg_ctl.exe", "-D", db, "-w"]
    subprocess.run(
        [*ctl, "-l", root / "server.log", "-o", f"-h 127.0.0.1 -p {port}", "start"],
        check=True,
    )
    try:
        os.environ["TEST_DATABASE_URL"] = (
            f"postgresql+psycopg://postgres:{pw}@127.0.0.1:{port}/postgres"
        )
        subprocess.run([sys.executable, "-m", "pytest", "-q", "--tb=short"], check=True)
    finally:
        subprocess.run([*ctl, "stop", "-m", "fast"], check=True)
