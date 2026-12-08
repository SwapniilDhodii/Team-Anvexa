import sys
from pathlib import Path
from typing import Any
from fastapi.testclient import TestClient

# Allow running `pytest` from either project root or backend/.
BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import Settings  # noqa: E402
from app.errors import BackendError  # noqa: E402
from app.gemini_client import parse_gemini_json_payload  # noqa: E402
from app.main import create_app  # noqa: E402


def make_settings(
    *,
    api_key: str = "test-fake-key-do-not-use",
    model: str = "test-gemini-model",
    origins: list[str] | None = None,
    rate_limit: int = 30,
) -> Settings:
    return Settings(
        gemini_api_key=api_key,
        gemini_model=model,
        allowed_origins=origins or ["http://localhost:5173"],
        ai_timeout_seconds=20.0,
        rate_limit_per_minute=rate_limit,
    )


def fake_ok_extractor(_text: str, _settings: Settings) -> list[Any]:
    return [
        {
            "id": "c1",
            "decision": "DELIVERABLE",
            "category": "deliverable",
            "title": "Website",
            "quote": "website",
            "start": 15,
            "end": 22,
            "explanation": "Main deliverable requested.",
            "label": "confirmed",  # Must be stripped by backend schema!
        }
    ]


def test_health_reports_unconfigured_without_key_or_model() -> None:
    app = create_app(settings=make_settings(api_key="", model=""))
    client = TestClient(app)

    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "ai_configured": False}


def test_health_reports_configured_and_never_reveals_key() -> None:
    secret_key = "test-fake-key-secret-xyz"
    app = create_app(settings=make_settings(api_key=secret_key), extractor=fake_ok_extractor)
    client = TestClient(app)

    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "ai_configured": True}
    assert secret_key not in res.text
    assert str(len(secret_key)) not in res.text


def test_extract_missing_key_returns_503_config_missing() -> None:
    app = create_app(settings=make_settings(api_key=""))
    client = TestClient(app)

    res = client.post("/api/extract", json={"text": "Build a modern website."})
    assert res.status_code == 503
    assert res.json()["error"]["code"] == "CONFIG_MISSING"


def test_extract_missing_model_returns_503_config_missing() -> None:
    app = create_app(settings=make_settings(model=""))
    client = TestClient(app)

    res = client.post("/api/extract", json={"text": "Build a modern website."})
    assert res.status_code == 503
    assert res.json()["error"]["code"] == "CONFIG_MISSING"


def test_extract_returns_valid_candidates_and_strips_label() -> None:
    app = create_app(settings=make_settings(), extractor=fake_ok_extractor)
    client = TestClient(app)

    res = client.post("/api/extract", json={"text": "Build a modern website quickly."})
    assert res.status_code == 200
    body = res.json()
    assert body["dropped_count"] == 0
    assert len(body["candidates"]) == 1
    assert "label" not in body["candidates"][0]
    assert body["candidates"][0]["quote"] == "website"


def test_extract_drops_invalid_candidates_and_caps_at_40() -> None:
    raw_items: list[Any] = [
        {
            "id": f"c{i}",
            "decision": "FEATURES",
            "category": "feature",
            "title": f"Feature {i}",
            "quote": "contact form",
            "start": None,
            "end": None,
            "explanation": "Requested feature.",
        }
        for i in range(42)
    ]
    # Inject invalid candidates inside first 40 items.
    raw_items[0] = {"id": "bad1", "decision": "INVALID_DECISION", "quote": "x"}
    raw_items[1] = {
        "id": "bad2",
        "decision": "FEATURES",
        "category": "feature",
        "title": "Empty quote",
        "quote": "   ",
        "explanation": "Invalid blank quote.",
    }
    raw_items[2] = "not-a-dict"

    app = create_app(
        settings=make_settings(),
        extractor=lambda _t, _s: raw_items,
    )
    client = TestClient(app)

    res = client.post("/api/extract", json={"text": "Build a website with a contact form."})
    assert res.status_code == 200
    body = res.json()
    # 2 items beyond cap of 40 + 3 invalid items within first 40 = 5 dropped.
    assert body["dropped_count"] == 5
    assert len(body["candidates"]) == 37


def test_extract_zero_valid_candidates_returns_200_empty_list() -> None:
    app = create_app(settings=make_settings(), extractor=lambda _t, _s: [])
    client = TestClient(app)

    res = client.post("/api/extract", json={"text": "Build a modern website."})
    assert res.status_code == 200
    assert res.json() == {"candidates": [], "dropped_count": 0}


