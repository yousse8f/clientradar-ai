# ClientRadar AI

For SnapDeploy, Neon and scheduled discovery see [the deployment guide](DEPLOYMENT.md).

Private opportunity research, evidence review and follow-up tracking for one owner. Start with an empty database. No model, third-party account or cloud subscription required for manual discovery.

## Windows quick start

From D:\Projects\ClientRadar-AI in PowerShell with Python 3.12 and Node 24 available, run

```powershell
.\scripts\start.ps1
```

The script creates missing dependencies, builds a missing dashboard bundle, migrates SQLite and prompts for an owner password on first use. Open http://127.0.0.1:8000. For existing installations after changes run the following before restarting.

```powershell
.venv\Scripts\python -m pip install -r requirements.lock pytest ruff
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
```

Optionally run `.venv\Scripts\python -m backend.jobs` in a second terminal for minute scheduling without Redis. Use one scheduler. Manual discovery runs in the web process by default. An interrupted job can be cancelled then resumed from the Live Discovery view.

1. Edit Professional Profile and Portfolio. Enter your own experience. The default skills and market weights are editable.
2. Add an authorized source in Data Sources using [source contracts](docs/SOURCES.md). Select Run discovery. Monitor progress under Live Discovery. Click a title to review evidence, score, published channels and CRM history. Check remote restrictions yourself.
3. Select rows on Opportunities to export. With no selection, the export contains all opportunities including filtered-out rows. Contact export includes all channels. Keep these files private.
4. Configure provider variables in a local .env using .env.example. Restart. Select a provider, model ID and optional fallback in AI Control Center. Test inference sends a short technical requirement and validates the response. Groq supports GROQ_KEY or GROQ_API_KEY with openai/gpt-oss-20b. Use only a free account. Optional automatic analysis sends up to three candidate listings per run and stops on provider failure. Set the same provider secrets in Actions. Fallback requires the matching PROVIDER_MODEL variable. Off by default.
5. Set a Cairo hour in Settings for discovery. The reporting schedule runs at 07:00 Cairo. Daily means since local midnight, weekly and monthly cover 7 and 30 calendar days including today. SMTP delivery requires settings opt-in and environment credentials. No external outreach function exists.

Read [testing](TESTING.md), [deployment](DEPLOYMENT.md), [security](SECURITY.md), [design](ARCHITECTURE.md), [open work](TASKS.md) and [progress](PROGRESS.md). This is a native-tested implementation with outstanding production gates.
