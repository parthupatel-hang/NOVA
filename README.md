# NOVA — Your Personal AI System

NOVA is a personal AI system project that combines a web-based interface, a FastAPI backend, Gemini-powered conversation, real-time voice experiments, and a Windows desktop sidecar.

> **Project status:** Active development. This repository documents the current development snapshot; it is not a claim of production readiness or complete autonomous computer control.

## Overview

NOVA is being developed around a modular architecture:

- **Frontend:** React, TypeScript, Vite and Tailwind CSS.
- **Backend:** Python, FastAPI, SQLAlchemy and PostgreSQL.
- **AI provider:** Google Gemini through the `google-genai` SDK.
- **Voice:** Browser-based live voice integration and supporting voice services.
- **Windows integration:** A local desktop agent for selected, explicitly scoped desktop operations.
- **Tests:** Backend and desktop-agent tests are included where available.

## Features

- Registration with OTP verification (development mode), login and rotating refresh tokens.
- Gemini chat with saved, per-user conversations and personal memories.
- Gemini Live voice with a browser voice fallback (Gujarati, Hindi, English).
- Task management and conversation-style preferences.
- Windows desktop agent: open and close apps, type into a window, browse, read the screen on request, list workspace files.

See [docs/FEATURE_STATUS.md](docs/FEATURE_STATUS.md) for what is implemented and what is still UI-only.

> **Before you run it:** Gemini can type text into and close windows on your PC through the desktop agent, with no separate approval prompt. Run it only on a machine and account you trust.

## Repository structure

```text
NOVA/
├── backend/         # FastAPI application, models, services, tests
├── desktop_agent/   # Local Windows sidecar and tests
├── frontend/        # React + TypeScript + Vite app
├── docs/            # Feature status, roadmap, technical notes
├── START_NOVA.bat   # Windows launcher
└── START_NOVA.ps1
```

## Prerequisites

- Windows 10/11 (desktop-agent features are Windows-specific)
- Python 3.10.x
- Node.js and npm compatible with the frontend toolchain
- PostgreSQL 17 (or a compatible PostgreSQL version)
- A Google Gemini API key

## Quick start (Windows)

1. Start PostgreSQL. With Docker: `cd backend` then `docker compose up -d postgres`.
2. Run `backend\SETUP_BACKEND.bat`. It creates the virtual environment and `backend\.env`.
3. In `backend\.env`, set `NOVA_DATABASE_URL`, `NOVA_JWT_SECRET` and `NOVA_GEMINI_API_KEY`. For the Docker database, the URL is `postgresql+psycopg://nova:nova@localhost:5432/nova`.
4. Run `START_NOVA.bat`. It installs missing dependencies, creates a local agent token and starts all three services.
5. Open `http://127.0.0.1:5173`. In development, the OTP code is printed in the backend window.

API documentation is at `http://127.0.0.1:8000/docs`.

Optional browser page reading: run `desktop_agent\INSTALL_BROWSER_AUTOMATION.bat` once.

## Manual start

```powershell
# Backend (after step 2 above)
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

# Frontend (second terminal)
cd frontend
npm install
npm run dev
```

For the desktop agent, see [desktop_agent/README.md](desktop_agent/README.md).

## Running tests

Backend tests:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m pip install pytest
python -m pytest
```

Desktop-agent tests:

```powershell
cd desktop_agent
.\.venv\Scripts\Activate.ps1
python -m pip install pytest
python -m pytest
```

Install the relevant requirements first. Test coverage is partial and passing tests do not establish full system correctness.

## Known issues

- Typing text into another application was reported as not working on Windows; closing WhatsApp worked. It still needs debugging.
- The `/profile` API exists in `backend/app/api/profile.py` but is not registered in `app/main.py`.
- The full app has not been verified end to end on a clean machine.

## Security notes

- Keep API keys, database passwords, JWT secrets and desktop-agent tokens out of Git.
- Use the provided `.env.example` files as templates, not as production configurations.
- Replace development secrets before any deployment.
- Do not expose the local desktop agent to untrusted networks.
- Desktop actions must remain scoped and subject to the confirmation boundaries implemented by the project.
- Review dependencies and security controls before using NOVA with sensitive data.

If a real credential has ever been committed to a public repository, deleting the file is not sufficient: revoke or rotate that credential.

## Documentation

- [Backend](backend/README.md)
- [Desktop agent](desktop_agent/README.md)
- [Frontend](frontend/README.md)
- [Feature status](docs/FEATURE_STATUS.md)
- [Roadmap](docs/HUMAN_INTELLIGENCE_ROADMAP.md)
- [MARK LVIII reference map](docs/MARK_LVIII_REFERENCE_MAP.md)

## Acknowledgements

Some architectural ideas are adapted from MARK LVIII (CC BY-NC 4.0). See the [reference map](docs/MARK_LVIII_REFERENCE_MAP.md).

## License

No license has been selected yet. Unless a license is added, the default copyright restrictions apply; others do not automatically receive permission to reuse or redistribute this project.

---

**NOVA — Your Personal AI System**
