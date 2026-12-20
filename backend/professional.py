from fastapi import Request, HTTPException
from .auth import api, Input, Field, throttle
from .db import engine, profile, edit
from .ranking import rescore, detect
from typing import Literal
from datetime import date
import subprocess, sys
from pathlib import Path
from starlette.concurrency import run_in_threadpool


class Project(Input):
    name: str = Field(min_length=1, max_length=160)
    description: str = ""
    technologies: str = ""
    responsibilities: str = ""
    problems: str = ""
    complexity: str = ""
    screenshots: str = ""
    website: str = ""
    github: str = ""
    deployment: str = ""
    achievements: str = ""
    completion: date | None = None
    industry: str = ""
    evidence: str = ""


class Version(Input):
    name: str = Field(min_length=1, max_length=160)
    text: str = Field(min_length=1, max_length=24000)
    skills: str = ""
    active: bool = False


class Details(Input):
    title: str = ""
    specialization: str = ""
    years: int | None = Field(default=None, ge=0, le=90)
    proficiency: str = ""
    languagesCode: str = ""
    frameworks: str = ""
    databases: str = ""
    cloud: str = ""
    ai: str = ""
    mobile: str = ""
    backend: str = ""
    frontend: str = ""
    devops: str = ""
    apis: str = ""
    automation: str = ""
    languages: str = ""
    country: str = ""
    remote: Literal["", "yes", "no"] = ""
    employment: str = ""
    industries: str = ""
    salary: str = ""
    freelance: str = ""
    work: list[Project] = Field(default_factory=list, max_length=60)
    versions: list[Version] = Field(default_factory=list, max_length=8)


@api.post("/details")
def save_details(info: Details):
    if sum(v.active for v in info.versions) > 1 or len(
        {w.name.strip().casefold() for w in info.work}
    ) != len(info.work):
        raise HTTPException(422, "Use distinct project names and one active CV")
    with engine.begin() as c:
        edit(c, profile, 1, details=info.model_dump(mode="json"))
        rescore(c)
    return True


@api.post("/capabilities")
def suggestions(project: Project):
    return sorted(
        detect(
            " ".join(
                [
                    project.description,
                    project.problems,
                    project.responsibilities,
                    project.evidence,
                ]
            )
        )
    )


def parse_document(data):
    try:
        result = subprocess.run(
            [sys.executable, "-I", str(Path(__file__).with_name("document.py"))],
            input=data,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=8,
            check=True,
        )
        text = result.stdout.decode()
    except (subprocess.SubprocessError, UnicodeError):
        raise HTTPException(
            422, "Use a readable text PDF or DOCX up to 15 pages and 24000 characters"
        )
    return {"text": text, "skills": ", ".join(sorted(detect(text)))}


@api.post("/cv")
async def read_cv(request: Request):
    throttle("document", 6)
    return await run_in_threadpool(parse_document, await request.body())
