from collections import defaultdict, deque
import threading
import time
from fastapi import APIRouter, Request
from starlette.concurrency import run_in_threadpool
from .errors import BackendError
from .schemas import (
    ExtractRequest,
    ExtractResponse,
    HealthResponse,
    validate_candidate_list,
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
    raw_candidates = await run_in_threadpool(extractor, payload.text, settings)
    valid_candidates, dropped_count = validate_candidate_list(raw_candidates)

    return ExtractResponse(
        candidates=valid_candidates,
        dropped_count=dropped_count,
    )
