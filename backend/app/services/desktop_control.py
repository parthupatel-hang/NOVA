from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlparse

import httpx
from fastapi import HTTPException

from app.core.config import get_settings


TOOL_DECLARATIONS = [
    {
        "name": "list_installed_apps",
        "description": "List applications actually discovered in this Windows user's Start menu and desktop shortcuts. Use when the user asks what apps are installed or asks to find an application.",
        "parameters": {"type": "OBJECT", "properties": {}, "required": []},
    },
    {
        "name": "open_installed_app",
        "description": "Open an application by its installed display name. The local agent matches only against discovered installed apps; never pass shell commands or file paths as app names.",
        "parameters": {"type": "OBJECT", "properties": {"app_name": {"type": "STRING", "description": "Installed application display name, e.g. Calculator, Chrome, Visual Studio Code."}}, "required": ["app_name"]},
    },
    {
        "name": "close_application",
        "description": "Gracefully close one visible application window or a matching tab in NOVA's own browser. Use only when the user explicitly asks to close/quit/exit that application. Do not force-kill processes. If multiple windows match, ask the user to clarify.",
        "parameters": {"type": "OBJECT", "properties": {"app_name": {"type": "STRING", "description": "Application or website name, e.g. WhatsApp, YouTube, Chrome."}}, "required": ["app_name"]},
    },
    {
        "name": "type_text",
        "description": "Type the exact text supplied by the user into the currently focused input field of a named, visible application window. Use only when the user explicitly asks NOVA to type or enter text. The application must already be open. This tool never presses Enter, clicks Send, submits forms, or sends messages. Ask the user to clarify the target app or exact text if either is missing. Never use this tool for a request to send a message; sending requires a separate approval and is not supported.",
        "parameters": {"type": "OBJECT", "properties": {"target_app": {"type": "STRING", "description": "Visible application/window title to focus, e.g. WhatsApp or Notepad."}, "text": {"type": "STRING", "description": "Exact text the user explicitly requested to type."}}, "required": ["target_app", "text"]},
    },
    {
        "name": "open_website",
        "description": "Open a public HTTP or HTTPS website in NOVA's dedicated browser profile. Use only when the user asks to open a URL or website.",
        "parameters": {"type": "OBJECT", "properties": {"url": {"type": "STRING", "description": "A public http or https URL."}}, "required": ["url"]},
    },
    {
        "name": "search_web",
        "description": "Open a web search for the user's query in NOVA's dedicated browser. This opens a search page; it does not claim to have read the results.",
        "parameters": {"type": "OBJECT", "properties": {"query": {"type": "STRING", "description": "The search query."}}, "required": ["query"]},
    },
    {
        "name": "read_browser_page",
        "description": "Read the title, URL, and visible text of the current NOVA browser tab. Requires optional browser automation to be installed and a NOVA browser tab to be open.",
        "parameters": {"type": "OBJECT", "properties": {}, "required": []},
    },
    {
        "name": "click_browser_link",
        "description": "Click a normal visible hyperlink by its displayed text in the current NOVA browser tab. Does not click submit buttons or execute page scripts.",
        "parameters": {"type": "OBJECT", "properties": {"text": {"type": "STRING", "description": "Visible text of the link to follow."}}, "required": ["text"]},
    },
    {
        "name": "get_active_window",
        "description": "Get the title and bounds of the currently active desktop window.",
        "parameters": {"type": "OBJECT", "properties": {}, "required": []},
    },
    {
        "name": "list_nova_workspace_files",
        "description": "List files and folders inside this NOVA account's isolated NOVA workspace. Do not claim to list the whole Windows home directory.",
        "parameters": {"type": "OBJECT", "properties": {"subpath": {"type": "STRING", "description": "Optional relative path inside this account's NOVA workspace."}}, "required": []},
    },
]


def _settings_and_headers() -> tuple[str, dict[str, str], float]:
    settings = get_settings()
    token = (settings.desktop_agent_token or "").strip()
    if not token:
        raise HTTPException(status_code=503, detail="NOVA Desktop Agent token is not configured. Restart NOVA using the supplied START_NOVA.bat launcher.")
    return settings.desktop_agent_url.rstrip("/"), {"Authorization": f"Bearer {token}"}, settings.desktop_agent_timeout_seconds


