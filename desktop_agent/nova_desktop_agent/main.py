from __future__ import annotations

import asyncio
import base64
import hashlib
import json
import os
import secrets
import subprocess
import webbrowser
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .app_catalog import discover_installed_apps, find_installed_app, launch_installed_app
from .browser import browser_controller


def _load_local_env() -> None:
    """Load desktop_agent/.env without requiring an extra runtime dependency."""
    env_path = Path(__file__).resolve().parents[1] / ".env"
    if not env_path.is_file():
        return
    try:
        for raw in env_path.read_text(encoding="utf-8-sig").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key, value = key.strip(), value.strip().strip('"').strip("'")
            if key and (not os.environ.get(key, "").strip()) and value:
                os.environ[key] = value
    except OSError:
        return


_load_local_env()
APP_TOKEN = (os.environ.get("NOVA_DESKTOP_TOKEN") or os.environ.get("NOVA_DESKTOP_AGENT_TOKEN") or "").strip()
ALLOWED_ORIGINS = [x.strip() for x in os.environ.get(
    "NOVA_DESKTOP_CORS", "http://127.0.0.1:5173,http://localhost:5173"
).split(",") if x.strip()]

app = FastAPI(title="NOVA Local Desktop Agent", version="0.8.0")
_BROWSER_EXECUTOR = ThreadPoolExecutor(max_workers=1, thread_name_prefix="NOVA-Browser")


async def run_browser_method(method, *args):
    loop = asyncio.get_running_loop()
    return await loop.run_in_executor(_BROWSER_EXECUTOR, lambda: method(*args))
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


def authorize(authorization: str | None = Header(default=None)) -> None:
    token = APP_TOKEN.strip()
    if not token:
        raise HTTPException(status_code=503, detail="Desktop Agent token is not configured. Restart NOVA with START_NOVA.bat.")
    supplied = authorization.removeprefix("Bearer ").strip() if authorization else ""
    if not secrets.compare_digest(supplied, token):
        raise HTTPException(status_code=401, detail="Desktop Agent authorization failed.")


def require_windows() -> None:
    if os.name != "nt":
        raise HTTPException(status_code=501, detail="Desktop control is available only on Windows.")


def require_nova_user_id(user_id: str) -> str:
    value = (user_id or "").strip()
    if not value or len(value) > 128:
        raise HTTPException(status_code=422, detail="An authenticated NOVA user scope is required for this feature.")
    return value


def user_workspace(user_id: str) -> Path:
    scope = hashlib.sha256(require_nova_user_id(user_id).encode("utf-8")).hexdigest()[:20]
    root = Path.home() / "Documents" / "NOVA_Workspaces" / scope
    root.mkdir(parents=True, exist_ok=True)
    return root.resolve()


class OpenUrlRequest(BaseModel):
    url: str = Field(min_length=8, max_length=2048)


class OpenAppRequest(BaseModel):
    app_name: str | None = Field(default=None, min_length=1, max_length=160)
    # Compatibility with the original NOVA Desktop Agent contract.
    app: str | None = Field(default=None, min_length=1, max_length=160)

    def requested_name(self) -> str:
        return (self.app_name or self.app or "").strip()


class SearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=500)


class CloseAppRequest(BaseModel):
    app_name: str = Field(min_length=1, max_length=160)


