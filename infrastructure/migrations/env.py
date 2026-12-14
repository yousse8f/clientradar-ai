from alembic import context
from backend.db import database_engine, meta


def migrate(c):
    if c.dialect.name == "postgresql":
        c.exec_driver_sql("SET LOCAL lock_timeout = '15s'")
        c.exec_driver_sql("SET LOCAL statement_timeout = '90s'")
        c.exec_driver_sql("SELECT pg_advisory_xact_lock(7394101)")
    context.configure(connection=c, target_metadata=meta)
    with context.begin_transaction():
        context.run_migrations()


if "connection" in context.config.attributes:
    migrate(context.config.attributes["connection"])
else:
    with database_engine(direct=True).begin() as connection:
        migrate(connection)
