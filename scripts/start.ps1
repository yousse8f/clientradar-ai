$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot)
$python = ".venv/Scripts/python.exe"
if (!(Test-Path $python)) {
    python -m venv .venv
    if ($LASTEXITCODE) { exit $LASTEXITCODE }
    & $python -m pip install -r requirements.lock pytest ruff
    if ($LASTEXITCODE) { exit $LASTEXITCODE }
}
if (!(Test-Path frontend/dist/index.html)) {
    npm.cmd --prefix frontend ci
    if ($LASTEXITCODE) { exit $LASTEXITCODE }
    npm.cmd --prefix frontend run build
    if ($LASTEXITCODE) { exit $LASTEXITCODE }
}
& $python -m alembic upgrade head
if ($LASTEXITCODE) { exit $LASTEXITCODE }
& $python -c "from backend.db import *; c=engine.connect(); initialized=one(c,users,id=1); c.close(); import runpy; initialized or runpy.run_module('backend.setup',run_name='__main__')"
if ($LASTEXITCODE) { exit $LASTEXITCODE }
if (!$env:PORT) { $env:PORT=8000 }
& $python -m uvicorn backend.main:app --host 127.0.0.1 --port $env:PORT
