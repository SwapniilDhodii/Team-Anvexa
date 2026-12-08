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


def test_no_real_gemini_key_committed_in_backend_files() -> None:
    key_pattern = re.compile(r"AIza" + r"[0-9A-Za-z_-]{20,}")
    for file_path in BACKEND_ROOT.rglob("*"):
        if not file_path.is_file() or "__pycache__" in file_path.parts:
            continue
        if file_path.suffix not in {".py", ".txt", ".md", ".example"}:
            continue
        content = file_path.read_text(encoding="utf-8")
        assert not key_pattern.search(content), f"Possible Google API key found in {file_path}"
