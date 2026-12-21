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
    openssl = Path("C:/Program Files/Git/usr/bin/openssl.exe")
    if "--tls" in sys.argv:
        subprocess.run(
            [
                openssl,
                "req",
                "-x509",
                "-newkey",
                "rsa:2048",
                "-nodes",
                "-days",
                "1",
                "-subj",
                "/CN=localhost",
                "-addext",
                "subjectAltName=IP:127.0.0.1",
                "-keyout",
                db / "server.key",
                "-out",
                db / "server.crt",
            ],
            check=True,
            stderr=subprocess.DEVNULL,
        )
        with (db / "postgresql.conf").open("a") as settings:
            settings.write("\nssl = on\n")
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
        if "--edge" in sys.argv:
            import psycopg

            with psycopg.connect(
                os.environ["TEST_DATABASE_URL"].replace("+psycopg", ""), autocommit=True
            ) as conn:
                conn.execute("create database edge_tests")
            os.environ["TEST_DATABASE_URL"] = (
                os.environ["TEST_DATABASE_URL"].rsplit("/", 1)[0] + "/edge_tests"
            )
            env = {
                **os.environ,
                "DATABASE_URL": os.environ["TEST_DATABASE_URL"],
                "INITIAL_PASSWORD": secrets.token_urlsafe(),
            }
            for args in [["alembic", "upgrade", "head"], ["backend.setup"]]:
                subprocess.run([sys.executable, "-m", *args], env=env, check=True)
            subprocess.run(["node", "edge/test.mjs"], check=True)
        if "--tls" in sys.argv:
            subprocess.run(
                [sys.executable, "-m", "scripts.tls_smoke"],
                env={
                    **os.environ,
                    "SSL_CERT_FILE": str(db / "server.crt"),
                    "APP_ENV": "production",
                    "SECURE_COOKIE": "1",
                    "REDIS_URL": "",
                    "INITIAL_PASSWORD": secrets.token_urlsafe(),
                    "DATABASE_URL": os.environ["TEST_DATABASE_URL"].rsplit("/", 1)[0]
                    + "/smoke",
                },
                check=True,
            )
    finally:
        subprocess.run([*ctl, "stop", "-m", "fast"], check=True)
