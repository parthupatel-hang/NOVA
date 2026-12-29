# NOVA Backend — Foundation + Authentication

This backend is the first real server-side foundation for NOVA. The approved frontend is intentionally left visually untouched.

## Stack

- Python 3.10+
- FastAPI
- SQLAlchemy 2
- PostgreSQL
- JWT access tokens
- Argon2 password hashing
- CORS for the local React/Vite frontend

## Implemented in this milestone

- FastAPI application and API versioning
- PostgreSQL connection
- Users, pending registrations, sessions and verification-code tables
- Password hashing with Argon2
- Registration request + server-side pending registration
- Six-digit registration verification
- Development OTP output (console + development response only)
- Real account creation only after successful verification
- Password login
- Short-lived JWT access tokens
- Rotating refresh tokens
- Refresh-token revocation on logout
- Authenticated `/me`
- CORS for the local frontend
- `/health` database check

## Intentionally still pending

- Production email/SMS OTP delivery provider
- WebAuthn registration/authentication
- Google/Microsoft/Apple OAuth/OIDC callbacks
- Password-reset email delivery
- Trusted-device registration/revocation
- Rate limiting / distributed abuse protection
- Full audit/security-event persistence

These are not faked by the backend.

## Windows setup

From `backend`:

```powershell
py -3.10 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Start PostgreSQL:

```powershell
docker compose up -d postgres
```

Run API:

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Health:

`http://127.0.0.1:8000/api/v1/health`

Swagger:

`http://127.0.0.1:8000/docs`

Before production, replace `NOVA_JWT_SECRET` with a long random secret and disable `NOVA_DEV_SHOW_OTP`.

## Human-like interaction profile

The Human Interaction Core adds account-scoped conversation preferences at `GET/PATCH /api/v1/nova/personality`. It supports conversation style, warmth, humor, response detail, proactivity, response language, and an optional form of address. The preferences guide Gemini's conversational style only; they do not grant tool, file, device, or operating-system permissions. Tone detection is a weak text cue and is not an emotional or psychological assessment.


This release retains the existing Python 3.10.11 environment. The `google-genai` dependency is capped below 2.34 because 2.34+ requires Python 3.11 or newer.
