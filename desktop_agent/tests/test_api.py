import pytest
from fastapi.testclient import TestClient

from nova_desktop_agent import main


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(main, "APP_TOKEN", "test-token")
    return TestClient(main.app)


def test_health_requires_token(client):
    assert client.get("/health").status_code == 401
    response = client.get("/health", headers={"Authorization": "Bearer test-token"})
    assert response.status_code == 200
    assert response.json()["status"] == "online"


def test_rejects_non_http_url(client, monkeypatch):
    monkeypatch.setattr(main, "require_windows", lambda: None)
    response = client.post("/open-url", headers={"Authorization": "Bearer test-token"}, json={"url": "file:///C:/Windows"})
    assert response.status_code == 422


def test_typing_requires_confirmation(client, monkeypatch):
    monkeypatch.setattr(main, "require_windows", lambda: None)
    response = client.post("/type", headers={"Authorization": "Bearer test-token", "X-NOVA-User-ID": "test-user"}, json={"text": "hello", "target_app": "Notepad", "confirmed": False})
    assert response.status_code == 428


def test_click_requires_confirmation(client, monkeypatch):
    monkeypatch.setattr(main, "require_windows", lambda: None)
    response = client.post("/click", headers={"Authorization": "Bearer test-token"}, json={"x": 10, "y": 10, "confirmed": False})
    assert response.status_code == 428


def test_workspace_listing_requires_user_scope_and_blocks_parent_traversal(client, monkeypatch, tmp_path):
    monkeypatch.setattr(main, "require_windows", lambda: None)
    monkeypatch.setattr(main, "user_workspace", lambda user_id: tmp_path)
    headers = {"Authorization": "Bearer test-token", "X-NOVA-User-ID": "test-user"}
    missing_scope = client.get("/files", headers={"Authorization": "Bearer test-token"})
    assert missing_scope.status_code == 422
    outside = client.get("/files", params={"subpath": "../outside"}, headers=headers)
    assert outside.status_code == 403


def test_user_workspaces_are_separate(tmp_path, monkeypatch):
    monkeypatch.setattr(main.Path, "home", classmethod(lambda cls: tmp_path))
    first = main.user_workspace("parth-user-id")
    second = main.user_workspace("jiya-user-id")
    assert first != second
    assert first.parent == second.parent
    assert first.is_dir() and second.is_dir()


def test_close_app_requests_graceful_window_close(client, monkeypatch):
    import sys
    from types import SimpleNamespace

    monkeypatch.setattr(main, "require_windows", lambda: None)
    monkeypatch.setattr(main.browser_controller, "close_matching_page", lambda target, user_id: None)
    window = SimpleNamespace(title="WhatsApp", visible=True, close=lambda: None)
    monkeypatch.setitem(sys.modules, "pygetwindow", SimpleNamespace(getAllWindows=lambda: [window]))
    response = client.post(
        "/close-app",
        headers={"Authorization": "Bearer test-token", "X-NOVA-User-ID": "test-user"},
        json={"app_name": "WhatsApp"},
    )
    assert response.status_code == 200
    assert response.json()["status"] == "close-requested"
    assert response.json()["window_title"] == "WhatsApp"


def test_type_text_requires_target_window_and_never_submits(client, monkeypatch):
    import sys
    from types import SimpleNamespace

    monkeypatch.setattr(main, "require_windows", lambda: None)
    calls = []
    window = SimpleNamespace(
        title="WhatsApp", visible=True, isMinimized=False,
        activate=lambda: calls.append("activate"),
        restore=lambda: calls.append("restore"),
    )
    pyautogui = SimpleNamespace(hotkey=lambda *keys: calls.append(("hotkey", keys)))
    pyperclip = SimpleNamespace(paste=lambda: "old clipboard", copy=lambda value: calls.append(("copy", value)))
    monkeypatch.setitem(sys.modules, "pygetwindow", SimpleNamespace(getAllWindows=lambda: [window]))
    monkeypatch.setitem(sys.modules, "pyautogui", pyautogui)
    monkeypatch.setitem(sys.modules, "pyperclip", pyperclip)
    response = client.post(
        "/type",
        headers={"Authorization": "Bearer test-token", "X-NOVA-User-ID": "test-user"},
        json={"target_app": "WhatsApp", "text": "Hello Jiya", "confirmed": True},
    )
    assert response.status_code == 200
    assert response.json()["submitted"] is False
    assert ("hotkey", ("ctrl", "v")) in calls
    assert "enter" not in [str(call).casefold() for call in calls]
