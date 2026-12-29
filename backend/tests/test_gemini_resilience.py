from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.services import gemini


class FakeResponse:
    def __init__(self, status_code, payload):
        self.status_code = status_code
        self._payload = payload

    def json(self):
        return self._payload


class FakeClient:
    responses = []
    calls = []

    def __init__(self, *args, **kwargs):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return False

    async def post(self, url, **kwargs):
        self.calls.append((url, kwargs))
        return self.responses.pop(0)


def fake_settings():
    return SimpleNamespace(
        gemini_api_key="test-key",
        gemini_model="gemini-primary-test",
        gemini_fallback_models=["gemini-fallback-test", "gemini-second-fallback-test"],
        nova_max_history_messages=12,
        gemini_max_tool_rounds=2,
    )


def success_response(text="hello"):
    return FakeResponse(200, {"candidates": [{"content": {"parts": [{"text": text}]}}]})


@pytest.mark.asyncio
async def test_retries_primary_then_uses_fallback(monkeypatch):
    FakeClient.responses = [
        FakeResponse(503, {"error": {"message": "temporarily overloaded"}}),
        FakeResponse(503, {"error": {"message": "still overloaded"}}),
        FakeResponse(503, {"error": {"message": "primary unavailable"}}),
        success_response(),
    ]
    FakeClient.calls = []
    monkeypatch.setattr(gemini.httpx, "AsyncClient", FakeClient)
    monkeypatch.setattr(gemini, "get_settings", fake_settings)

    async def no_sleep(_):
        return None

    monkeypatch.setattr(gemini.asyncio, "sleep", no_sleep)

    reply, model = await gemini.generate_reply("hello", [], [])

    assert reply == "hello"
    assert model == "gemini-fallback-test"
    assert len(FakeClient.calls) == 4
    assert all(call[1]["params"]["key"] == "test-key" for call in FakeClient.calls)
    assert "gemini-primary-test" in FakeClient.calls[0][0]
    assert "gemini-fallback-test" in FakeClient.calls[-1][0]


@pytest.mark.asyncio
async def test_quota_error_is_reported_after_configured_fallbacks(monkeypatch):
    FakeClient.responses = [
        FakeResponse(429, {"error": {"message": "quota exceeded"}})
        for _ in range(7)
    ]
    FakeClient.calls = []
    monkeypatch.setattr(gemini.httpx, "AsyncClient", FakeClient)
    monkeypatch.setattr(gemini, "get_settings", fake_settings)

    async def no_sleep(_):
        return None

    monkeypatch.setattr(gemini.asyncio, "sleep", no_sleep)

    with pytest.raises(HTTPException) as error:
        await gemini.generate_reply("hello", [], [])

    assert error.value.status_code == 503
    assert "quota" in error.value.detail.lower()
    assert len(FakeClient.calls) == 7
