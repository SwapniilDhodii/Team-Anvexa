import os
from dataclasses import dataclass
from pathlib import Path
from dotenv import load_dotenv

# Load backend/.env if present without overriding existing environment variables.
_BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(_BACKEND_DIR / ".env", override=False)

MAX_INPUT_CHARS = 20000
MAX_CANDIDATES = 40
MAX_REQUEST_BYTES = 65536
MAX_CHAT_REQUEST_BYTES = 262144
MAX_PROJECT_REQUEST_BYTES = 524288
INVALID_INPUT_LENGTH_MESSAGE = (
    f"Request text must be between 1 and {MAX_INPUT_CHARS:,} non-whitespace characters."
)


def _parse_origins(raw: str) -> list[str]:
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


def _parse_positive_float(raw: str, default: float) -> float:
    try:
        value = float(raw)
        return value if value > 0 else default
    except ValueError:
        return default


def _parse_positive_int(raw: str, default: int) -> int:
    try:
        value = int(raw)
        return value if value >= 1 else default
    except ValueError:
        return default


def _parse_bool(raw: str, default: bool) -> bool:
    normalized = raw.strip().lower()
    if normalized in {"1", "true", "yes", "on"}:
        return True
    if normalized in {"0", "false", "no", "off"}:
        return False
    return default


@dataclass(frozen=True)
class Settings:
    gemini_api_key: str
    gemini_model: str
    allowed_origins: list[str]
    ai_timeout_seconds: float
    rate_limit_per_minute: int
    max_request_bytes: int = MAX_REQUEST_BYTES
    max_chat_request_bytes: int = MAX_CHAT_REQUEST_BYTES
    max_project_request_bytes: int = MAX_PROJECT_REQUEST_BYTES
    database_path: str = ":memory:"
    session_cookie_name: str = "briefready_session"
    session_cookie_secure: bool = True
    session_ttl_seconds: int = 604800
    auth_rate_limit_per_minute: int = 10

    @property
    def is_ai_configured(self) -> bool:
        # Both API key and model must be configured; model name is never hard-coded.
        return bool(self.gemini_api_key.strip() and self.gemini_model.strip())


def load_settings() -> Settings:
    default_db_path = str(_BACKEND_DIR / "data" / "briefready.sqlite3")
    raw_db_path = os.environ.get("DATABASE_PATH", "").strip()
    if raw_db_path == ":memory:":
        resolved_db_path = ":memory:"
    elif raw_db_path:
        candidate = Path(raw_db_path)
        resolved_db_path = str(
            candidate if candidate.is_absolute() else (_BACKEND_DIR / candidate).resolve()
        )
    else:
        resolved_db_path = default_db_path

    return Settings(
        gemini_api_key=os.environ.get("GEMINI_API_KEY", "").strip(),
        gemini_model=os.environ.get("GEMINI_MODEL", "").strip(),
        allowed_origins=_parse_origins(os.environ.get("ALLOWED_ORIGINS", "")),
        ai_timeout_seconds=_parse_positive_float(
            os.environ.get("AI_TIMEOUT_SECONDS", "20"), 20.0
        ),
        rate_limit_per_minute=_parse_positive_int(
            os.environ.get("RATE_LIMIT_PER_MINUTE", "30"), 30
        ),
        database_path=resolved_db_path,
        session_cookie_secure=_parse_bool(
            os.environ.get("SESSION_COOKIE_SECURE", "true"), True
        ),
        session_ttl_seconds=max(
            300,
            min(
                2592000,
                _parse_positive_int(os.environ.get("SESSION_TTL_SECONDS", "604800"), 604800),
            ),
        ),
        auth_rate_limit_per_minute=_parse_positive_int(
            os.environ.get("AUTH_RATE_LIMIT_PER_MINUTE", "10"), 10
        ),
    )
