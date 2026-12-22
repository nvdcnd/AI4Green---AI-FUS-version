import pytest
from fastapi.testclient import TestClient

import app
import detect
import gemini_ai


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("SKIP_MODEL_WARMUP", "1")
    monkeypatch.setattr(detect, "_guest_scans", {})
    monkeypatch.setattr(gemini_ai, "_calls", {})
    gemini_ai._total_calls.clear()
    gemini_ai._verify_calls.clear()
    with TestClient(app.app, raise_server_exceptions=False) as http:
        yield http
    app.app.dependency_overrides.clear()
