from .db import *
from getpass import getpass
from argon2 import PasswordHasher

defaults = "Backend Engineering,Full Stack Development,AWS,Cloud Infrastructure,DevOps,Docker,Linux,VPS Management,REST APIs,Database Engineering,PostgreSQL,Mobile Development,Android,iOS,AI Integration,SaaS Development,MVP Development,Workflow Automation,API Integration,Technical Consulting".split(
    ","
)
if __name__ == "__main__":
    pw = env("INITIAL_PASSWORD") or getpass("Owner password (14+ characters): ")
    if not 14 <= len(pw) <= 256:
        raise SystemExit("Require 14–256 characters")
    with engine.begin() as c:
        if not one(c, users, id=1):
            add(c, users, name="owner", password=PasswordHasher().hash(pw))
            add(
                c,
                profile,
                owner=1,
                markets={
                    "US": 60,
                    "UK": 10,
                    "EU": 10,
                    "Canada": 8,
                    "Australia": 7,
                    "Other": 5,
                },
            )
            for name in defaults:
                add(c, skills, owner=1, name=name)
            add(
                c,
                settings,
                value=dict(
                    weights=[30, 30, 20, 10, 10],
                    provider="off",
                    model="",
                    fallback="off",
                    retention=90,
                    target=100,
                    hour=-1,
                    email=False,
                ),
            )
        else:
            print("Owner already exists")
