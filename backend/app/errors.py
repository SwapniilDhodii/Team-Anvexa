from typing import Literal

ErrorCode = Literal[
    "INVALID_INPUT",
    "CONFIG_MISSING",
    "AI_TIMEOUT",
    "RATE_LIMITED",
    "AI_UNAVAILABLE",
    "AI_BAD_RESPONSE",
]


class BackendError(Exception):
    """Structured application error mapped safely to { error: { code, message } }."""

    def __init__(self, status_code: int, code: ErrorCode, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message

    def to_payload(self) -> dict[str, dict[str, str]]:
        return {
            "error": {
                "code": self.code,
                "message": self.message,
            }
        }
