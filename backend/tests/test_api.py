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


def test_extract_focus_decisions_optional_validated_and_filtered() -> None:
    captured_focus: list[Any] = []

    def extractor_with_focus(
        _text: str,
        _settings: Settings,
        focus: list[str] | None,
    ) -> list[Any]:
        captured_focus.append(focus)
        return [
            {
                "id": "c1",
                "decision": "BUDGET",
                "category": "budget",
                "title": "$500",
                "quote": "$500",
                "explanation": "Budget stated.",
            },
            {
                "id": "c2",
                "decision": "STYLE",
                "category": "style",
                "title": "Modern",
                "quote": "modern",
                "explanation": "Style stated.",
            },
        ]

    client = TestClient(create_app(settings=make_settings(), extractor=extractor_with_focus))

    # Optional when omitted -> defaults to None (all decisions retained).
    r_all = client.post("/api/extract", json={"text": "Build a modern website for $500."})
    assert r_all.status_code == 200
    assert captured_focus[-1] is None
    assert len(r_all.json()["candidates"]) == 2
    assert r_all.json()["dropped_count"] == 0

    # Valid focus_decisions filters out non-requested decisions.
    r_focus = client.post(
        "/api/extract",
        json={
            "text": "Build a modern website for $500.",
            "focus_decisions": ["BUDGET", "DEADLINE"],
        },
    )
    assert r_focus.status_code == 200
    assert captured_focus[-1] == ["BUDGET", "DEADLINE"]
    body = r_focus.json()
    assert [c["decision"] for c in body["candidates"]] == ["BUDGET"]
    assert body["dropped_count"] == 1

    # Unknown decision id rejected cleanly with 422 INVALID_INPUT.
    r_bad_decision = client.post(
        "/api/extract",
        json={
            "text": "Build a modern website.",
            "focus_decisions": ["UNKNOWN_DECISION"],
        },
    )
    assert r_bad_decision.status_code == 422
    assert r_bad_decision.json()["error"]["code"] == "INVALID_INPUT"

    # Empty focus_decisions rejected cleanly with 422 INVALID_INPUT.
    r_empty_focus = client.post(
        "/api/extract",
        json={
            "text": "Build a modern website.",
            "focus_decisions": [],
        },
    )
    assert r_empty_focus.status_code == 422
    assert r_empty_focus.json()["error"]["code"] == "INVALID_INPUT"


def test_reply_focus_decisions_count_and_reply_length_limits() -> None:
    client = TestClient(create_app(settings=make_settings(), extractor=fake_ok_extractor))

    # Empty or whitespace-only reply rejected cleanly.
    r_empty_reply = client.post(
        "/api/extract",
        json={"text": "   ", "focus_decisions": ["BUDGET"]},
    )
    assert r_empty_reply.status_code == 422
    assert r_empty_reply.json()["error"]["code"] == "INVALID_INPUT"

    # Over-limit reply (20,001 chars) rejected cleanly.
    r_long_reply = client.post(
        "/api/extract",
        json={"text": "a" * 20001, "focus_decisions": ["BUDGET"]},
    )
    assert r_long_reply.status_code == 422
    assert r_long_reply.json()["error"]["code"] == "INVALID_INPUT"

    # Short 1-word valid reply ("soon") succeeds when focus_decisions is valid.
    r_short_valid = client.post(
        "/api/extract",
        json={"text": "soon", "focus_decisions": ["DEADLINE"]},
    )
    assert r_short_valid.status_code == 200

    # Too many focus_decisions entries (>20) rejected cleanly.
    r_many_focus = client.post(
        "/api/extract",
        json={
            "text": "Budget is $500.",
            "focus_decisions": ["BUDGET"] * 21,
        },
    )
    assert r_many_focus.status_code == 422
    assert r_many_focus.json()["error"]["code"] == "INVALID_INPUT"


