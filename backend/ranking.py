from .db import *
import re


WEIGHTS = [30, 25, 15, 10, 10, 5, 5]
DIMENSIONS = [
    "Technical",
    "Projects",
    "Geography",
    "Seniority",
    "Employment",
    "Languages",
    "Industry",
]
TERMS = {
    "Backend Engineering": r"back[ -]?end",
    "Full Stack Development": r"full[ -]?stack",
    "REST APIs": r"rest(?:ful)? apis?",
    "PostgreSQL": r"postgres(?:ql)?",
    "C": r"c(?![+#])(?= programming| language| development| developer| engineer| skills|,|/|$)",
    "Device drivers": r"device drivers?|bsps?|board support packages?",
    "Kernel fundamentals": r"kernel(?:s)? (?:fundamentals|development|engineering|engineer|internals)|operating system kernels?",
    "Low-level systems": r"rtos|bare[ -]metal|embedded systems?|low[ -]level (?:system|software)|firmware",
    "Kubernetes": r"kubernetes|k8s",
    "React": r"react(?:\.js|js)?",
    "Node.js": r"node\.?js",
}
for name in "Python|Java|JavaScript|TypeScript|Docker|AWS|Azure|FastAPI|Django|Flask|Git|Rust|Redis|Terraform|Android|iOS|Flutter|Swift|Kotlin|C++|C#|DevOps|Golang|SQL|MySQL|GraphQL|Ruby|Rails|PHP|Laravel|Angular|Vue|PyTorch|TensorFlow".split(
    "|"
):
    TERMS[name] = re.escape(name)
PATTERNS = {
    k: re.compile(r"(?<!\w)(?:" + v + r")(?!\w)", re.I) for k, v in TERMS.items()
}


def detect(text):
    return {k for k, v in PATTERNS.items() if v.search(text)}


def capabilities(text):
    return detect(text) | {
        k
        for k in TERMS
        if k.casefold() in {x.strip().casefold() for x in text.split(",")}
    }


def context(c):
    p = one(c, profile, owner=1)
    info = p.details or {}
    cv = next((v for v in info.get("versions", []) if v["active"]), {})
    claims = capabilities(
        ", ".join(
            [x["name"] for x in rows(c, skills)]
            + [cv.get("skills", "")]
            + [
                info.get(k, "")
                for k in (
                    "languagesCode",
                    "frameworks",
                    "databases",
                    "cloud",
                    "ai",
                    "mobile",
                    "backend",
                    "frontend",
                    "devops",
                    "apis",
                    "automation",
                    "specialization",
                )
            ]
        )
    )
    proof = {
        x["name"]: capabilities(x["technologies"])
        for x in info.get("work", [])
        if x["responsibilities"].strip() and x["evidence"].strip()
    }
    return info, claims, proof


