"""Dynamic installed-application discovery for NOVA on Windows.

This module deliberately never converts user text into a shell command. It reads
Windows' Start Apps catalogue and Start Menu shortcuts, chooses a real installed
entry, then launches that entry through the Windows shell.
"""
from __future__ import annotations

import difflib
import json
import os
import re
import subprocess
import shutil
import unicodedata
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Iterable


@dataclass(frozen=True)
class InstalledApp:
    name: str
    launch: str
    kind: str  # appid | shortcut | command


def normalize_name(value: str) -> str:
    value = unicodedata.normalize("NFKD", str(value or ""))
    value = "".join(c for c in value if not unicodedata.combining(c))
    value = value.casefold()
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return " ".join(value.split())


def _powershell_start_apps() -> list[InstalledApp]:
    script = (
        "$ErrorActionPreference='Stop'; "
        "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; "
        "Get-StartApps | Select-Object Name,AppID | ConvertTo-Json -Compress"
    )
    try:
        result = subprocess.run(
            ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script],
            capture_output=True, text=True, encoding="utf-8", errors="replace",
            timeout=15, check=False,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        if result.returncode != 0 or not result.stdout.strip():
            return []
        parsed = json.loads(result.stdout.lstrip("\ufeff"))
        if isinstance(parsed, dict):
            parsed = [parsed]
        apps: list[InstalledApp] = []
        for row in parsed if isinstance(parsed, list) else []:
            name = str(row.get("Name") or "").strip()
            app_id = str(row.get("AppID") or "").strip()
            if name and app_id:
                apps.append(InstalledApp(name=name, launch=app_id, kind="appid"))
        return apps
    except (OSError, subprocess.SubprocessError, ValueError, TypeError, json.JSONDecodeError):
        return []


def _shortcut_apps() -> list[InstalledApp]:
    roots = [
        Path(os.environ.get("APPDATA", "")) / "Microsoft/Windows/Start Menu/Programs",
        Path(os.environ.get("PROGRAMDATA", r"C:\ProgramData")) / "Microsoft/Windows/Start Menu/Programs",
        Path.home() / "Desktop",
        Path(os.environ.get("PUBLIC", r"C:\Users\Public")) / "Desktop",
    ]
    apps: list[InstalledApp] = []
    for root in roots:
        if not root.is_dir():
            continue
        try:
            for path in root.rglob("*.lnk"):
                # Do not follow arbitrary directory trees indefinitely.
                try:
                    if path.is_file() and path.stat().st_size < 2_000_000:
                        apps.append(InstalledApp(name=path.stem, launch=str(path), kind="shortcut"))
                except OSError:
                    continue
        except OSError:
            continue
    return apps


def _builtin_windows_apps() -> list[InstalledApp]:
    """Expose common Windows inbox applications even when Start Apps omits them."""
    builtins = [
        ("File Explorer", "explorer.exe"),
        ("Notepad", "notepad.exe"),
        ("Calculator", "calc.exe"),
        ("Paint", "mspaint.exe"),
        ("Task Manager", "taskmgr.exe"),
        ("Control Panel", "control.exe"),
        ("Command Prompt", "cmd.exe"),
        ("PowerShell", "powershell.exe"),
        ("Windows Terminal", "wt.exe"),
        ("Snipping Tool", "snippingtool.exe"),
    ]
    found: list[InstalledApp] = []
    for name, executable in builtins:
        path = shutil.which(executable)
        if path:
            found.append(InstalledApp(name=name, launch=path, kind="command"))
    # Settings is an OS protocol, not an executable path.
    found.append(InstalledApp(name="Settings", launch="ms-settings:", kind="protocol"))
    return found


def discover_installed_apps(force: bool = False) -> list[InstalledApp]:
    if os.name != "nt":
        return []
    # Keep the live catalogue current enough to notice app installs without
    # running PowerShell for every chat turn. The agent process is short lived
    # in some installations, so the cache is intentionally module-local.
    global _CACHE
    import time
    now = time.monotonic()
    if not force and _CACHE[0] and now - _CACHE[0] < 300:
        return list(_CACHE[1])
    merged: dict[tuple[str, str], InstalledApp] = {}
    for item in _powershell_start_apps() + _shortcut_apps() + _builtin_windows_apps():
        key = (normalize_name(item.name), item.launch.casefold())
        if key[0] and key not in merged:
            merged[key] = item
    result = sorted(merged.values(), key=lambda item: normalize_name(item.name))
    _CACHE = (now, result)
    return list(result)


