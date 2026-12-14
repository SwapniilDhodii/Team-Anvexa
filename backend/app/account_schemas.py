"""
Pydantic v2 request and response schemas for BriefReady Level 3 accounts and saved projects.
"""

import re
from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator
from .config import MAX_INPUT_CHARS
from .schemas import MAX_CHAT_MESSAGE_CHARS, ProposalRaw

MIN_PASSWORD_CHARS = 10
MAX_PASSWORD_CHARS = 128
MAX_ACCOUNT_NAME_CHARS = 100
MAX_EMAIL_CHARS = 254
MAX_PROJECT_NAME_CHARS = 120
MAX_CLIENT_NAME_CHARS = 120
MAX_INPUT_SOURCE_CHARS = 40

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def normalize_email(raw_email: str) -> str:
    return raw_email.strip().lower()


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(..., min_length=1, max_length=MAX_ACCOUNT_NAME_CHARS)
    email: str = Field(..., min_length=3, max_length=MAX_EMAIL_CHARS)
    password: str = Field(..., min_length=MIN_PASSWORD_CHARS, max_length=MAX_PASSWORD_CHARS)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Name cannot be blank.")
        return trimmed

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        normalized = normalize_email(value)
        if not _EMAIL_RE.match(normalized):
            raise ValueError("Enter a valid email address.")
        return normalized

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if len(value) < MIN_PASSWORD_CHARS:
            raise ValueError("Password must be at least 10 characters long.")
        if not value.strip():
            raise ValueError("Password cannot be whitespace only.")
        return value


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(..., min_length=1, max_length=MAX_EMAIL_CHARS)
    password: str = Field(..., min_length=1, max_length=MAX_PASSWORD_CHARS)

    @field_validator("email")
    @classmethod
    def normalize_login_email(cls, value: str) -> str:
        return normalize_email(value)


class DeleteAccountRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    confirm_email: str | None = Field(default=None, max_length=MAX_EMAIL_CHARS)


class UserPublic(BaseModel):
    id: str
    name: str
    email: str
    created_at: str


class AuthResponse(BaseModel):
    user: UserPublic
    csrf_token: str


class ProjectPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(..., min_length=1, max_length=MAX_PROJECT_NAME_CHARS)
    client_name: str = Field(default="", max_length=MAX_CLIENT_NAME_CHARS)
    input_source: str = Field(default="", max_length=MAX_INPUT_SOURCE_CHARS)
    original_text: str = Field(..., min_length=1, max_length=MAX_INPUT_CHARS)
    snapshot: dict[str, Any] = Field(default_factory=dict)

    @field_validator("name")
    @classmethod
    def validate_project_name(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("Project name cannot be blank.")
        return trimmed

    @field_validator("original_text")
    @classmethod
    def validate_original_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Original request text cannot be blank.")
        return value


class ProjectSummary(BaseModel):
    id: str
    name: str
    client_name: str
    input_source: str
    confirmed_count: int
    unclear_count: int
    missing_count: int
    created_at: str
    updated_at: str


class ProjectDetail(ProjectSummary):
    original_text: str
    snapshot: dict[str, Any]


class ProjectListResponse(BaseModel):
    projects: list[ProjectSummary]


class ProjectResponse(BaseModel):
    project: ProjectDetail


class ProjectMessageCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["user", "assistant"]
    text: str = Field(..., min_length=1, max_length=MAX_CHAT_MESSAGE_CHARS)
    proposals: list[ProposalRaw] = Field(default_factory=list, max_length=5)
    seq: int | None = Field(default=None, ge=1)

    @field_validator("text")
    @classmethod
    def validate_msg_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Message cannot be blank.")
        return value


class ProjectMessageOut(BaseModel):
    id: str
    project_id: str
    role: Literal["user", "assistant"]
    text: str
    proposals: list[ProposalRaw]
    seq: int
    created_at: str


class ProjectMessagesResponse(BaseModel):
    messages: list[ProjectMessageOut]