async def agent_request(
    method: str,
    path: str,
    *,
    json_data: dict | None = None,
    params: dict | None = None,
    user_id: str | None = None,
) -> dict[str, Any]:
    base, headers, timeout = _settings_and_headers()
    if user_id:
        headers["X-NOVA-User-ID"] = user_id
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(timeout, connect=4.0)) as client:
            response = await client.request(method, base + path, headers=headers, json=json_data, params=params)
        if response.status_code == 401:
            raise HTTPException(status_code=503, detail="NOVA Desktop Agent token mismatch. Close all NOVA windows and restart START_NOVA.bat.")
        try:
            payload = response.json()
        except ValueError:
            payload = {"detail": f"Desktop Agent returned HTTP {response.status_code}."}
        if response.status_code >= 400:
            detail = payload.get("detail", f"Desktop Agent returned HTTP {response.status_code}.")
            raise HTTPException(status_code=response.status_code, detail=detail)
        return payload
    except HTTPException:
        raise
    except httpx.ConnectError as exc:
        raise HTTPException(status_code=503, detail="NOVA Desktop Agent is offline. Restart NOVA with START_NOVA.bat.") from exc
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=504, detail="NOVA Desktop Agent did not respond in time.") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail="Could not communicate with NOVA Desktop Agent.") from exc


async def open_installed_app(app_name: str, *, user_id: str | None = None) -> dict[str, Any]:
    if not app_name or len(app_name.strip()) > 160:
        raise HTTPException(status_code=422, detail="Provide a valid installed application name.")
    return await agent_request("POST", "/open-app", json_data={"app_name": app_name.strip()}, user_id=user_id)


async def open_website(url: str, *, user_id: str | None = None) -> dict[str, Any]:
    value = str(url or "").strip()
    if not re.match(r"^https?://", value, flags=re.IGNORECASE):
        value = "https://" + value
    parsed = urlparse(value)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc or parsed.username or parsed.password:
        raise HTTPException(status_code=422, detail="Only valid HTTP/HTTPS websites can be opened.")
    return await agent_request("POST", "/browser/open", json_data={"url": value}, user_id=user_id)


async def search_web(query: str, *, user_id: str | None = None) -> dict[str, Any]:
    clean = str(query or "").strip()
    if not clean:
        raise HTTPException(status_code=422, detail="Search query cannot be empty.")
    return await agent_request("POST", "/browser/search", json_data={"query": clean[:500]}, user_id=user_id)


async def execute_desktop_tool(
    name: str,
    args: dict[str, Any] | None = None,
    *,
    user_id: str | None = None,
) -> dict[str, Any]:
    args = args or {}
    if name == "list_installed_apps":
        return await agent_request("GET", "/apps", user_id=user_id)
    if name == "open_installed_app":
        return await open_installed_app(str(args.get("app_name", "")), user_id=user_id)
    if name == "close_application":
        app_name = str(args.get("app_name", "")).strip()
        if not app_name or len(app_name) > 160:
            raise HTTPException(status_code=422, detail="Provide a valid application name to close.")
        return await agent_request("POST", "/close-app", json_data={"app_name": app_name}, user_id=user_id)
    if name == "type_text":
        target_app = str(args.get("target_app", "")).strip()
        text = str(args.get("text", ""))
        if not target_app or len(target_app) > 160 or not text.strip() or len(text) > 4000:
            raise HTTPException(status_code=422, detail="Provide a target application and non-empty text (up to 4000 characters).")
        return await agent_request("POST", "/type", json_data={
            "target_app": target_app, "text": text, "confirmed": True,
        }, user_id=user_id)
    if name == "open_website":
        return await open_website(str(args.get("url", "")), user_id=user_id)
    if name == "search_web":
        return await search_web(str(args.get("query", "")), user_id=user_id)
    if name == "read_browser_page":
        return await agent_request("GET", "/browser/read", user_id=user_id)
    if name == "click_browser_link":
        return await agent_request("POST", "/browser/click-link", json_data={"text": str(args.get("text", ""))}, user_id=user_id)
    if name == "get_active_window":
        return await agent_request("GET", "/window", user_id=user_id)
    if name in {"list_nova_workspace_files", "list_home_files"}:
        subpath = str(args.get("subpath", "") or "").strip().replace("\\", "/")
        if subpath.startswith("/") or ".." in subpath.split("/"):
            raise HTTPException(status_code=403, detail="Only relative paths inside the user's home folder are allowed.")
        return await agent_request("GET", "/files", params={"subpath": subpath}, user_id=user_id)
    raise HTTPException(status_code=422, detail=f"Unknown NOVA desktop tool: {name}.")