class TypeTextRequest(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    target_app: str = Field(min_length=1, max_length=160)
    confirmed: bool = False


class ClickRequest(BaseModel):
    x: int = Field(ge=0, le=20000)
    y: int = Field(ge=0, le=20000)
    confirmed: bool = False


class BrowserLinkRequest(BaseModel):
    text: str = Field(min_length=1, max_length=200)


@app.get("/health")
def health(_: None = Depends(authorize)):
    return {"service": "NOVA Desktop Agent", "version": app.version, "status": "online", "platform": os.name == "nt"}


@app.get("/apps")
def installed_apps(x_nova_user_id: str = Header(default="", alias="X-NOVA-User-ID"), _: None = Depends(authorize)):
    require_windows()
    require_nova_user_id(x_nova_user_id)
    entries = discover_installed_apps()
    return {"count": len(entries), "apps": [{"name": item.name, "kind": item.kind} for item in entries[:1000]]}


@app.post("/open-app")
def open_app(data: OpenAppRequest, x_nova_user_id: str = Header(default="", alias="X-NOVA-User-ID"), _: None = Depends(authorize)):
    require_windows()
    require_nova_user_id(x_nova_user_id)
    query = data.requested_name()
    if not query:
        raise HTTPException(status_code=422, detail="Provide the installed application's name.")
    app_entry, suggestions = find_installed_app(query)
    if app_entry is None:
        raise HTTPException(
            status_code=404,
            detail={"message": f"No installed application matched '{query}'.", "suggestions": suggestions},
        )
    try:
        launch_installed_app(app_entry)
        return {"status": "started", "app": app_entry.name, "match": "installed-catalogue"}
    except OSError as exc:
        raise HTTPException(status_code=500, detail=f"Windows could not start {app_entry.name}: {type(exc).__name__}") from exc


@app.post("/close-app")
def close_app(
    data: CloseAppRequest,
    x_nova_user_id: str = Header(default="", alias="X-NOVA-User-ID"),
    _: None = Depends(authorize),
):
    """Close one matching window/tab gracefully; never force-kill a process."""
    require_windows()
    user_id = require_nova_user_id(x_nova_user_id)
    target = data.app_name.strip()
    try:
        browser_result = browser_controller.close_matching_page(target, user_id)
        if browser_result is not None:
            if browser_result.get("status") == "ambiguous":
                raise HTTPException(status_code=409, detail=browser_result)
            return browser_result
        import pygetwindow
        windows = [window for window in pygetwindow.getAllWindows()
                   if window.title and target.casefold() in window.title.casefold() and window.visible]
        if not windows:
            raise HTTPException(status_code=404, detail=f"No visible window matched '{target}'.")
        if len(windows) > 1:
            raise HTTPException(status_code=409, detail={
                "message": f"More than one window matched '{target}'. Specify a more precise application or window name.",
                "matches": [window.title for window in windows[:10]],
            })
        title = windows[0].title
        windows[0].close()
        return {"status": "close-requested", "app": target, "window_title": title,
                "note": "Windows was asked to close the window gracefully; unsaved work may prompt for confirmation."}
    except HTTPException:
        raise
    except ImportError as exc:
        raise HTTPException(status_code=503, detail="Window control dependency missing. Run desktop_agent/install.bat.") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Could not close the requested window: {type(exc).__name__}") from exc


@app.post("/open-url")
def open_url(data: OpenUrlRequest, _: None = Depends(authorize)):
    require_windows()
    parsed = urlparse(data.url)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc or parsed.username or parsed.password:
        raise HTTPException(status_code=422, detail="Only valid http:// or https:// URLs are allowed.")
    try:
        opened = webbrowser.open(data.url, new=2, autoraise=True)
        if not opened:
            raise RuntimeError("No browser accepted the URL")
        return {"status": "opened", "url": data.url}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Could not open URL: {type(exc).__name__}") from exc


@app.post("/search-web")
def search_web(data: SearchRequest, _: None = Depends(authorize)):
    require_windows()
    from urllib.parse import quote_plus
    url = "https://www.google.com/search?q=" + quote_plus(data.query.strip())
    try:
        if not webbrowser.open(url, new=2, autoraise=True):
            raise RuntimeError("No browser accepted the search URL")
        return {"status": "opened_search", "query": data.query.strip(), "url": url}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Could not open search: {type(exc).__name__}") from exc


@app.get("/screen")
def screen(x_nova_user_id: str = Header(default="", alias="X-NOVA-User-ID"), _: None = Depends(authorize)):
    require_windows()
    require_nova_user_id(x_nova_user_id)
    try:
        import mss
        from PIL import Image
        from io import BytesIO
        with mss.mss() as capture:
            monitor = capture.monitors[1]
            shot = capture.grab(monitor)
            image = Image.frombytes("RGB", shot.size, shot.rgb)
            image.thumbnail((1600, 1200))
            buffer = BytesIO()
            image.save(buffer, format="JPEG", quality=82, optimize=True)
            data = buffer.getvalue()
        return {"mime_type": "image/jpeg", "image_base64": base64.b64encode(data).decode("ascii"),
                "width": image.width, "height": image.height}
    except ImportError as exc:
        raise HTTPException(status_code=503, detail="Screen capture dependency missing. Run desktop_agent/install.bat.") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Screen capture failed: {type(exc).__name__}") from exc


@app.get("/window")
def active_window(x_nova_user_id: str = Header(default="", alias="X-NOVA-User-ID"), _: None = Depends(authorize)):
    require_windows()
    require_nova_user_id(x_nova_user_id)
    try:
        import pygetwindow
        window = pygetwindow.getActiveWindow()
        if window is None:
            return {"title": None, "bounds": None}
        return {"title": window.title, "bounds": {"left": window.left, "top": window.top,
                "width": window.width, "height": window.height}}
    except ImportError as exc:
        raise HTTPException(status_code=503, detail="Window inspection dependency missing. Run desktop_agent/install.bat.") from exc


@app.get("/files")
def list_files(
    subpath: str = "",
    x_nova_user_id: str = Header(default="", alias="X-NOVA-User-ID"),
    _: None = Depends(authorize),
):
    require_windows()
    scoped_user_id = require_nova_user_id(x_nova_user_id)
    home = user_workspace(scoped_user_id)
    requested = Path(subpath or ".")
    if requested.is_absolute() or ".." in requested.parts:
        raise HTTPException(status_code=403, detail="Only relative paths inside this NOVA account's workspace are allowed.")
    target = (home / requested).resolve()
    if target != home and home not in target.parents:
        raise HTTPException(status_code=403, detail="File browsing is restricted to this NOVA account's workspace.")
    if not target.exists() or not target.is_dir():
        raise HTTPException(status_code=404, detail="Workspace folder not found.")
    try:
        entries = []
        for item in sorted(target.iterdir(), key=lambda p: (not p.is_dir(), p.name.casefold()))[:200]:
            try:
                entries.append({"name": item.name, "is_directory": item.is_dir(), "size": item.stat().st_size if item.is_file() else None})
            except OSError:
                continue
        return {"path": str(target), "items": entries}
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail="Windows denied access to this folder.") from exc


