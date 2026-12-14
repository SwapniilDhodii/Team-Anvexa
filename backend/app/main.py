import logging
import time
import uuid
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from .account_routes import account_router
from .config import INVALID_INPUT_LENGTH_MESSAGE, Settings, load_settings
from .db import Database
from .errors import BackendError
from .gemini_client import (
    CandidateExtractor,
    ChatExtractor,
    extract_candidates,
    generate_chat_reply,
)
from .routes import InMemoryRateLimiter, router

logger = logging.getLogger("briefready.access")


def create_app(
    settings: Settings | None = None,
    extractor: CandidateExtractor | None = None,
    chat_extractor: ChatExtractor | None = None,
) -> FastAPI:
    active_settings = settings or load_settings()
    active_extractor = extractor or extract_candidates
    active_chat_extractor = chat_extractor or generate_chat_reply

    application = FastAPI(
        title="BriefReady API",
        version="0.3.0",
        docs_url=None,
        redoc_url=None,
    )
    application.state.settings = active_settings
    application.state.extractor = active_extractor
    application.state.chat_extractor = active_chat_extractor
    application.state.db = Database(active_settings.database_path)
    application.state.rate_limiter = InMemoryRateLimiter(
        active_settings.rate_limit_per_minute
    )
    application.state.auth_ip_limiter = InMemoryRateLimiter(
        active_settings.auth_rate_limit_per_minute
    )
    application.state.auth_account_limiter = InMemoryRateLimiter(
        active_settings.auth_rate_limit_per_minute
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=active_settings.allowed_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-CSRF-Token"],
    )

    def _log_access(
        request_id: str,
        request: Request,
        status_code: int,
        start_time: float,
        error_code: str,
    ) -> None:
        duration_ms = round((time.monotonic() - start_time) * 1000, 1)
        logger.info(
            "request_id=%s method=%s path=%s status=%d duration_ms=%.1f error_code=%s",
            request_id,
            request.method,
            request.url.path,
            status_code,
            duration_ms,
            error_code,
        )

    def _oversized_body_response(
        request_id: str,
        request: Request,
        start_time: float,
    ) -> JSONResponse:
        request.state.error_code = "INVALID_INPUT"
        response = JSONResponse(
            status_code=422,
            content={
                "error": {
                    "code": "INVALID_INPUT",
                    "message": "Request body exceeds the maximum allowed size.",
                }
            },
        )
        _log_access(request_id, request, response.status_code, start_time, "INVALID_INPUT")
        return response

    @application.middleware("http")
    async def request_guard_and_safe_logging(request: Request, call_next):
        request_id = uuid.uuid4().hex[:12]
        start_time = time.monotonic()
        request.state.error_code = None

        max_bytes = (
            active_settings.max_project_request_bytes
            if request.url.path.startswith("/api/projects")
            else active_settings.max_chat_request_bytes
            if request.url.path == "/api/chat"
            else active_settings.max_request_bytes
        )

        # Enforce request body size limit before FastAPI parses JSON.
        content_length = request.headers.get("content-length")
        if content_length is not None:
            try:
                if int(content_length) > max_bytes:
                    return _oversized_body_response(request_id, request, start_time)
            except ValueError:
                pass

        if request.method in ("POST", "PUT", "PATCH", "DELETE"):
            body = await request.body()
            if len(body) > max_bytes:
                return _oversized_body_response(request_id, request, start_time)

        response = await call_next(request)
        _log_access(
            request_id,
            request,
            response.status_code,
            start_time,
            request.state.error_code or "none",
        )
        return response

    @application.exception_handler(BackendError)
    async def handle_backend_error(request: Request, exc: BackendError) -> JSONResponse:
        request.state.error_code = exc.code
        return JSONResponse(status_code=exc.status_code, content=exc.to_payload())

    @application.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request,
        _exc: RequestValidationError,
    ) -> JSONResponse:
        # Never echo raw validation input (could leak client text back or in logs).
        request.state.error_code = "INVALID_INPUT"
        if request.url.path.startswith("/api/auth") or request.url.path == "/api/account":
            msg = "Check your account details and ensure password is at least 10 characters."
        elif request.url.path.startswith("/api/projects"):
            msg = "Project data is invalid or exceeds allowed size limits."
        elif request.url.path == "/api/chat":
            msg = "Chat message or context exceeds allowed limits or is invalid."
        else:
            msg = INVALID_INPUT_LENGTH_MESSAGE
        return JSONResponse(
            status_code=422,
            content={
                "error": {
                    "code": "INVALID_INPUT",
                    "message": msg,
                }
            },
        )

    @application.exception_handler(Exception)
    async def handle_unexpected_error(
        request: Request,
        _exc: Exception,
    ) -> JSONResponse:
        request.state.error_code = "AI_UNAVAILABLE"
        return JSONResponse(
            status_code=500,
            content={
                "error": {
                    "code": "AI_UNAVAILABLE",
                    "message": "Unexpected server error.",
                }
            },
        )

    application.include_router(router)
    application.include_router(account_router)
    return application


app = create_app()
