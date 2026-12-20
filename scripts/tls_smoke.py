"""Run only from scripts/postgres.py against the disposable loopback cluster."""

import os
import psycopg
from sqlalchemy.engine import make_url
from fastapi.testclient import TestClient
from backend.serve import prepare

url = make_url(os.environ["TEST_DATABASE_URL"])
if url.host != "127.0.0.1" or make_url(os.environ["DATABASE_URL"]) != url.set(
    database="smoke"
):
    raise SystemExit("Expected isolated loopback cluster")
with psycopg.connect(
    host=url.host,
    port=url.port,
    user=url.username,
    password=url.password,
    dbname=url.database,
    autocommit=True,
    sslmode="verify-full",
    sslrootcert="system",
) as db:
    assert db.execute(
        "SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()"
    ).fetchone()[0]
    db.execute("CREATE DATABASE smoke")

password = os.environ["INITIAL_PASSWORD"]
prepare()
prepare()
os.environ["PUBLIC_HOST"] = "localhost"
from backend.main import app

with TestClient(app, base_url="https://localhost", headers={"x-radar": "1"}) as client:
    assert (
        client.get("/api/state", headers={"host": "example.invalid"}).status_code == 400
    )
    assert client.get("/ready").status_code == 200
    assert client.get("/api/state").status_code == 401
    result = client.post("/api/login", json={"password": password})
    assert result.status_code == 200
    cookie = result.headers["set-cookie"].lower()
    assert all(x in cookie for x in ("secure", "httponly", "samesite=strict"))
    assert client.get("/api/state").json()["external"] is (
        os.getenv("DISCOVERY_ENABLED") == "1"
    )
    assert client.get("/api/overview").json()["compact"] is True
print("TLS PostgreSQL, production startup, secure login and restart passed")