@app.post("/browser/open")
async def browser_open(data: OpenUrlRequest, x_nova_user_id: str = Header(default="", alias="X-NOVA-User-ID"), _: None = Depends(authorize)):
    require_windows()
    user_id = require_nova_user_id(x_nova_user_id)
    try:
        return await run_browser_method(browser_controller.open, data.url, user_id)
    except ImportError:
        try:
            if webbrowser.open(data.url, new=2, autoraise=True):
                return {"status": "opened", "url": data.url, "automation": False,
                        "note": "Opened in the default browser; install NOVA Browser Automation for page reading and tab control."}
        except Exception as fallback_exc:
            raise HTTPException(status_code=503, detail=f"Could not open website: {type(fallback_exc).__name__}") from fallback_exc
        raise HTTPException(status_code=503, detail="No browser accepted the URL.")
    except Exception as exc:
        # A missing browser binary should not prevent a simple URL launch.
        try:
            if webbrowser.open(data.url, new=2, autoraise=True):
                return {"status": "opened", "url": data.url, "automation": False,
                        "note": "Opened in the default browser; NOVA browser automation is unavailable."}
        except Exception:
            pass
        raise HTTPException(status_code=503, detail=f"Could not open website: {type(exc).__name__}") from exc


@app.post("/browser/search")
async def browser_search(data: SearchRequest, x_nova_user_id: str = Header(default="", alias="X-NOVA-User-ID"), _: None = Depends(authorize)):
    require_windows()
    user_id = require_nova_user_id(x_nova_user_id)
    try:
        return await run_browser_method(browser_controller.search, data.query, user_id)
    except ImportError:
        from urllib.parse import quote_plus
        url = "https://www.google.com/search?q=" + quote_plus(data.query.strip())
        try:
            if not webbrowser.open(url, new=2, autoraise=True):
                raise RuntimeError("No browser accepted the search URL")
            return {"status": "opened_search", "query": data.query.strip(), "url": url, "automation": False}
        except Exception as exc:
            raise HTTPException(status_code=503, detail=f"Could not open search: {type(exc).__name__}") from exc
    except Exception as exc:
        from urllib.parse import quote_plus
        url = "https://www.google.com/search?q=" + quote_plus(data.query.strip())
        try:
            if webbrowser.open(url, new=2, autoraise=True):
                return {"status": "opened_search", "query": data.query.strip(), "url": url, "automation": False}
        except Exception:
            pass
        raise HTTPException(status_code=503, detail=f"Could not open search: {type(exc).__name__}") from exc


@app.get("/browser/read")
async def browser_read(x_nova_user_id: str = Header(default="", alias="X-NOVA-User-ID"), _: None = Depends(authorize)):
    require_windows()
    user_id = require_nova_user_id(x_nova_user_id)
    try:
        return await run_browser_method(browser_controller.read_page, user_id)
    except Exception as exc:
        raise HTTPException(status_code=503, detail=str(exc)[:400]) from exc