_GUJARATI_APP_ALIASES = {
    "ક્રોમ": "Chrome", "ગૂગલ ક્રોમ": "Google Chrome", "એજ": "Microsoft Edge",
    "નોટપેડ": "Notepad", "કેલ્ક્યુલેટર": "Calculator", "ફાઇલ એક્સપ્લોરર": "File Explorer",
    "પેઇન્ટ": "Paint", "ટાસ્ક મેનેજર": "Task Manager", "સેટિંગ્સ": "Settings",
}


def detect_quick_open_app(message: str) -> str | None:
    """Detect a simple explicit app-open command; dynamic matching happens locally."""
    text = re.sub(r"\s+", " ", (message or "").strip())
    text = re.sub(r"\s+(?:please|plz|kindly)$", "", text, flags=re.IGNORECASE)
    if not text:
        return None
    for alias, target in sorted(_GUJARATI_APP_ALIASES.items(), key=lambda item: len(item[0]), reverse=True):
        if alias in text:
            text = text.replace(alias, target)
            break
    patterns = [
        r"^(?:nova[,: ]+)?(?:please\s+)?(?:open|launch|start|run|show)\s+(?:the\s+)?(.+?)\s*[.!?]*$",
        r"^(?:nova[,: ]+)?(.+?)\s+(?:kholo|khol|kholi|kholi\s+aap|khol\s+ne|open\s+karo|chalu\s+karo|ચાલુ\s*કરો|ખોલો|ખોલ)(?:\s+(?:please|plz|ne|aapo|aapjo))?\s*[.!?]*$",
    ]
    for pattern in patterns:
        match = re.match(pattern, text, flags=re.IGNORECASE)
        if match:
            app_name = match.group(1).strip(" \t\r\n.!?,:;")
            if app_name and len(app_name) <= 160:
                return app_name
    return None


def detect_quick_open_url(message: str) -> str | None:
    text = (message or "").strip()
    if not re.search(r"\b(open|visit|go to|browse)\b|ખોલો|ઓપન|જાઓ", text, re.IGNORECASE):
        return None
    match = re.search(r"(?:https?://)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:/[^\s]*)?", text, re.IGNORECASE)
    if not match:
        return None
    value = match.group(0).rstrip(".,!?;:")
    if value.casefold() in {"chrome.com", "edge.com"}:
        return None
    return value if value.startswith(("http://", "https://")) else "https://" + value


def detect_quick_search(message: str) -> str | None:
    text = (message or "").strip()
    patterns = [
        r"^(?:nova[,: ]+)?search\s+(?:for\s+)?(.+?)[.!?]*$",
        r"^(?:google|browser)\s+(?:ma\s+)?(.+?)\s+(?:search karo|search kar|શોધો|શોધી આપ)\s*[.!?]*$",
        r"^(?:search karo|શોધો)\s+(.+?)\s*[.!?]*$",
    ]
    for pattern in patterns:
        match = re.match(pattern, text, flags=re.IGNORECASE)
        if match:
            query = match.group(1).strip(" \t\r\n.!?,:;")
            if query:
                return query[:500]
    return None


def is_screen_question(message: str) -> bool:
    text = (message or "").casefold()
    markers = (
        "what is on my screen", "what's on my screen", "read my screen", "look at my screen",
        "screen par shu", "mari screen", "screen ma shu", "screen par su", "aa screen",
        "my screen", "current screen", "screenshot explain", "screen samjhav", "screen samjavo",
    )
    return any(marker in text for marker in markers)


async def capture_screen_context(*, user_id: str | None = None) -> dict[str, Any]:
    return await agent_request("GET", "/screen", user_id=user_id)
