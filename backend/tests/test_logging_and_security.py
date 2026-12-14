import logging
import re
import sys
from pathlib import Path
from typing import Any
from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import Settings  # noqa: E402
from app.errors import BackendError  # noqa: E402
from app.main import create_app  # noqa: E402


def test_logs_and_errors_never_contain_client_text_or_key(caplog) -> None:
    secret_key = "fake-secret-gemini-key-99999"
    sentinel_client_text = "CONFIDENTIAL_BAKERY_CLIENT_TEXT_774411"

    settings = Settings(
        gemini_api_key=secret_key,
        gemini_model="test-model",
        allowed_origins=["http://localhost:5173"],
        ai_timeout_seconds=20.0,
        rate_limit_per_minute=10,
    )

    def extractor_success(_text: str, _s: Settings) -> list[Any]:
        return [
            {
                "id": "c1",
                "decision": "DELIVERABLE",
                "category": "deliverable",
                "title": "Website",
                "quote": "website",
                "start": None,
                "end": None,
                "explanation": "Requested site.",
            }
        ]

    def extractor_error(_text: str, _s: Settings) -> list[Any]:
        raise BackendError(502, "AI_UNAVAILABLE", "The AI service returned an error.")

    def extractor_crash(_text: str, _s: Settings) -> list[Any]:
        raise RuntimeError(f"boom {sentinel_client_text}")

    with caplog.at_level(logging.INFO):
        # 1. Normal 200 request containing sentinel text
        c1 = TestClient(create_app(settings=settings, extractor=extractor_success))
        r1 = c1.post(
            "/api/extract",
            json={"text": f"Build a website for {sentinel_client_text}"},
        )
        assert r1.status_code == 200
        assert sentinel_client_text not in r1.text

        # 2. Over-limit 422 request containing sentinel text
        r2 = c1.post(
            "/api/extract",
            json={"text": f"{sentinel_client_text} " + ("a" * 20001)},
        )
        assert r2.status_code == 422
        assert sentinel_client_text not in r2.text

        # 3. 502 backend error
        c2 = TestClient(create_app(settings=settings, extractor=extractor_error))
        r3 = c2.post("/api/extract", json={"text": sentinel_client_text})
        assert r3.status_code == 502
        assert sentinel_client_text not in r3.text

        # 4. Unexpected crash must not echo exception text or client text
        c3 = TestClient(
            create_app(settings=settings, extractor=extractor_crash),
            raise_server_exceptions=False,
        )
        r4 = c3.post("/api/extract", json={"text": sentinel_client_text})
        assert r4.status_code == 500
        assert sentinel_client_text not in r4.text
        assert secret_key not in r4.text

    assert sentinel_client_text not in caplog.text
    assert secret_key not in caplog.text
    assert "request_id=" in caplog.text


def test_focused_reply_text_never_logged_or_returned_in_errors(caplog) -> None:
    sentinel_reply = "CONFIDENTIAL_REPLY_BUDGET_98765"
    settings = Settings(
        gemini_api_key="fake-secret-key",
        gemini_model="test-model",
        allowed_origins=["http://localhost:5173"],
        ai_timeout_seconds=20.0,
        rate_limit_per_minute=10,
    )

    def extractor_ok(_text: str, _s: Settings, _focus: list[str] | None = None) -> list[Any]:
        return []

    client = TestClient(create_app(settings=settings, extractor=extractor_ok))

    with caplog.at_level(logging.INFO):
        r_ok = client.post(
            "/api/extract",
            json={"text": sentinel_reply, "focus_decisions": ["BUDGET"]},
        )
        assert r_ok.status_code == 200
        assert sentinel_reply not in r_ok.text

        r_bad_decision = client.post(
            "/api/extract",
            json={"text": sentinel_reply, "focus_decisions": ["INVALID"]},
        )
        assert r_bad_decision.status_code == 422
        assert sentinel_reply not in r_bad_decision.text

        r_long = client.post(
            "/api/extract",
            json={"text": f"{sentinel_reply} " + ("b" * 20001), "focus_decisions": ["BUDGET"]},
        )
        assert r_long.status_code == 422
        assert sentinel_reply not in r_long.text

    assert sentinel_reply not in caplog.text


def test_no_real_gemini_key_committed_in_backend_files() -> None:
    key_pattern = re.compile(r"AIza" + r"[0-9A-Za-z_-]{20,}")
    for file_path in BACKEND_ROOT.rglob("*"):
        if not file_path.is_file() or "__pycache__" in file_path.parts:
            continue
        if file_path.suffix not in {".py", ".txt", ".md", ".example"}:
            continue
        content = file_path.read_text(encoding="utf-8")
        assert not key_pattern.search(content), f"Possible Google API key found in {file_path}"


def test_chat_logs_and_errors_never_contain_client_text_history_or_brief(caplog) -> None:
    sentinel_text = "PRIVATE_CHAT_REQUEST_SENTINEL_88991"
    sentinel_history = "PRIVATE_CHAT_HISTORY_SENTINEL_88992"
    sentinel_brief = "PRIVATE_CHAT_BRIEF_SENTINEL_88993"

    settings = Settings(
        gemini_api_key="fake-secret-gemini-key-99999",
        gemini_model="test-model",
        allowed_origins=["http://localhost:5173"],
        ai_timeout_seconds=20.0,
        rate_limit_per_minute=20,
    )

    def chat_ok(_req: dict[str, Any], _s: Settings) -> dict[str, Any]:
        return {"reply": "Check the launch date with your client.", "proposals": []}

    def chat_fail(_req: dict[str, Any], _s: Settings) -> dict[str, Any]:
        raise BackendError(502, "AI_BAD_RESPONSE", "The AI response did not match the expected schema.")

    with caplog.at_level(logging.INFO):
        ok_client = TestClient(create_app(settings=settings, chat_extractor=chat_ok))
        r_ok = ok_client.post(
            "/api/chat",
            json={
                "original_text": f"Request: {sentinel_text}",
                "findings": [],
                "history": [{"role": "user", "text": sentinel_history}],
                "message": "Review this",
                "include_brief": True,
                "brief_text": sentinel_brief,
            },
        )
        assert r_ok.status_code == 200

        err_client = TestClient(create_app(settings=settings, chat_extractor=chat_fail))
        r_err = err_client.post(
            "/api/chat",
            json={
                "original_text": f"Request: {sentinel_text}",
                "findings": [],
                "history": [{"role": "user", "text": sentinel_history}],
                "message": "Review this",
                "include_brief": True,
                "brief_text": sentinel_brief,
            },
        )
        assert r_err.status_code == 502

        r_bad_len = ok_client.post(
            "/api/chat",
            json={
                "original_text": sentinel_text,
                "findings": [],
                "history": [],
                "message": f"{sentinel_history} " + ("x" * 2001),
            },
        )
        assert r_bad_len.status_code == 422

    combined_responses = r_ok.text + r_err.text + r_bad_len.text
    for sentinel in (sentinel_text, sentinel_history, sentinel_brief):
        assert sentinel not in combined_responses
        assert sentinel not in caplog.text
