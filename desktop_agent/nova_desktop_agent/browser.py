"""Optional, isolated browser automation for NOVA.

The browser runs with a NOVA-owned profile rather than attaching to a user's
personal Chrome profile. Users can sign into sites manually in this profile.
"""
from __future__ import annotations

import hashlib
import re
from pathlib import Path
from urllib.parse import quote_plus, urlparse


class BrowserController:
    def __init__(self):
        self._playwright = None
        self._context = None
        self._page = None
        self._owner_id = None

    @staticmethod
    def _profile_directory(user_id: str) -> Path:
        if not user_id or len(user_id) > 128:
            raise ValueError("A valid authenticated NOVA user scope is required for browser automation.")
        scope = hashlib.sha256(user_id.encode("utf-8")).hexdigest()[:20]
        local_app_data = Path(__import__("os").environ.get("LOCALAPPDATA", str(Path.home() / "AppData" / "Local")))
        return local_app_data / "NOVA" / "BrowserProfiles" / scope

    def _ensure(self, user_id: str):
        if self._owner_id != user_id and self._context is not None:
            self.close()
        if self._page is not None and not self._page.is_closed() and self._owner_id == user_id:
            return
        try:
            from playwright.sync_api import sync_playwright
        except ImportError as exc:
            raise RuntimeError("Browser automation is optional. Run INSTALL_BROWSER_AUTOMATION.bat first.") from exc
        self._playwright = sync_playwright().start()
        profile = self._profile_directory(user_id)
        profile.mkdir(parents=True, exist_ok=True)
        launch_args = {"user_data_dir": str(profile), "headless": False, "no_viewport": True}
        try:
            self._context = self._playwright.chromium.launch_persistent_context(channel="chrome", **launch_args)
        except Exception:
            self._context = self._playwright.chromium.launch_persistent_context(**launch_args)
        pages = self._context.pages
        self._page = pages[0] if pages else self._context.new_page()
        self._owner_id = user_id

    @staticmethod
    def _safe_url(url: str) -> str:
        value = str(url or "").strip()
        if not re.match(r"^https?://", value, flags=re.IGNORECASE):
            value = "https://" + value
        parsed = urlparse(value)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc or parsed.username or parsed.password:
            raise ValueError("Only valid HTTP and HTTPS websites are allowed.")
        return value

    def open(self, url: str, user_id: str) -> dict:
        self._ensure(user_id)
        destination = self._safe_url(url)
        self._page.goto(destination, wait_until="domcontentloaded", timeout=30000)
        return {"status": "opened", "url": self._page.url, "title": self._page.title()}

    def search(self, query: str, user_id: str) -> dict:
        term = str(query or "").strip()
        if not term:
            raise ValueError("Search query cannot be empty.")
        return self.open("https://www.google.com/search?q=" + quote_plus(term), user_id)

    def read_page(self, user_id: str) -> dict:
        self._ensure(user_id)
        title = self._page.title()
        url = self._page.url
        text = self._page.locator("body").inner_text(timeout=10000)
        return {"url": url, "title": title, "text": text[:12000]}

    def click_link(self, visible_text: str, user_id: str) -> dict:
        self._ensure(user_id)
        label = str(visible_text or "").strip()
        if not label:
            raise ValueError("Link text cannot be empty.")
        link = self._page.get_by_role("link", name=label, exact=False).first
        if link.count() < 1:
            raise ValueError(f"No visible link matched '{label}'.")
        href = link.get_attribute("href") or ""
        if not href.startswith(("http://", "https://", "/")):
            raise ValueError("Only normal HTTP/HTTPS page links can be followed.")
        link.click(timeout=10000)
        self._page.wait_for_load_state("domcontentloaded", timeout=15000)
        return {"status": "clicked_link", "url": self._page.url, "title": self._page.title()}

    def tabs(self, user_id: str) -> list[dict]:
        self._ensure(user_id)
        return [{"index": i, "url": page.url, "title": page.title()} for i, page in enumerate(self._context.pages)]

    def close_matching_page(self, target: str, user_id: str) -> dict | None:
        """Close only a matching NOVA-owned browser tab, never the whole profile."""
        if self._owner_id != user_id or self._context is None:
            return None
        query = str(target or "").strip().casefold()
        if not query:
            raise ValueError("An application or website name is required.")
        matches = []
        for page in list(self._context.pages):
            try:
                title = page.title()
                url = page.url
            except Exception:
                continue
            host = urlparse(url).hostname or ""
            if query in title.casefold() or query in host.casefold() or query in url.casefold():
                matches.append((page, title, url))
        if not matches:
            return None
        if len(matches) > 1:
            return {"status": "ambiguous", "target": target,
                    "matches": [{"title": title, "url": url} for _, title, url in matches]}
        page, title, url = matches[0]
        page.close()
        remaining = [item for item in self._context.pages if not item.is_closed()]
        self._page = remaining[-1] if remaining else None
        return {"status": "closed", "target": target, "title": title, "url": url, "kind": "browser-tab"}

    def close(self):
        try:
            if self._context:
                self._context.close()
        finally:
            self._context = None
            self._page = None
            self._owner_id = None
            if self._playwright:
                self._playwright.stop()
                self._playwright = None


browser_controller = BrowserController()