def test_chat_endpoint_returns_validated_reply_and_drops_invalid_proposals() -> None:
    def fake_chat_extractor(_request_data: dict[str, Any], _settings: Settings) -> dict[str, Any]:
        return {
            "reply": "Based on the pasted request, launch timing is still unclear.",
            "proposals": [
                {
                    "id": "p1",
                    "kind": "add_question",
                    "decision": "DEADLINE",
                    "content": "What exact calendar date do you need the site launched?",
                    "reason": "The message gave no launch date.",
                    "relatedItemId": "i-deadline",
                    "quote": None,
                },
                {
                    "id": "",  # invalid blank id -> dropped
                    "kind": "add_requirement",
                    "content": "Should be dropped",
                    "reason": "Missing id",
                },
                {
                    "id": "p3",
                    "kind": "unknown_kind",  # invalid kind -> dropped
                    "content": "Bad kind",
                    "reason": "Bad kind",
                },
            ],
        }

    client = TestClient(
        create_app(settings=make_settings(), chat_extractor=fake_chat_extractor)
    )
    r = client.post(
        "/api/chat",
        json={
            "original_text": "We need a restaurant website with an online menu.",
            "findings": [
                {
                    "id": "i-deadline",
                    "decision": "DEADLINE",
                    "label": "missing",
                    "title": "Launch date",
                    "quote": None,
                    "reason": "Not mentioned in the request.",
                }
            ],
            "history": [{"role": "user", "text": "Hi"}],
            "message": "What information is missing?",
            "include_brief": False,
        },
    )
    assert r.status_code == 200
    body = r.json()
    assert body["reply"].startswith("Based on the pasted request")
    assert len(body["proposals"]) == 1
    assert body["proposals"][0]["id"] == "p1"
    assert body["proposals"][0]["kind"] == "add_question"
    assert body["dropped_proposals"] == 2


def test_chat_endpoint_rejects_limit_breaches_without_truncating() -> None:
    client = TestClient(
        create_app(
            settings=make_settings(rate_limit=50),
            chat_extractor=lambda _req, _s: {"reply": "ok", "proposals": []},
        )
    )
    base_finding = {
        "id": "f1",
        "decision": "DELIVERABLE",
        "label": "confirmed",
        "title": "Website",
        "quote": "website",
        "reason": "Confirmed deliverable.",
    }

    # Empty message -> 422 INVALID_INPUT
    r_empty = client.post(
        "/api/chat",
        json={"original_text": "Build a website.", "findings": [], "history": [], "message": "   "},
    )
    assert r_empty.status_code == 422
    assert r_empty.json()["error"]["code"] == "INVALID_INPUT"

    # Message over 2,000 chars -> 422 INVALID_INPUT (rejected, not truncated)
    r_msg_long = client.post(
        "/api/chat",
        json={"original_text": "Build a website.", "findings": [], "history": [], "message": "x" * 2001},
    )
    assert r_msg_long.status_code == 422
    assert r_msg_long.json()["error"]["code"] == "INVALID_INPUT"

    # History over 20 turns -> 422 INVALID_INPUT
    r_hist_count = client.post(
        "/api/chat",
        json={
            "original_text": "Build a website.",
            "findings": [],
            "history": [{"role": "user", "text": "hi"} for _ in range(21)],
            "message": "Check gaps",
        },
    )
    assert r_hist_count.status_code == 422
    assert r_hist_count.json()["error"]["code"] == "INVALID_INPUT"

    # History turn over 2,000 chars -> 422 INVALID_INPUT
    r_hist_turn_long = client.post(
        "/api/chat",
        json={
            "original_text": "Build a website.",
            "findings": [],
            "history": [{"role": "user", "text": "y" * 2001}],
            "message": "Check gaps",
        },
    )
    assert r_hist_turn_long.status_code == 422
    assert r_hist_turn_long.json()["error"]["code"] == "INVALID_INPUT"

    # Findings over 60 -> 422 INVALID_INPUT
    r_findings_many = client.post(
        "/api/chat",
        json={
            "original_text": "Build a website.",
            "findings": [{**base_finding, "id": f"f{i}"} for i in range(61)],
            "history": [],
            "message": "Check gaps",
        },
    )
    assert r_findings_many.status_code == 422
    assert r_findings_many.json()["error"]["code"] == "INVALID_INPUT"

    # original_text or brief_text over 20,000 chars -> 422 INVALID_INPUT
    r_orig_long = client.post(
        "/api/chat",
        json={"original_text": "z" * 20001, "findings": [], "history": [], "message": "Check gaps"},
    )
    assert r_orig_long.status_code == 422
    assert r_orig_long.json()["error"]["code"] == "INVALID_INPUT"

    r_brief_long = client.post(
        "/api/chat",
        json={
            "original_text": "Build a website.",
            "findings": [],
            "history": [],
            "message": "Review my brief",
            "include_brief": True,
            "brief_text": "b" * 20001,
        },
    )
    assert r_brief_long.status_code == 422
    assert r_brief_long.json()["error"]["code"] == "INVALID_INPUT"


