import json
from typing import Any, Callable
import httpx
from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from .config import Settings
from .errors import BackendError
from .prompts import SYSTEM_INSTRUCTION, build_user_prompt

CandidateExtractor = Callable[[str, Settings], list[Any]]

DECISION_ENUM = [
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

# Structured output schema matching Section 4 Candidate fields (no label field).
CANDIDATES_RESPONSE_SCHEMA = types.Schema(
    type=types.Type.OBJECT,
    properties={
        "candidates": types.Schema(
            type=types.Type.ARRAY,
            items=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "id": types.Schema(type=types.Type.STRING),
                    "decision": types.Schema(type=types.Type.STRING, enum=DECISION_ENUM),
                    "category": types.Schema(type=types.Type.STRING),
                    "title": types.Schema(type=types.Type.STRING),
                    "quote": types.Schema(type=types.Type.STRING),
                    "start": types.Schema(type=types.Type.INTEGER, nullable=True),
                    "end": types.Schema(type=types.Type.INTEGER, nullable=True),
                    "explanation": types.Schema(type=types.Type.STRING),
                },
                required=[
                    "id",
                    "decision",
                    "category",
                    "title",
                    "quote",
                    "explanation",
                ],
            ),
        )
    },
    required=["candidates"],
)


def parse_gemini_json_payload(raw_text: str | None) -> list[Any]:
    """
    Parses the raw JSON string from Gemini and enforces the top-level
    { "candidates": [...] } shape before per-candidate Pydantic validation.
    """
    if not raw_text or not raw_text.strip():
        raise BackendError(
            502,
            "AI_BAD_RESPONSE",
            "The AI service returned an empty response.",
        )

    try:
        parsed = json.loads(raw_text)
    except json.JSONDecodeError as exc:
        raise BackendError(
            502,
            "AI_BAD_RESPONSE",
            "The AI service returned invalid JSON.",
        ) from exc

    if not isinstance(parsed, dict) or not isinstance(parsed.get("candidates"), list):
        raise BackendError(
            502,
            "AI_BAD_RESPONSE",
            "The AI response did not match the expected schema.",
        )

    return parsed["candidates"]


def extract_candidates(text: str, settings: Settings) -> list[Any]:
    """
    Calls Google's official google-genai SDK (v2.8.0) with temperature=0 and
    structured JSON output, returning raw candidate items for Pydantic validation.
    """
    if not settings.is_ai_configured:
        raise BackendError(
            503,
            "CONFIG_MISSING",
            "AI extraction is not configured on this server.",
        )

    # google-genai HttpOptions.timeout expects milliseconds.
    timeout_ms = max(1000, int(settings.ai_timeout_seconds * 1000))

    try:
        client = genai.Client(
            api_key=settings.gemini_api_key,
            http_options=types.HttpOptions(timeout=timeout_ms),
        )
        config = types.GenerateContentConfig(
            system_instruction=SYSTEM_INSTRUCTION,
            temperature=0.0,
            response_mime_type="application/json",
            response_schema=CANDIDATES_RESPONSE_SCHEMA,
        )
        response = client.models.generate_content(
            model=settings.gemini_model,
            contents=build_user_prompt(text),
            config=config,
        )
    except (TimeoutError, httpx.TimeoutException) as exc:
        raise BackendError(
            504,
            "AI_TIMEOUT",
            "The AI extraction request timed out.",
        ) from exc
    except genai_errors.APIError as exc:
        if exc.code == 429:
            raise BackendError(
                429,
                "RATE_LIMITED",
                "The AI service rate limit or quota was exceeded.",
            ) from exc
        if exc.code in (408, 504):
            raise BackendError(
                504,
                "AI_TIMEOUT",
                "The AI extraction request timed out.",
            ) from exc
        raise BackendError(
            502,
            "AI_UNAVAILABLE",
            "The AI service returned an error.",
        ) from exc
    except Exception as exc:
        raise BackendError(
            502,
            "AI_UNAVAILABLE",
            "The AI service could not be reached.",
        ) from exc

    raw_text = getattr(response, "text", None)
    return parse_gemini_json_payload(raw_text)
