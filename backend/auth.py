import hashlib, secrets, time, threading
from collections import defaultdict, deque
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import FastAPI, Request, HTTPException, Depends
from pydantic import BaseModel, Field, ConfigDict
from .db import *

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
from starlette.middleware.gzip import GZipMiddleware

app.add_middleware(GZipMiddleware, minimum_size=2048, compresslevel=3)
secure = production or env("SECURE_COOKIE") == "1"

if production:
    from fastapi.exceptions import RequestValidationError
    from fastapi.responses import JSONResponse

    @app.exception_handler(RequestValidationError)
    async def invalid_input(request, exc):
        return JSONResponse({"detail": "Invalid input"}, 422)


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_max_length=8000, allow_inf_nan=False)


class Login(Input):
    password: str = Field(max_length=256)


password_gate = threading.Lock()
limits = defaultdict(deque)
lock = threading.Lock()


def throttle(key, n):
    with lock:
        q = limits[key]
        while q and q[0] < time.time() - 60:
            q.popleft()
        if len(q) >= n:
            raise HTTPException(429, "Slow down")
        q.append(time.time())


@app.middleware("http")
async def guard(r: Request, call_next):
    if production and r.url.path not in ("/health", "/ready"):
        from fastapi.responses import Response

        host = env("PUBLIC_HOST")
        if host and r.headers.get("host", "").split(":")[0].lower() != host.lower():
            return Response(status_code=400)
    if r.method != "GET" and (
        r.headers.get("x-radar") != "1"
        or not r.headers.get("content-length", "").isdigit()
        or int(r.headers["content-length"])
        > {"/api/cv": 3000000, "/api/details": 320000}.get(r.url.path, 64000)
    ):
        from fastapi.responses import Response

        return Response(status_code=403)
    try:
        resp = await call_next(r)
    except Exception as exc:
        import logging
        from fastapi.responses import JSONResponse

        logging.getLogger("uvicorn.error").error(
            "Request failed (%s)", type(exc).__name__
        )
        resp = JSONResponse({"detail": "Service unavailable"}, 503)
    resp.headers.update(
        {
            "Content-Security-Policy": "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "Cache-Control": "no-store",
            "X-Frame-Options": "DENY",
        }
    )
    return resp


@app.get("/health")
def health():
    return {"alive": True}


@app.get("/ready")
def ready():
    with engine.connect() as c:
        if not one(c, users, id=1):
            raise HTTPException(503, "Not ready")
        return {"configured": True}


@app.post("/api/login")
def login(body: Login, r: Request):
    from fastapi.responses import JSONResponse

    throttle("login", 8)
    with engine.begin() as c:
        u = one(c, users, id=1)
        try:
            with password_gate:
                valid = u and PasswordHasher().verify(u.password, body.password)
        except VerificationError:
            valid = False
        add(c, audit, action="login" if valid else "login denied")
        if not valid:
            return JSONResponse({"detail": "Access denied"}, 401)
        token = secrets.token_urlsafe(40)
        c.execute(sessions.delete().where(sessions.c.expires < time.time()))
        add(
            c, sessions, owner=1, digest=digest(token), expires=int(time.time()) + 28800
        )
        out = JSONResponse(True)
        out.set_cookie(
            "radar",
            token,
            max_age=28800,
            httponly=True,
            secure=secure,
            samesite="strict",
        )
        return out


def owner(r: Request):
    if not r.cookies.get("radar"):
        raise HTTPException(401, "Sign in")
    throttle("api", 180)
    with engine.begin() as c:
        session = one(c, sessions, digest=digest(r.cookies.get("radar", "")))
        if not session or session.expires < time.time():
            raise HTTPException(401, "Sign in")
        if r.method != "GET":
            add(c, audit, action=r.url.path[:150])
        return session.id


from fastapi import APIRouter

api = APIRouter(prefix="/api", dependencies=[Depends(owner)])


@api.post("/logout")
def logout(id: int = Depends(owner)):
    with engine.begin() as c:
        c.execute(sessions.delete().where(sessions.c.id == id))


class PasswordChange(Input):
    current: str = Field(max_length=256)
    replacement: str = Field(min_length=20, max_length=256)


@api.post("/account/password")
def change_password(data: PasswordChange, session: int = Depends(owner)):
    throttle("password-change", 4)
    if data.current == data.replacement or len(data.replacement.strip()) < 20:
        raise HTTPException(
            422, "Choose a different password of at least 20 characters"
        )
    with engine.begin() as c, password_gate:
        user = c.execute(
            sa.select(users).where(users.c.id == 1).with_for_update()
        ).first()
        hasher = PasswordHasher()
        try:
            hasher.verify(user.password, data.current)
        except VerificationError:
            raise HTTPException(403, "Incorrect current password")
        edit(c, users, user.id, password=hasher.hash(data.replacement))
        c.execute(
            sessions.delete().where(sessions.c.owner == 1, sessions.c.id != session)
        )
    return True
