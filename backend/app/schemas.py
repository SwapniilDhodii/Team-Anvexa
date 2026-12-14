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
    focus_decisions: list[DecisionId] | None = Field(
        default=None,
        min_length=1,
        max_length=20,
    )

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


MAX_CHAT_FINDINGS = 60
MAX_CHAT_HISTORY_TURNS = 20
MAX_CHAT_MESSAGE_CHARS = 2000
MAX_CHAT_PROPOSALS = 5

ProposalKindRaw = Literal[
    "add_requirement",
    "reword",
    "mark_exclusion",
    "add_question",
    "flag_for_review",
]


class FindingSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(..., min_length=1, max_length=64)
    decision: DecisionId
    label: Literal["confirmed", "unclear", "missing"]
    title: str = Field(..., min_length=1, max_length=200)
    quote: str | None = Field(default=None, max_length=500)
    reason: str = Field(default="", max_length=400)


class ChatTurnInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["user", "assistant"]
    text: str = Field(..., min_length=1, max_length=MAX_CHAT_MESSAGE_CHARS)

    @field_validator("text")
    @classmethod
    def turn_must_not_be_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Conversation message cannot be empty.")
        return value


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    original_text: str = Field(..., min_length=1, max_length=MAX_INPUT_CHARS)
    findings: list[FindingSummary] = Field(default_factory=list, max_length=MAX_CHAT_FINDINGS)
    history: list[ChatTurnInput] = Field(default_factory=list, max_length=MAX_CHAT_HISTORY_TURNS)
    message: str = Field(..., min_length=1, max_length=MAX_CHAT_MESSAGE_CHARS)
    include_brief: bool = False
    brief_text: str | None = Field(default=None, max_length=MAX_INPUT_CHARS)

    @field_validator("original_text", "message")
    @classmethod
    def required_text_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Text field cannot be empty.")
        return value


class ProposalRaw(BaseModel):
    model_config = ConfigDict(extra="ignore")

    id: str = Field(..., min_length=1, max_length=64)
    kind: ProposalKindRaw
    decision: DecisionId | None = None
    content: str = Field(..., min_length=1, max_length=500)
    reason: str = Field(..., min_length=1, max_length=400)
    relatedItemId: str | None = Field(default=None, max_length=64)
    quote: str | None = Field(default=None, max_length=500)

    @field_validator("id", "content", "reason")
    @classmethod
    def proposal_strings_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Proposal field cannot be blank.")
        return value


class ChatResponse(BaseModel):
    reply: str
    proposals: list[ProposalRaw]
    dropped_proposals: int = 0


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


def validate_proposal_list(raw_items: list[Any]) -> tuple[list[ProposalRaw], int]:
    """
    Validates each AI chat proposal individually up to MAX_CHAT_PROPOSALS (5).
    Drops malformed items and returns (valid_proposals, dropped_count).
    """
    valid: list[ProposalRaw] = []
    dropped_count = 0

    if len(raw_items) > MAX_CHAT_PROPOSALS:
        dropped_count += len(raw_items) - MAX_CHAT_PROPOSALS
        raw_items = raw_items[:MAX_CHAT_PROPOSALS]

    for item in raw_items:
        if not isinstance(item, dict):
            dropped_count += 1
            continue
        try:
            valid.append(ProposalRaw.model_validate(item))
        except Exception:
            dropped_count += 1

    return valid, dropped_count
