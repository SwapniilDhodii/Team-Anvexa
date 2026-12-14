from collections import defaultdict, deque
import inspect
import threading
import time
from fastapi import APIRouter, Request
from starlette.concurrency import run_in_threadpool
from .errors import BackendError
from .schemas import (
    ChatRequest,
    ChatResponse,
    ExtractRequest,
    ExtractResponse,
    HealthResponse,
    validate_candidate_list,
    validate_proposal_list,
)

router = APIRouter(prefix="/api")


class InMemoryRateLimiter:
    """Simple pure-stdlib sliding-window per-IP rate limiter (60-second window)."""

    def __init__(self, limit_per_minute: int) -> None:
        self._limit = max(1, limit_per_minute)
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, client_ip: str) -> bool:
        now = time.monotonic()
        cutoff = now - 60.0
        with self._lock:
            bucket = self._hits[client_ip]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= self._limit:
                return False
            bucket.append(now)
            return True


@router.get("/health", response_model=HealthResponse)
async def health_check(request: Request) -> HealthResponse:
    settings = request.app.state.settings
    return HealthResponse(status="ok", ai_configured=settings.is_ai_configured)


@router.post("/extract", response_model=ExtractResponse)
async def extract_requirements(
    payload: ExtractRequest,
    request: Request,
) -> ExtractResponse:
    settings = request.app.state.settings
    if not settings.is_ai_configured:
        request.state.error_code = "CONFIG_MISSING"
        raise BackendError(
            503,
            "CONFIG_MISSING",
            "AI extraction is not configured on this server.",
        )

    client_ip = request.client.host if request.client else "unknown"
    rate_limiter: InMemoryRateLimiter = request.app.state.rate_limiter
    if not rate_limiter.allow(client_ip):
        request.state.error_code = "RATE_LIMITED"
        raise BackendError(
            429,
            "RATE_LIMITED",
            "Too many requests. Please wait a minute before trying again.",
        )

    extractor = request.app.state.extractor
    sig = inspect.signature(extractor)
    supports_focus = (
        len(sig.parameters) >= 3
        or any(
            param.kind == inspect.Parameter.VAR_POSITIONAL
            for param in sig.parameters.values()
        )
    )
    if supports_focus:
        raw_candidates = await run_in_threadpool(
            extractor,
            payload.text,
            settings,
            payload.focus_decisions,
        )
    else:
        raw_candidates = await run_in_threadpool(extractor, payload.text, settings)

    valid_candidates, dropped_count = validate_candidate_list(raw_candidates)
    if payload.focus_decisions:
        allowed_decisions = set(payload.focus_decisions)
        filtered = [c for c in valid_candidates if c.decision in allowed_decisions]
        dropped_count += len(valid_candidates) - len(filtered)
        valid_candidates = filtered

    return ExtractResponse(
        candidates=valid_candidates,
        dropped_count=dropped_count,
    )


@router.post("/chat", response_model=ChatResponse)
async def chat_with_assistant(
    payload: ChatRequest,
    request: Request,
) -> ChatResponse:
    settings = request.app.state.settings
    if not settings.is_ai_configured:
        request.state.error_code = "CONFIG_MISSING"
        raise BackendError(
            503,
            "CONFIG_MISSING",
            "AI extraction is not configured on this server.",
        )

    client_ip = request.client.host if request.client else "unknown"
    rate_limiter: InMemoryRateLimiter = request.app.state.rate_limiter
    if not rate_limiter.allow(client_ip):
        request.state.error_code = "RATE_LIMITED"
        raise BackendError(
            429,
            "RATE_LIMITED",
            "Too many requests. Please wait a minute before trying again.",
        )

    chat_extractor = request.app.state.chat_extractor
    request_data = {
        "original_text": payload.original_text,
        "findings": [f.model_dump() for f in payload.findings],
        "history": [turn.model_dump() for turn in payload.history],
        "message": payload.message,
        "include_brief": payload.include_brief,
        "brief_text": payload.brief_text,
    }
    raw_output = await run_in_threadpool(chat_extractor, request_data, settings)

    if (
        not isinstance(raw_output, dict)
        or not isinstance(raw_output.get("reply"), str)
        or not raw_output["reply"].strip()
        or not isinstance(raw_output.get("proposals"), list)
    ):
        request.state.error_code = "AI_BAD_RESPONSE"
        raise BackendError(
            502,
            "AI_BAD_RESPONSE",
            "The AI service could not return a usable result.",
        )

    valid_proposals, dropped_proposals = validate_proposal_list(raw_output["proposals"])

    return ChatResponse(
        reply=raw_output["reply"],
        proposals=valid_proposals,
        dropped_proposals=dropped_proposals,
    )
