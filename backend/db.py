import os
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from dotenv import load_dotenv
import sqlalchemy as sa

if os.getenv("APP_ENV") != "production":
    load_dotenv()
env = os.getenv
production = env("APP_ENV") == "production"
external = production and not env("REDIS_URL") and env("DISCOVERY_ENABLED") == "1"


def database_url(raw, direct=False):
    url = sa.engine.make_url(raw)
    if url.drivername in ("postgres", "postgresql"):
        url = url.set(drivername="postgresql+psycopg")
    if production:
        if url.drivername != "postgresql+psycopg" or not url.host or not url.database:
            raise ValueError("Production requires PostgreSQL")
        if set(url.query) - {"sslmode", "channel_binding", "sslrootcert"}:
            raise ValueError("Unexpected PostgreSQL URL options")
        if direct and url.host.endswith(".neon.tech"):
            url = url.set(host=url.host.replace("-pooler.", ".", 1))
        url = url.update_query_dict({"sslmode": "verify-full", "sslrootcert": env("PGSSLROOTCERT", "system")})
    return url


def database_engine(direct=False):
    url = database_url(env("DATABASE_URL", "sqlite:///radar.db"), direct)
    options = {}
    if url.get_backend_name() == "postgresql":
        options.update(
            pool_size=2,
            max_overflow=0,
            pool_timeout=10,
            connect_args={"connect_timeout": 10, "prepare_threshold": None},
        )
    return sa.create_engine(url, pool_pre_ping=True, hide_parameters=True, **options)


engine = database_engine()
if engine.dialect.name == "sqlite":

    @sa.event.listens_for(engine, "connect")
    def fk(conn, _):
        conn.execute("pragma foreign_keys=on")
        conn.execute("pragma busy_timeout=15000")


meta = sa.MetaData()


def now():
    return datetime.now(timezone.utc).isoformat()


cairo = ZoneInfo("Africa/Cairo")


def table(name, fields="", unique=""):
    cols = [
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("created", sa.String, default=now, index=True),
    ]
    for f in fields.split():
        key, _, kind = f.partition(":")
        if kind.startswith("@"):
            cols.append(
                sa.Column(
                    key,
                    sa.Integer,
                    sa.ForeignKey(kind[1:] + ".id", ondelete="CASCADE"),
                    index=True,
                )
            )
        else:
            cols.append(
                sa.Column(key, {"i": sa.Integer, "j": sa.JSON}.get(kind, sa.Text))
            )
    return sa.Table(
        name, meta, *cols, *([sa.UniqueConstraint(*unique.split())] if unique else [])
    )


users = table("users", "name password", "name")
sessions = table("sessions", "owner:@users digest csrf expires:i", "digest")
profile = table(
    "profiles",
    "owner:@users experience portfolio projects availability markets:j details:j",
    "owner",
)
skills = table("skills", "owner:@users name", "owner name")
settings = table("settings", "value:j")
companies = table("companies", "name domain website facts:j checked", "domain")
sources = table(
    "sources", "kind board company:@companies enabled:i error checked", "kind board"
)
jobs = table("jobs", "status done:j errors:j stats:j updated cursor:j")
opps = table(
    "opportunities",
    "company:@companies title url location market remote category status adjustment:i feedback:i fingerprint seen listed:i",
    "fingerprint",
)
evidence = table(
    "evidence",
    "opportunity:@opportunities source:@sources url body digest",
    "opportunity digest",
)
signals = table("signals", "opportunity:@opportunities label mode", "opportunity label")
contacts = table(
    "contacts", "company:@companies channel url status checked", "company channel"
)
checks = table("verification", "contact:@contacts status detail")
research = table("research", "company:@companies evidence:@evidence result:j provider")
requests = table("ai_requests", "provider model tokens:i cachekey result:j error")
scores = table(
    "scores",
    "opportunity:@opportunities total:i breakdown:j confidence quality priority",
    "opportunity",
)
activities = table("activities", "opportunity:@opportunities status note tags")
followups = table("followups", "opportunity:@opportunities due closed:i")
reports = table("reports", "period data:j")
audit = table("audit", "action")


def add(c, t, **kw):
    return c.execute(t.insert().values(**kw)).inserted_primary_key[0]


def rows(c, t, **kw):
    return [
        dict(x)
        for x in c.execute(
            sa.select(t).filter_by(**kw).order_by(t.c.id.desc())
        ).mappings()
    ]


def one(c, t, **kw):
    return c.execute(sa.select(t).filter_by(**kw)).mappings().first()


def edit(c, t, id, **kw):
    c.execute(t.update().where(t.c.id == id).values(**kw))


def config(c):
    return one(c, settings, id=1)["value"]
