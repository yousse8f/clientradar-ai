from .db import engine, one, users, env
import runpy

with engine.connect() as c:
    initialized = one(c, users, id=1)
if not initialized:
    if not env("INITIAL_PASSWORD"):
        raise SystemExit("Set INITIAL_PASSWORD for first boot")
    runpy.run_module("backend.setup", run_name="__main__")
