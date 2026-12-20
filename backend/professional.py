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
    sections: dict[str, str] = Field(default_factory=dict, max_length=8)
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
    return {
        "text": text,
        "skills": ", ".join(sorted(detect(text))),
        "sections": sections(text),
    }


def sections(text):
    import re

    headings = {
        "experience": r"(?:(?:work|professional) )?experience|الخبرات?",
        "projects": r"(?:selected )?projects|المشاريع",
        "education": r"education|التعليم",
        "certifications": r"certifi(?:cations|cates)|الشهادات",
        "languages": r"languages|اللغات",
        "specialization": r"speciali[sz]ation|التخصص",
        "seniority": r"seniority|المستوى الوظيفي",
        "skills": r"(?:technical )?skills|المهارات",
    }
    result = {}
    current = None
    for line in text.splitlines():
        key, sep, rest = line.strip().partition(":")
        title = next(
            (
                name
                for name, pattern in headings.items()
                if re.fullmatch(pattern, key.strip(), re.I)
            ),
            None,
        )
        if title:
            current = title
            line = rest
        if current and line.strip():
            result.setdefault(current, []).append(line.strip())
    return {k: "\n".join(v)[:2500] for k, v in result.items()}


@api.post("/cv")
async def read_cv(request: Request):
    throttle("document", 6)
    return await run_in_threadpool(parse_document, await request.body())


class Review(Input):
    text: str = Field(min_length=1, max_length=24000)
    purpose: Literal["cv", "portfolio"]


@api.post("/professional/review")
def review(document: Review):
    from .db import config, requests, add
    from ai_engine.providers import infer
    import time

    throttle("professional", 3)
    with engine.connect() as c:
        cfg = config(c)
    provider = cfg["provider"]
    model = cfg["model"]
    if provider == "off" or not model:
        raise HTTPException(409, "Select a provider and model")
    started = time.monotonic()
    tokens = error = None
    try:
        selected, tokens = infer(provider, model, document.text, document.purpose)
        lines = selected["requirements"]
        skills = sorted(detect(" ".join(lines)))
    except Exception as exc:
        error = type(exc).__name__
    # Store usage only. Never copy CV or portfolio text into the shared research log.
    with engine.begin() as c:
        add(
            c,
            requests,
            provider=provider,
            model=model,
            tokens=tokens,
            error=error,
            result={
                "purpose": document.purpose,
                "latency_ms": round(1000 * (time.monotonic() - started)),
            },
        )
    if error:
        raise HTTPException(502, "Provider unavailable or response rejected")
    return {"skills": skills, "evidence": lines}
