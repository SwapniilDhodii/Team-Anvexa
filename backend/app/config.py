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


@dataclass(frozen=True)
class Settings:
    gemini_api_key: str
    gemini_model: str
    allowed_origins: list[str]
    ai_timeout_seconds: float
    rate_limit_per_minute: int
    max_request_bytes: int = MAX_REQUEST_BYTES

    @property
    def is_ai_configured(self) -> bool:
        # Both API key and model must be configured; model name is never hard-coded.
        return bool(self.gemini_api_key.strip() and self.gemini_model.strip())


def load_settings() -> Settings:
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
    )