def test_chat_endpoint_maps_unconfigured_timeout_and_bad_response() -> None:
    unconfigured_client = TestClient(create_app(settings=make_settings(api_key="")))
    r_unconf = unconfigured_client.post(
        "/api/chat",
        json={"original_text": "Build a website.", "findings": [], "history": [], "message": "Explain"},
    )
    assert r_unconf.status_code == 503
    assert r_unconf.json()["error"]["code"] == "CONFIG_MISSING"

    def timeout_chat(_req: dict[str, Any], _s: Settings) -> dict[str, Any]:
        raise BackendError(504, "AI_TIMEOUT", "The AI took too long.")

    timeout_client = TestClient(create_app(settings=make_settings(), chat_extractor=timeout_chat))
    r_timeout = timeout_client.post(
        "/api/chat",
        json={"original_text": "Build a website.", "findings": [], "history": [], "message": "Explain"},
    )
    assert r_timeout.status_code == 504
    assert r_timeout.json()["error"]["code"] == "AI_TIMEOUT"

    bad_client = TestClient(
        create_app(settings=make_settings(), chat_extractor=lambda _req, _s: {"bad": True})
    )
    r_bad = bad_client.post(
        "/api/chat",
        json={"original_text": "Build a website.", "findings": [], "history": [], "message": "Explain"},
    )
    assert r_bad.status_code == 502
    assert r_bad.json()["error"]["code"] == "AI_BAD_RESPONSE"


def test_chat_endpoint_allows_full_bounded_payload_caps_5_proposals_and_enforces_cors_and_rate_limit() -> None:
    def fake_six_proposals(_req: dict[str, Any], _s: Settings) -> dict[str, Any]:
        return {
            "reply": "Reviewed all findings.",
            "proposals": [
                {
                    "id": f"p{i}",
                    "kind": "add_question",
                    "decision": "DEADLINE",
                    "content": f"Question {i}?",
                    "reason": "Missing detail.",
                    "relatedItemId": None,
                    "quote": None,
                }
                for i in range(6)
            ],
        }

    client = TestClient(
        create_app(
            settings=make_settings(origins=["http://localhost:5173"], rate_limit=2),
            chat_extractor=fake_six_proposals,
        )
    )

    # Full 20-turn + 20k original_text + 20k brief_text succeeds under 256 KB cap and caps proposals at 5.
    r_full = client.post(
        "/api/chat",
        json={
            "original_text": "w" * 20000,
            "findings": [],
            "history": [
                {"role": "user" if i % 2 == 0 else "assistant", "text": "h" * 2000}
                for i in range(20)
            ],
            "message": "Review my brief",
            "include_brief": True,
            "brief_text": "b" * 20000,
        },
    )
    assert r_full.status_code == 200
    assert len(r_full.json()["proposals"]) == 5
    assert r_full.json()["dropped_proposals"] == 1

    # CORS allows configured origin on /api/chat
    cors_ok = client.options(
        "/api/chat",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert cors_ok.headers.get("access-control-allow-origin") == "http://localhost:5173"

    # Rate limit enforced cleanly on 3rd POST within the minute (1st already succeeded above).
    r_second = client.post(
        "/api/chat",
        json={"original_text": "Build a website.", "findings": [], "history": [], "message": "Next"},
    )
    assert r_second.status_code == 200
    r_limited = client.post(
        "/api/chat",
        json={"original_text": "Build a website.", "findings": [], "history": [], "message": "Third"},
    )
    assert r_limited.status_code == 429
    assert r_limited.json()["error"]["code"] == "RATE_LIMITED"

    # Oversized body above 256 KB rejected cleanly before validation without echoing body.
    huge_chat = '{"original_text":"' + ("a" * 270000) + '"}'
    r_huge = client.post(
        "/api/chat",
        content=huge_chat,
        headers={"Content-Type": "application/json"},
    )
    assert r_huge.status_code == 422
    assert r_huge.json()["error"]["code"] == "INVALID_INPUT"
