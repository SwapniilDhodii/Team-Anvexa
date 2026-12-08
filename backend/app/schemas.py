from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from .config import MAX_CANDIDATES, MAX_INPUT_CHARS

DecisionId = Literal[
    "DELIVERABLE",
    "PAGES",
    "FEATURES",
    "CONTENT",
    "STYLE",
    "DEADLINE",
    "BUDGET",
    "REVISIONS",
    "DONE",
]


class ExtractRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(..., min_length=1, max_length=MAX_INPUT_CHARS)

    @field_validator("text")
    @classmethod
    def must_not_be_blank(cls, value: str) -> str:
        # Reject whitespace-only input without modifying or truncating text.
        if not value.strip():
            raise ValueError("Client request text cannot be empty.")
        return value


class Candidate(BaseModel):
    # Ignore any extra keys (including any "label" field if the model emits one)
    # so AI output can never supply a classification label.
    model_config = ConfigDict(extra="ignore")

    id: str = Field(..., min_length=1, max_length=64)
    decision: DecisionId
    category: str = Field(..., min_length=1, max_length=64)
    title: str = Field(..., min_length=1, max_length=160)
    quote: str = Field(..., min_length=1, max_length=500)
    start: int | None = Field(default=None, ge=0, le=MAX_INPUT_CHARS)
    end: int | None = Field(default=None, ge=0, le=MAX_INPUT_CHARS)
    explanation: str = Field(default="", max_length=400)

    @field_validator("id", "category", "title", "quote")
    @classmethod
    def must_have_non_whitespace(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Field cannot be blank.")
        return value

    @model_validator(mode="after")
    def validate_offsets(self) -> "Candidate":
        if (self.start is None) != (self.end is None):
            self.start = None
            self.end = None
        elif self.start is not None and self.end is not None and self.start >= self.end:
            raise ValueError("Span start must be less than end.")
        return self


class ExtractResponse(BaseModel):
    candidates: list[Candidate]
    dropped_count: int = 0


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    ai_configured: bool


def validate_candidate_list(raw_items: list[Any]) -> tuple[list[Candidate], int]:
    """
    Validates each candidate individually up to MAX_CANDIDATES (40).
    Drops invalid items and returns (valid_candidates, dropped_count).
    """
    valid: list[Candidate] = []
    dropped_count = 0

    if len(raw_items) > MAX_CANDIDATES:
        dropped_count += len(raw_items) - MAX_CANDIDATES
        raw_items = raw_items[:MAX_CANDIDATES]

    for item in raw_items:
        if not isinstance(item, dict):
            dropped_count += 1
            continue
        # Never accept a label field from AI output; strip if present before validating.
        sanitized = {k: v for k, v in item.items() if k != "label"}
        try:
            valid.append(Candidate.model_validate(sanitized))
        except Exception:
            dropped_count += 1

    return valid, dropped_count
