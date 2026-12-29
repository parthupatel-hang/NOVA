# NOVA Windows Desktop Agent

This is a local sidecar process connected to the authenticated NOVA FastAPI backend. It is not a standalone unrestricted PC-control daemon.

## Current connected capabilities

- Discover Windows Start Menu applications with `Get-StartApps`, Start Menu/Desktop shortcuts, and common Windows inbox tools.
- Match an app request to an entry from the installed-app catalogue and request launch through the Windows shell. Launch response means Windows accepted the start request; it is not proof that the app finished loading.
- Capture the primary display as a JPEG screenshot and inspect the active window title/bounds.
- Open/search websites using a NOVA-owned browser profile. Without Playwright, it falls back to the default browser and page-reading/tab automation is unavailable.
- With optional Playwright installed, read the current NOVA browser tab, list tabs, and follow a normal visible hyperlink.
- List files only within the authenticated NOVA account's isolated workspace under `Documents\NOVA_Workspaces\<account-scope>`.
- Type text into a named, visible window (`/type`) and gracefully close a window (`/close-app`). **Both are exposed to Gemini as tools** (text chat and Live voice). The backend sets `confirmed: true` itself, so the only check that you asked for the action is the model instruction. There is no separate approval prompt. Typing never presses Enter or clicks Send.
- Provide a `/click` endpoint that requires `confirmed: true`. It is not exposed to Gemini.

## Install and run

1. Run the root `START_NOVA.bat`. It creates the local agent environment, keeps a shared random bearer token in the two local `.env` files, and starts the sidecar/backend/frontend.
2. Keep all three service windows open. The agent binds to `127.0.0.1:8765` only.
3. Optional: run `INSTALL_BROWSER_AUTOMATION.bat` once, then restart NOVA to enable tab/page reading and link following.

## Browser privacy

NOVA does not attach to or read the signed-in user's personal Chrome profile. It creates a NOVA-owned persistent browser profile per NOVA account under `%LOCALAPPDATA%\NOVA\BrowserProfiles`. The account owner can sign in to websites manually in that NOVA profile. Only one profile is active in this local sidecar at a time; changing account scope closes the prior profile context before opening the next.

## Security boundaries

- Backend authenticates NOVA account sessions; the local sidecar also requires a random bearer token.
- Account ID is forwarded only from the authenticated backend to scope browser profiles and workspace directories.
- No arbitrary shell/PowerShell execution, credential extraction, password/OTP bypass, browser JavaScript execution, purchasing, message sending, or destructive file API is exposed.
- Screen capture is user-initiated by an explicit screen question or Live tool call; there is no always-on screen upload.
- Click/type endpoints require explicit confirmation and are not currently connected to a general LLM action planner.

## Current limitations

This connected release is a first integrated capability layer, not complete feature parity with MARK LVIII. It does not yet contain an always-on NOVA wake-word engine, generalized screen-to-coordinate autonomous agent, full file CRUD/document-processing suite, coding agent, background multi-agent research workers, proactive scheduler/routines, face/gesture recognition, game updater, phone dashboard, or a full approval/undo UI for all desktop actions. Windows runtime behavior and Gemini Live account access must be tested on the user's PC.
