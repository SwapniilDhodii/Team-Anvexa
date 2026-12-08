import sys
from pathlib import Path
from types import SimpleNamespace
from typing import Any
import httpx
from fastapi.testclient import TestClient
from google.genai import errors as genai_errors

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app import gemini_client  # noqa: E402
from app.config import Settings  # noqa: E402
from app.errors import BackendError  # noqa: E402
from app.main import create_app  # noqa: E402


def make_settings(
    *,
    model: str = "env-configured-gemini-model",
    timeout: float = 15.0,
) -> Settings:
    return Settings(
        gemini_api_key="test-fake-key",
        gemini_model=model,
        allowed_origins=["http://localhost:5173"],
        ai_timeout_seconds=timeout,
        rate_limit_per_minute=30,
    )


def test_extract_candidates_uses_env_model_prompt_and_timeout(monkeypatch) -> None:
    captured: dict[str, Any] = {}

    class FakeModels:
        # Test double methods use Any to accept arbitrary google-genai SDK kwargs.
        def generate_content(self, *, model: str, contents: str, config: Any) -> Any:
            captured["model"] = model
            captured["contents"] = contents
            captured["config"] = config
            return SimpleNamespace(
                text='{"candidates":[{"id":"c1","decision":"DELIVERABLE","category":"deliverable","title":"Website","quote":"website","start":8,"end":15,"explanation":"Primary deliverable"}]}'
            )

    class FakeClient:
        # Test double accepts arbitrary google-genai SDK Client kwargs.
        def __init__(self, *, api_key: str, http_options: Any) -> None:
            captured["api_key"] = api_key
            captured["http_options"] = http_options
            self.models = FakeModels()

    monkeypatch.setattr(gemini_client.genai, "Client", FakeClient)

    settings = make_settings(model="my-env-model-2.5", timeout=12.0)
    raw = gemini_client.extract_candidates("Build a website.", settings)

    assert captured["model"] == "my-env-model-2.5"
    assert captured["api_key"] == "test-fake-key"
    assert captured["http_options"].timeout == 12000
    assert "<<<CLIENT_REQUEST_START>>>" in captured["contents"]
    assert "Build a website." in captured["contents"]
    assert captured["config"].temperature == 0.0
    assert captured["config"].response_mime_type == "application/json"
    assert len(raw) == 1
    assert raw[0]["quote"] == "website"


def test_extract_candidates_maps_timeout_quota_and_sdk_errors(monkeypatch) -> None:
    def run_with_exception(exc: Exception) -> BackendError:
        # Test double accepts arbitrary google-genai SDK kwargs.
        class FailingModels:
            def generate_content(self, **_kwargs: Any) -> Any:
                raise exc

        class FailingClient:
            def __init__(self, **_kwargs: Any) -> None:
                self.models = FailingModels()

        monkeypatch.setattr(gemini_client.genai, "Client", FailingClient)
        try:
            gemini_client.extract_candidates("Build a website.", make_settings())
        except BackendError as err:
            return err
        raise AssertionError("Expected BackendError")

    timeout_err = run_with_exception(httpx.ReadTimeout("timed out"))
    assert timeout_err.status_code == 504
    assert timeout_err.code == "AI_TIMEOUT"

    quota_err = run_with_exception(
        genai_errors.ClientError(429, {"error": {"message": "Quota exceeded"}})
    )
    assert quota_err.status_code == 429
    assert quota_err.code == "RATE_LIMITED"

    gateway_timeout_err = run_with_exception(
        genai_errors.ServerError(504, {"error": {"message": "Deadline exceeded"}})
    )
    assert gateway_timeout_err.status_code == 504
    assert gateway_timeout_err.code == "AI_TIMEOUT"

    api_err = run_with_exception(
        genai_errors.ServerError(500, {"error": {"message": "Internal error"}})
    )
    assert api_err.status_code == 502
    assert api_err.code == "AI_UNAVAILABLE"


def test_extract_route_with_fake_gemini_handles_bad_json_schema_and_drops(
    monkeypatch,
) -> None:
    responses: list[str | None] = [
        "{invalid json",
        '{"wrong_root": []}',
        '{"candidates":[{"id":"c1","decision":"STYLE","category":"style","title":"Modern","quote":"modern","explanation":"Subjective","label":"unclear"},{"id":"bad","decision":"UNKNOWN","quote":"x"}]}',
    ]

    # Test double accepts arbitrary google-genai SDK kwargs.
    class FakeModels:
        def generate_content(self, **_kwargs: Any) -> Any:
            return SimpleNamespace(text=responses.pop(0))

    class FakeClient:
        def __init__(self, **_kwargs: Any) -> None:
            self.models = FakeModels()

    monkeypatch.setattr(gemini_client.genai, "Client", FakeClient)

    client = TestClient(create_app(settings=make_settings()))

    r_invalid_json = client.post("/api/extract", json={"text": "Build a modern website."})
    assert r_invalid_json.status_code == 502
    assert r_invalid_json.json()["error"]["code"] == "AI_BAD_RESPONSE"

    r_bad_schema = client.post("/api/extract", json={"text": "Build a modern website."})
    assert r_bad_schema.status_code == 502
    assert r_bad_schema.json()["error"]["code"] == "AI_BAD_RESPONSE"

    r_partial = client.post("/api/extract", json={"text": "Build a modern website."})
    assert r_partial.status_code == 200
    body = r_partial.json()
    assert body["dropped_count"] == 1
    assert len(body["candidates"]) == 1
    assert "label" not in body["candidates"][0]
    assert body["candidates"][0]["quote"] == "modern"