def evaluate(o, body, ctx, weights, reliable):
    info, claims, proof = ctx
    supported = set().union(*proof.values())
    known = claims | supported
    title = o.title
    reject = bool(
        re.search(
            r"\b(sales|marketing|recruit\w*|accountant|accounting|account executive|legal|counsel|hr|human resources|product manager|project manager|business development)\b",
            title,
            re.I,
        )
    )
    reasons = ["Role outside technical focus"] if reject else []
    engineering = bool(
        re.search(
            r"\b(engineer\w*|developer|devops|architect|sre|programmer|mlops|full.stack|software|automation|data scientist)\b",
            title,
            re.I,
        )
    )
    specialist = bool(
        re.search(
            r"\b(kernel|firmware|embedded|silicon enablement|device driver)\b",
            title,
            re.I,
        )
    )
    preferred = set()
    required = detect(title)
    section = re.split(
        r"\b(?:what we are looking for in you|minimum qualifications|what you bring|required skills|must.have skills)\b",
        body,
        flags=re.I,
    )[-1]
    core, *extras = re.split(
        r"\b(?:extra points|preferred qualifications|nice[ -]to[ -]have|what we offer|about the company)\b",
        section,
        flags=re.I,
        maxsplit=1,
    )
    if extras and not re.match(
        r"\s*(?:what we offer|about the company)", section[len(core) :], re.I
    ):
        preferred.update(detect(extras[0]))
    for sentence in re.split(r"[\n;]|(?<=\.)\s+", core):
        if re.search(
            r"preferred|nice[ -]to[ -]have|a plus|an advantage|bonus", sentence, re.I
        ):
            preferred.update(detect(sentence))
        else:
            required.update(detect(sentence))
    if specialist:
        required.add("Low-level systems")
        if {"Kernel fundamentals", "Device drivers"} <= known:
            known = known | {"Low-level systems"}
    preferred -= required
    matched = required & known
    missing = required - known
    projects = [name for name, tech in proof.items() if tech & required]
    denom = max(1, len(required))
    worldwide = o.remote == "Worldwide signal"
    remote = worldwide and info.get("remote") == "yes"
    if not remote:
        reasons.append("Remote eligibility unconfirmed")
    residence = re.search(
        r"\bmust (?:reside|live|be based) in (?:the )?(United States|Canada|Australia|United Kingdom|Germany|France|Egypt)(?=[.;\n]|$)",
        body,
        re.I,
    )
    countries = {
        "us": "united states",
        "usa": "united states",
        "uk": "united kingdom",
        "canada": "canada",
        "australia": "australia",
        "egypt": "egypt",
        "france": "france",
        "germany": "germany",
        "united states": "united states",
        "united kingdom": "united kingdom",
    }
    country = countries.get(info.get("country", "").strip().lower())
    if residence and country and country != residence[1].lower():
        reject = True
        reasons.append("Incompatible residence requirement")
    experience = re.search(
        r"\b(\d{1,2})\+? years? (?:of )?(?:professional )?experience", body, re.I
    )
    years = info.get("years")
    if (
        experience
        and years is not None
        and years < int(experience[1])
        and re.search(
            r"(?:minimum|at least|required) (?:of )?" + re.escape(experience[0]),
            body,
            re.I,
        )
    ):
        reject = True
        reasons.append("Below minimum experience")
    kind = (
        "freelance"
        if o.category == "freelance"
        else "contract"
        if re.search(r"\b(contract|contractor|part.time|temporary)\b", title, re.I)
        else "employment"
        if o.category == "job"
        else o.category
    )
    languages = {
        x
        for x in ("English", "French", "German", "Spanish", "Arabic")
        if re.search(r"\b" + x + r"\b", body, re.I)
    }
    lang = all(x.lower() in info.get("languages", "").lower() for x in languages)
    selected = {
        k.strip() for k in info.get("employment", "").lower().split(",") if k.strip()
    }
    if selected and kind not in selected:
        reasons.append("Outside preferred employment types")
    if not projects:
        reasons.append("No supporting project")
    if not lang:
        reasons.append("Language requirement unconfirmed")
    if not required:
        reasons.append("Technical requirements unconfirmed")
    if missing:
        reasons.append("Technical evidence missing")
    ratios = [
        len(matched) / denom,
        len(required & supported) / denom,
        int(remote),
        int(bool(experience and years is not None and years >= int(experience[1]))),
        int(kind in selected),
        int(bool(languages and lang)),
        int(
            any(
                len(x.strip()) > 2 and x.strip().lower() in body.lower()
                for x in info.get("industries", "").split(",")
            )
        ),
    ]
    parts = {
        k: round(v * w, 1)
        for k, v, w in zip(
            DIMENSIONS, ratios, weights if len(weights) == 7 else WEIGHTS
        )
    }
    total = round(sum(parts.values()))
    if reject:
        total = 0
    elif not matched or (specialist and "Low-level systems" in missing):
        total = min(total, 20)
    elif reasons or not engineering:
        total = min(total, 59)
    qualified = bool(
        total >= 70
        and reliable
        and kind in ("employment", "contract", "freelance")
        and engineering
    )
    parts.update(
        Reasons=reasons,
        Preference=o.adjustment + o.feedback * 5,
        Matched=sorted(matched),
        Missing=sorted(missing),
        Preferred=sorted(preferred),
        Supporting=projects,
        Reliable=reliable,
        Category=kind,
        Decision="Rejected" if reject else "Qualified" if qualified else "Review",
        Version=3,
    )
    return dict(
        total=total,
        breakdown=parts,
        priority="High" if qualified else "Medium" if total >= 45 else "Low",
        confidence="Medium" if projects and not missing else "Review",
        quality="Listing" if o.category in ("job", "freelance") else "Secondary",
    )


def rank(c, oid):
    o = one(c, opps, id=oid)
    body = rows(c, evidence, opportunity=oid)[0]["body"]
    data = evaluate(
        o,
        body,
        context(c),
        config(c)["weights"],
        bool(one(c, contacts, company=o.company, channel=o.url)),
    )
    prev = one(c, scores, opportunity=oid)
    if prev:
        edit(c, scores, prev.id, **data)
    else:
        add(c, scores, opportunity=oid, **data)


def rescore(c):
    ctx = context(c)
    weights = config(c)["weights"]
    latest = sa.select(sa.func.max(evidence.c.id)).group_by(evidence.c.opportunity)
    published = set(c.execute(sa.select(contacts.c.company, contacts.c.channel)).all())
    query = (
        sa.select(opps, evidence.c.body).join(evidence).where(evidence.c.id.in_(latest))
    )
    updates = [
        dict(
            oid=o.id,
            **evaluate(o, o.body, ctx, weights, (o.company, o.url) in published),
        )
        for o in c.execute(query)
    ]
    if updates:
        c.execute(
            scores.update()
            .where(scores.c.opportunity == sa.bindparam("oid"))
            .values({k: sa.bindparam(k) for k in updates[0] if k != "oid"}),
            updates,
        )


def candidate(o, breakdown):
    from datetime import timedelta

    return (
        breakdown.get("Decision") == "Qualified"
        and o.get("listed") == 1
        and o.get("seen")
        and o["seen"] >= (datetime.now(timezone.utc) - timedelta(hours=48)).isoformat()
    )
