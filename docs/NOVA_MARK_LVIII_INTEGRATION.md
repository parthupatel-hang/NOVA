# NOVA — MARK LVIII-inspired integration status

This release keeps the NOVA React/TypeScript HUD, FastAPI backend, PostgreSQL data model, existing authentication, per-user conversations, memories, tasks, and NOVA identity. It adapts selected architectural patterns from MARK LVIII; it does not copy MARK's PyQt interface or replace NOVA's account/security model.

## Connected in this release

| Area | Status in this release | Notes |
|---|---|---|
| Gemini text model | Connected | Existing model remains primary; retries and configured fallback models are used for transient/service/model errors. |
| Gemini Live voice | Connected in source | Live WebSocket endpoint uses `gemini-live-1`, Charon preset, browser microphone streaming, audio playback, speech transcripts and tool calls. Requires Gemini Live API access. |
| Existing voice fallback | Preserved | If Live session cannot start, existing NOVA browser voice path is used. |
| Installed app discovery | Connected in source | Windows Start Apps, Start Menu/Desktop shortcuts, common inbox apps, fuzzy matching, Gujarati alias support. Windows test required. |
| App launch | Connected in source | Launch accepted status reported honestly; complete app startup/window verification is not guaranteed. |
| Desktop screen | Connected in source | Primary display screenshot and active-window inspection; only when explicitly requested. |
| Browser | Connected in source | Separate NOVA browser profile per NOVA account; optional Playwright enables page reading/tabs/link following. |
| Workspace file listing | Connected in source | Each NOVA account has an isolated workspace; no general home-directory listing. |
| Per-account UI local state | Improved | Events, devices, local memories, notifications, settings, appearance, audit log, files, knowledge labels and chat-panel layout use account-scoped browser storage. |
| Gemini desktop tools | Connected in source | Tool calling only exposes app discovery/open, website/search, current browser page/link, active window, and isolated workspace listing. |

## Not yet MARK LVIII parity

The following are not implemented in this release and must not be described as working: always-on `NOVA` wake-word service; generalized screen-understanding planner that can autonomously click/type across arbitrary UI; full mouse/keyboard/window control approval workflow; complete file CRUD and PDF/Office/media processing; coding/developer agent; checkpointed background research agents; scheduled routines/proactive monitoring; face recognition/gesture recognition; mobile dashboard; game updater; flight/weather/media integrations; full undo/rollback system for all OS actions.

## Architecture decisions

- Keep NOVA's React HUD and FastAPI/PostgreSQL core.
- Keep the user's Python 3.10.11 backend environment. The Google Gen AI SDK constraint remains below 2.34 because newer package versions require a newer Python runtime.
- Use the Gemini Live WebSocket/Bidi path with `gemini-live-1`, which is the documented production upgrade for existing BidiGenerateContent clients and supports over 70 languages. The full-duplex-only `gemini-live-duplex-1` is not used here because it requires the newer Live Interactions API.
- Keep Charon as the requested default preset. A Gemini account/API key must have Live API access; preset availability is determined by Google's service.
- Keep per-user account ownership in NOVA's backend. The sidecar receives an account ID only from the authenticated backend and uses account-scoped workspace and browser profile paths.
- No raw API keys, database passwords, JWT secrets, local tokens, `.env` files, `.venv`, or `node_modules` are shipped in the ZIP.

## Installation

1. Close existing NOVA backend, desktop-agent and frontend windows.
2. Back up the existing `NOVA` folder before replacing source files.
3. Extract this package over the existing project root. Keep the existing `backend/.env`, Python virtual environments, and `frontend/node_modules`.
4. Run `NOVA\START_NOVA.bat`. The launcher preserves existing database/API settings and synchronizes the local desktop-agent token.
5. Optional browser page/tab automation: run `NOVA\desktop_agent\INSTALL_BROWSER_AUTOMATION.bat` once, then restart NOVA.

## Verification boundaries

This release was checked with source compilation, focused Python tests, and TypeScript type-checking in the build container. It has not been launched on the user's Windows PC, and live Gemini API access, microphone permissions, browser installation, app launch behavior, database connectivity, and production Vite bundling remain environment-specific checks. A passing source test suite is not a zero-error guarantee.