@app.post("/browser/click-link")
async def browser_click_link(data: BrowserLinkRequest, x_nova_user_id: str = Header(default="", alias="X-NOVA-User-ID"), _: None = Depends(authorize)):
    require_windows()
    user_id = require_nova_user_id(x_nova_user_id)
    try:
        return await run_browser_method(browser_controller.click_link, data.text, user_id)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc)[:400]) from exc


@app.get("/browser/tabs")
async def browser_tabs(x_nova_user_id: str = Header(default="", alias="X-NOVA-User-ID"), _: None = Depends(authorize)):
    require_windows()
    user_id = require_nova_user_id(x_nova_user_id)
    try:
        return {"tabs": await run_browser_method(browser_controller.tabs, user_id)}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=str(exc)[:400]) from exc


@app.post("/browser/close")
async def browser_close(x_nova_user_id: str = Header(default="", alias="X-NOVA-User-ID"), _: None = Depends(authorize)):
    require_windows()
    user_id = require_nova_user_id(x_nova_user_id)
    if browser_controller._owner_id != user_id:
        return {"status": "already_closed"}
    await run_browser_method(browser_controller.close)
    return {"status": "closed"}


@app.post("/type")
def type_text(
    data: TypeTextRequest,
    x_nova_user_id: str = Header(default="", alias="X-NOVA-User-ID"),
    _: None = Depends(authorize),
):
    require_windows()
    require_nova_user_id(x_nova_user_id)
    if not data.confirmed:
        raise HTTPException(status_code=428, detail="Explicit user instruction is required before typing into an application.")
    try:
        import pyautogui
        import pygetwindow
        target = data.target_app.strip().casefold()
        windows = [window for window in pygetwindow.getAllWindows()
                   if window.title and target in window.title.casefold() and window.visible]
        if not windows:
            raise HTTPException(status_code=404, detail=f"No visible window matched '{data.target_app}'. Open the application first.")
        if len(windows) > 1:
            raise HTTPException(status_code=409, detail={
                "message": f"More than one window matched '{data.target_app}'. Specify a more precise window name.",
                "matches": [window.title for window in windows[:10]],
            })
        window = windows[0]
        try:
            if window.isMinimized:
                window.restore()
            window.activate()
        except Exception as exc:
            raise HTTPException(status_code=409, detail=f"Windows could not focus the {data.target_app} window.") from exc
        # Clipboard paste supports Gujarati/Hindi/Unicode, unlike pyautogui.write.
        # Preserve the previous text clipboard when possible. Never submit/send.
        try:
            import pyperclip
            try:
                previous_clipboard = pyperclip.paste()
            except Exception:
                previous_clipboard = None
            pyperclip.copy(data.text)
            pyautogui.hotkey("ctrl", "v")
            if previous_clipboard is not None:
                import time
                time.sleep(0.15)
                pyperclip.copy(previous_clipboard)
        except ImportError:
            if not data.text.isascii():
                raise HTTPException(status_code=503, detail="Unicode typing requires pyperclip. Run desktop_agent/install.bat.")
            pyautogui.write(data.text, interval=0.005)
        return {"status": "typed", "characters": len(data.text), "target_app": data.target_app,
                "window_title": window.title, "submitted": False}
    except HTTPException:
        raise
    except ImportError as exc:
        raise HTTPException(status_code=503, detail="Input automation dependency missing. Run desktop_agent/install.bat.") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Text input failed: {type(exc).__name__}") from exc


@app.post("/click")
def click(data: ClickRequest, _: None = Depends(authorize)):
    require_windows()
    if not data.confirmed:
        raise HTTPException(status_code=428, detail="Explicit confirmation is required before clicking the screen.")
    try:
        import pyautogui
        width, height = pyautogui.size()
        if data.x >= width or data.y >= height:
            raise HTTPException(status_code=422, detail="Click coordinates are outside the current display.")
        pyautogui.click(data.x, data.y)
        return {"status": "clicked", "x": data.x, "y": data.y}
    except ImportError as exc:
        raise HTTPException(status_code=503, detail="Input automation dependency missing. Run install.bat.") from exc


@app.post("/stop")
def stop(_: None = Depends(authorize)):
    require_windows()
    try:
        import pyautogui
        pyautogui.press("esc")
        pyautogui.mouseUp()
        pyautogui.keyUp("ctrl")
        pyautogui.keyUp("alt")
        pyautogui.keyUp("shift")
        return {"status": "stop-signal-sent"}
    except ImportError as exc:
        raise HTTPException(status_code=503, detail="Input automation dependency missing.") from exc