def test_extract_rejects_empty_and_overlength_without_truncation() -> None:
    called = False

    def spy_extractor(_t: str, _s: Settings) -> list[Any]:
        nonlocal called
        called = True
        return []

    app = create_app(settings=make_settings(), extractor=spy_extractor)
    client = TestClient(app)

    res_empty = client.post("/api/extract", json={"text": ""})
    assert res_empty.status_code == 422
    assert res_empty.json()["error"]["code"] == "INVALID_INPUT"

    res_blank = client.post("/api/extract", json={"text": "   \n\t  "})
    assert res_blank.status_code == 422
    assert res_blank.json()["error"]["code"] == "INVALID_INPUT"

    over_text = "x" * 20001
    res_long = client.post("/api/extract", json={"text": over_text})
    assert res_long.status_code == 422
    assert res_long.json()["error"]["code"] == "INVALID_INPUT"
    assert over_text not in res_long.text
    assert called is False

    # Exact 20,000-character boundary is accepted.
    res_exact = client.post("/api/extract", json={"text": "a" * 20000})
    assert res_exact.status_code == 200


def test_extract_malformed_json_body_returns_422_invalid_input() -> None:
    app = create_app(settings=make_settings(), extractor=fake_ok_extractor)
    client = TestClient(app)

    res = client.post(
        "/api/extract",
        content="{bad json SECRET_CLIENT_PAYLOAD",
        headers={"Content-Type": "application/json"},
    )
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "INVALID_INPUT"
    assert "SECRET_CLIENT_PAYLOAD" not in res.text


def test_extract_timeout_unavailable_and_bad_response_mapping() -> None:
    def raise_timeout(_t: str, _s: Settings) -> list[Any]:
        raise BackendError(504, "AI_TIMEOUT", "The AI extraction request timed out.")

    def raise_unavailable(_t: str, _s: Settings) -> list[Any]:
        raise BackendError(502, "AI_UNAVAILABLE", "The AI service returned an error.")

    def return_bad_json(_t: str, _s: Settings) -> list[Any]:
        return parse_gemini_json_payload("{not-json")

    def return_bad_top_schema(_t: str, _s: Settings) -> list[Any]:
        return parse_gemini_json_payload('{"wrong_key": []}')

    for fn, expected_status, expected_code in [
        (raise_timeout, 504, "AI_TIMEOUT"),
        (raise_unavailable, 502, "AI_UNAVAILABLE"),
        (return_bad_json, 502, "AI_BAD_RESPONSE"),
        (return_bad_top_schema, 502, "AI_BAD_RESPONSE"),
    ]:
        client = TestClient(create_app(settings=make_settings(), extractor=fn))
        res = client.post("/api/extract", json={"text": "Build a website."})
        assert res.status_code == expected_status
        assert res.json()["error"]["code"] == expected_code


def test_rate_limit_enforced_per_ip() -> None:
    app = create_app(
        settings=make_settings(rate_limit=2),
        extractor=fake_ok_extractor,
    )
    client = TestClient(app)

    assert client.post("/api/extract", json={"text": "Build a website."}).status_code == 200
    assert client.post("/api/extract", json={"text": "Build a website."}).status_code == 200
    third = client.post("/api/extract", json={"text": "Build a website."})
    assert third.status_code == 429
    assert third.json()["error"]["code"] == "RATE_LIMITED"


def test_cors_allows_configured_origin_and_blocks_unknown_origin() -> None:
    app = create_app(
        settings=make_settings(origins=["http://localhost:5173"]),
        extractor=fake_ok_extractor,
    )
    client = TestClient(app)

    allowed = client.options(
        "/api/extract",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:5173"

    blocked = client.options(
        "/api/extract",
        headers={
            "Origin": "https://evil.example.com",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert "access-control-allow-origin" not in blocked.headers


def test_oversized_request_body_rejected_with_422() -> None:
    app = create_app(settings=make_settings(), extractor=fake_ok_extractor)
    client = TestClient(app)

    huge_payload = '{"text":"' + ("a" * 70000) + '"}'
    res = client.post(
        "/api/extract",
        content=huge_payload,
        headers={"Content-Type": "application/json"},
    )
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "INVALID_INPUT"