_CACHE: tuple[float, list[InstalledApp]] = (0.0, [])


# Common synonyms point at an installed app name; they are not launch commands.
_SYNONYMS = {
    "chrome": ("google chrome", "chrome"),
    "google chrome": ("google chrome", "chrome"),
    "edge": ("microsoft edge", "edge"),
    "firefox": ("mozilla firefox", "firefox"),
    "file explorer": ("file explorer", "windows explorer"),
    "explorer": ("file explorer", "windows explorer"),
    "calculator": ("calculator", "calc"),
    "calc": ("calculator", "calc"),
    "notepad": ("notepad",),
    "paint": ("paint",),
    "task manager": ("task manager",),
    "settings": ("settings", "windows settings"),
    "control panel": ("control panel",),
    "vs code": ("visual studio code", "visual studio code (user)"),
    "vscode": ("visual studio code",),
    "word": ("word", "microsoft word"),
    "excel": ("excel", "microsoft excel"),
    "powerpoint": ("powerpoint", "microsoft powerpoint"),
    "પેઇન્ટ": ("paint",),
    "કેલ્ક્યુલેટર": ("calculator",),
    "નોટપેડ": ("notepad",),
    "ફાઇલ એક્સપ્લોરર": ("file explorer",),
    "ટાસ્ક મેનેજર": ("task manager",),
}


def find_installed_app(query: str, apps: Iterable[InstalledApp] | None = None) -> tuple[InstalledApp | None, list[str]]:
    raw_query = str(query or "").strip()
    query_norm = normalize_name(raw_query)
    synonym_values = _SYNONYMS.get(raw_query.casefold(), ())
    # Unicode-script aliases (Gujarati/Hindi) normalize to an empty ASCII string.
    # Resolve their explicit, reviewed synonyms before rejecting an empty query.
    if not query_norm and not synonym_values:
        return None, []
    catalogue = list(apps if apps is not None else discover_installed_apps())
    candidates = ([query_norm] if query_norm else [])
    candidates.extend(normalize_name(x) for x in synonym_values)
    best: tuple[float, InstalledApp] | None = None
    for app in catalogue:
        name = normalize_name(app.name)
        if not name:
            continue
        score = 0.0
        for candidate in candidates:
            if candidate == name:
                score = max(score, 1.0)
            elif candidate in name or name in candidate:
                shorter = min(len(candidate), len(name))
                longer = max(len(candidate), len(name))
                if shorter >= 4:
                    score = max(score, 0.78 + 0.20 * shorter / longer)
            else:
                score = max(score, difflib.SequenceMatcher(None, candidate, name).ratio())
        if best is None or score > best[0]:
            best = (score, app)
    if best and best[0] >= 0.72:
        return best[1], [best[1].name]
    # Suggestions are bounded and are not passed to the launcher as commands.
    scored = sorted(
        ((max(difflib.SequenceMatcher(None, candidate, normalize_name(app.name)).ratio() for candidate in candidates), app.name)
         for app in catalogue), reverse=True
    )
    return None, [name for score, name in scored[:5] if score >= 0.35]


def launch_installed_app(app: InstalledApp) -> None:
    if os.name != "nt":
        raise OSError("Windows application launching is only supported on Windows.")
    if app.kind == "appid":
        subprocess.Popen(
            ["explorer.exe", f"shell:AppsFolder\\{app.launch}"],
            close_fds=True,
            creationflags=getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0),
        )
    elif app.kind == "shortcut":
        os.startfile(app.launch)  # type: ignore[attr-defined]
    elif app.kind == "command":
        # Only paths returned by shutil.which are accepted as command entries.
        subprocess.Popen([app.launch], close_fds=True)
    elif app.kind == "protocol":
        os.startfile(app.launch)  # type: ignore[attr-defined]
    else:
        raise OSError("Unsupported installed-app launch entry.")
