# MARK LVIII → NOVA integration map

This file records which MARK LVIII concepts were adapted, which NOVA files own them, and what remains outside this release. The MARK LVIII archive has a CC BY-NC 4.0 license; this project does not repackage its UI or vendor its source tree. Review the MARK license and third-party notices before any commercial reuse of adapted source-level material.

| MARK LVIII source area | NOVA implementation | Status |
|---|---|---|
| `main.py` Gemini Live loop | `backend/app/api/live_voice.py`, `frontend/src/lib/nova-live-voice.ts` | Adapted to NOVA auth, conversations, browser audio, Charon voice, tool calls and transcript persistence. |
| `core/gemini.py` model tiers/retry | `backend/app/services/gemini.py`, `backend/app/core/config.py` | Retry/backoff and REST model fallback; no dynamic task-tier router yet. |
| `core/installed_apps.py` | `desktop_agent/nova_desktop_agent/app_catalog.py` | Dynamic Windows installed-app discovery and fuzzy matching. |
| `actions/open_app.py` | `backend/app/services/desktop_control.py`, `desktop_agent/nova_desktop_agent/main.py` | Authenticated app-open request; reports start accepted, not full process readiness. |
| `actions/browser_control.py` | `desktop_agent/nova_desktop_agent/browser.py` | Separate NOVA-owned per-account browser profile; optional Playwright page/tab/link operations. |
| `core/screenview.py`, `actions/screen_processor.py` | `/screen` and `/window` endpoints; `capture_screen_context`; Live `look_at_screen` tool | Primary-screen image and active-window context on explicit request. No generalized vision planner. |
| `core/confirm.py` | Desktop `/click` and `/type` endpoints | Confirmation boolean enforced at endpoint. `type_text` is now a model tool (the backend sets the boolean); click is not. No unified approval UI yet. |
| `core/outcome.py` | Structured desktop status responses | Basic status reporting; not full end-to-end task verification. |
| `core/undo.py` | Existing NOVA backend audit and confirmation patterns | Full cross-tool undo/rollback not yet implemented. |
| `actions/file_controller.py` | Per-account workspace listing endpoint | Listing only; full file manager/CRUD is not implemented. |
| `actions/file_processor.py` | Not included in this release | Pending document/media processing integration. |
| `actions/dev_agent.py` | Not included in this release | Pending sandboxed coding agent and build/test recovery. |
| `actions/background_tasks.py`, `core/tasks/` | Existing NOVA task API remains | Checkpointed multi-agent worker system not included. |
| `actions/routines.py`, reminders/proactive tools | Existing NOVA task/calendar UI remains | Scheduler and proactive monitor not included. |
| Face/hand ONNX models and plugins | Not included | Pending independent privacy/security and license review. |
| PyQt6 GUI | Existing React/TypeScript NOVA HUD | Deliberately not replaced. |

## Design boundaries retained from NOVA

- FastAPI and PostgreSQL remain the application core.
- Existing NOVA React UI remains the only desktop interface.
- Backend authentication is authoritative. The Desktop Agent accepts a shared loopback-only bearer token and account scope only from the backend.
- Each user's chat, memories, tasks, workspace listing and browser profiles are scoped by authenticated NOVA user ID.
- The browser does not silently attach to the user's personal Chrome profile. It uses an isolated NOVA-managed profile.
- No arbitrary shell, PowerShell, browser JavaScript, credential extraction, or password/OTP bypass is exposed to Gemini tools.
