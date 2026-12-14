"""
Level 3 account, session, project, and project-message API routes.
All project and message routes enforce strict server-side ownership checks and CSRF protection.
"""

import json
import sqlite3
import time
from typing import Any
import uuid
from fastapi import APIRouter, Body, Query, Request, Response
from .account_schemas import (
    AuthResponse,
    DeleteAccountRequest,
    LoginRequest,
    ProjectDetail,
    ProjectListResponse,
    ProjectMessageCreate,
    ProjectMessageOut,
    ProjectMessagesResponse,
    ProjectPayload,
    ProjectResponse,
    ProjectSummary,
    RegisterRequest,
    UserPublic,
    normalize_email,
)
from .db import Database, utc_now_iso
from .errors import BackendError
from .routes import InMemoryRateLimiter
from .schemas import MAX_CHAT_PROPOSALS, ProposalRaw, validate_proposal_list
from .security import (
    constant_time_equals,
    generate_session_secrets,
    hash_password,
    hash_session_token,
    verify_password,
)

account_router = APIRouter(prefix="/api")

GENERIC_LOGIN_ERROR = "Email or password is incorrect."

SORT_CLAUSES = {
    "updated": "updated_at DESC",
    "created": "created_at DESC",
    "name": "LOWER(name) ASC",
}


def _set_session_cookie(response: Response, request: Request, raw_token: str) -> None:
    settings = request.app.state.settings
    response.set_cookie(
        key=settings.session_cookie_name,
        value=raw_token,
        max_age=settings.session_ttl_seconds,
        httponly=True,
        secure=settings.session_cookie_secure,
        samesite="lax",
        path="/",
    )


def _clear_session_cookie(response: Response, request: Request) -> None:
    settings = request.app.state.settings
    response.delete_cookie(
        key=settings.session_cookie_name,
        path="/",
        httponly=True,
        secure=settings.session_cookie_secure,
        samesite="lax",
    )


def _require_authenticated_session(
    request: Request,
    *,
    require_csrf: bool = False,
) -> tuple[UserPublic, str, str]:
    """
    Validates HttpOnly session cookie (and X-CSRF-Token + Origin on mutations).
    Returns (user, token_hash, csrf_token).
    """
    settings = request.app.state.settings
    db: Database = request.app.state.db

    raw_token = request.cookies.get(settings.session_cookie_name, "")
    if not raw_token:
        request.state.error_code = "AUTH_REQUIRED"
        raise BackendError(401, "AUTH_REQUIRED", "Sign in required.")

    token_hash = hash_session_token(raw_token)
    now_epoch = int(time.time())

    with db.connection() as conn:
        row = conn.execute(
            """
            SELECT s.token_hash, s.csrf_token, s.expires_at,
                   u.id AS user_id, u.name, u.email, u.created_at
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ?;
            """,
            (token_hash,),
        ).fetchone()

        if row is None or int(row["expires_at"]) <= now_epoch:
            conn.execute("DELETE FROM sessions WHERE token_hash = ?;", (token_hash,))
            request.state.error_code = "AUTH_REQUIRED"
            raise BackendError(401, "AUTH_REQUIRED", "Session expired or invalid.")

    if require_csrf:
        origin = request.headers.get("origin")
        if origin and settings.allowed_origins and origin not in settings.allowed_origins:
            request.state.error_code = "CSRF_FAILED"
            raise BackendError(403, "CSRF_FAILED", "Cross-origin request blocked.")

        provided_csrf = request.headers.get("x-csrf-token", "")
        if not constant_time_equals(str(row["csrf_token"]), provided_csrf):
            request.state.error_code = "CSRF_FAILED"
            raise BackendError(
                403,
                "CSRF_FAILED",
                "Security token mismatch. Refresh and try again.",
            )

    user = UserPublic(
        id=str(row["user_id"]),
        name=str(row["name"]),
        email=str(row["email"]),
        created_at=str(row["created_at"]),
    )
    return user, str(row["token_hash"]), str(row["csrf_token"])


def _compute_item_counts(snapshot: dict[str, Any]) -> tuple[int, int, int]:
    raw_items = snapshot.get("items")
    if not isinstance(raw_items, list):
        return 0, 0, 0

    confirmed = 0
    unclear = 0
    missing = 0
    for item in raw_items:
        if not isinstance(item, dict) or item.get("dismissed") is True:
            continue
        label = item.get("label")
        if label == "confirmed":
            confirmed += 1
        elif label == "unclear":
            unclear += 1
        elif label == "missing":
            missing += 1
    return confirmed, unclear, missing


def _row_to_summary(row: sqlite3.Row) -> ProjectSummary:
    return ProjectSummary(
        id=str(row["id"]),
        name=str(row["name"]),
        client_name=str(row["client_name"]),
        input_source=str(row["input_source"]),
        confirmed_count=int(row["confirmed_count"]),
        unclear_count=int(row["unclear_count"]),
        missing_count=int(row["missing_count"]),
        created_at=str(row["created_at"]),
        updated_at=str(row["updated_at"]),
    )


def _row_to_detail(row: sqlite3.Row) -> ProjectDetail:
    try:
        snapshot = json.loads(str(row["snapshot_json"]))
        if not isinstance(snapshot, dict):
            snapshot = {}
    except json.JSONDecodeError:
        snapshot = {}

    return ProjectDetail(
        id=str(row["id"]),
        name=str(row["name"]),
        client_name=str(row["client_name"]),
        input_source=str(row["input_source"]),
        confirmed_count=int(row["confirmed_count"]),
        unclear_count=int(row["unclear_count"]),
        missing_count=int(row["missing_count"]),
        created_at=str(row["created_at"]),
        updated_at=str(row["updated_at"]),
        original_text=str(row["original_text"]),
        snapshot=snapshot,
    )


def _load_owned_project_row(
    conn: sqlite3.Connection,
    request: Request,
    project_id: str,
    user_id: str,
) -> sqlite3.Row:
    row = conn.execute(
        "SELECT * FROM projects WHERE id = ? AND user_id = ?;",
        (project_id, user_id),
    ).fetchone()
    if row is None:
        request.state.error_code = "PROJECT_NOT_FOUND"
        raise BackendError(404, "PROJECT_NOT_FOUND", "Project could not be found.")
    return row


def _enforce_auth_rate_limits(request: Request, email: str) -> None:
    client_ip = request.client.host if request.client else "unknown"
    ip_limiter: InMemoryRateLimiter = request.app.state.auth_ip_limiter
    acct_limiter: InMemoryRateLimiter = request.app.state.auth_account_limiter
    if not ip_limiter.allow(client_ip) or not acct_limiter.allow(f"acct:{email}"):
        request.state.error_code = "RATE_LIMITED"
        raise BackendError(
            429,
            "RATE_LIMITED",
            "Too many attempts. Please wait a minute before trying again.",
        )


def _create_session_for_user(
    conn: sqlite3.Connection,
    user_id: str,
    ttl_seconds: int,
) -> tuple[str, str]:
    raw_token, token_hash, csrf_token = generate_session_secrets()
    now = utc_now_iso()
    expires_at = int(time.time()) + ttl_seconds
    conn.execute(
        """
        INSERT INTO sessions (token_hash, csrf_token, user_id, created_at, expires_at)
        VALUES (?, ?, ?, ?, ?);
        """,
        (token_hash, csrf_token, user_id, now, expires_at),
    )
    return raw_token, csrf_token


@account_router.post("/auth/register", response_model=AuthResponse, status_code=201)
async def register_account(
    payload: RegisterRequest,
    request: Request,
    response: Response,
) -> AuthResponse:
    _enforce_auth_rate_limits(request, payload.email)

    db: Database = request.app.state.db
    settings = request.app.state.settings
    user_id = uuid.uuid4().hex
    now = utc_now_iso()
    pw_hash = hash_password(payload.password)

    with db.connection() as conn:
        existing = conn.execute(
            "SELECT id FROM users WHERE email = ?;",
            (payload.email,),
        ).fetchone()
        if existing is not None:
            request.state.error_code = "EMAIL_EXISTS"
            raise BackendError(
                409,
                "EMAIL_EXISTS",
                "An account with this email already exists.",
            )

        conn.execute(
            """
            INSERT INTO users (id, name, email, password_hash, created_at)
            VALUES (?, ?, ?, ?, ?);
            """,
            (user_id, payload.name, payload.email, pw_hash, now),
        )
        raw_token, csrf_token = _create_session_for_user(
            conn, user_id, settings.session_ttl_seconds
        )

    _set_session_cookie(response, request, raw_token)
    return AuthResponse(
        user=UserPublic(
            id=user_id,
            name=payload.name,
            email=payload.email,
            created_at=now,
        ),
        csrf_token=csrf_token,
    )


@account_router.post("/auth/login", response_model=AuthResponse)
async def login_account(
    payload: LoginRequest,
    request: Request,
    response: Response,
) -> AuthResponse:
    _enforce_auth_rate_limits(request, payload.email)

    db: Database = request.app.state.db
    settings = request.app.state.settings

    with db.connection() as conn:
        row = conn.execute(
            "SELECT id, name, email, password_hash, created_at FROM users WHERE email = ?;",
            (payload.email,),
        ).fetchone()

        stored_hash = str(row["password_hash"]) if row is not None else None
        if not verify_password(stored_hash, payload.password) or row is None:
            request.state.error_code = "AUTH_FAILED"
            raise BackendError(401, "AUTH_FAILED", GENERIC_LOGIN_ERROR)

        user_id = str(row["id"])
        raw_token, csrf_token = _create_session_for_user(
            conn, user_id, settings.session_ttl_seconds
        )

    _set_session_cookie(response, request, raw_token)
    return AuthResponse(
        user=UserPublic(
            id=user_id,
            name=str(row["name"]),
            email=str(row["email"]),
            created_at=str(row["created_at"]),
        ),
        csrf_token=csrf_token,
    )


@account_router.post("/auth/logout")
async def logout_account(request: Request, response: Response) -> dict[str, bool]:
    _user, token_hash, _csrf = _require_authenticated_session(request, require_csrf=True)
    db: Database = request.app.state.db
    with db.connection() as conn:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?;", (token_hash,))
    _clear_session_cookie(response, request)
    return {"ok": True}


@account_router.get("/auth/me", response_model=AuthResponse)
async def get_current_account(request: Request) -> AuthResponse:
    user, _token_hash, csrf_token = _require_authenticated_session(
        request, require_csrf=False
    )
    return AuthResponse(user=user, csrf_token=csrf_token)


@account_router.delete("/account")
async def delete_account(
    request: Request,
    response: Response,
    payload: DeleteAccountRequest | None = Body(default=None),
) -> dict[str, bool]:
    user, _token_hash, _csrf = _require_authenticated_session(request, require_csrf=True)
    if payload is not None and payload.confirm_email is not None:
        if not constant_time_equals(user.email, normalize_email(payload.confirm_email)):
            request.state.error_code = "INVALID_INPUT"
            raise BackendError(
                422,
                "INVALID_INPUT",
                "Confirmation email does not match your account.",
            )

    db: Database = request.app.state.db
    with db.connection() as conn:
        # Remove dependent messages, projects, sessions, and account atomically.
        conn.execute("DELETE FROM project_messages WHERE user_id = ?;", (user.id,))
        conn.execute("DELETE FROM projects WHERE user_id = ?;", (user.id,))
        conn.execute("DELETE FROM sessions WHERE user_id = ?;", (user.id,))
        conn.execute("DELETE FROM users WHERE id = ?;", (user.id,))

    _clear_session_cookie(response, request)
    return {"deleted": True}


@account_router.get("/projects", response_model=ProjectListResponse)
async def list_projects(
    request: Request,
    q: str = Query(default="", max_length=120),
    sort: str = Query(default="updated"),
) -> ProjectListResponse:
    user, _token_hash, _csrf = _require_authenticated_session(request, require_csrf=False)
    order_sql = SORT_CLAUSES.get(sort, SORT_CLAUSES["updated"])
    search_term = q.strip().lower()

    db: Database = request.app.state.db
    with db.connection() as conn:
        rows = conn.execute(
            f"SELECT * FROM projects WHERE user_id = ? ORDER BY {order_sql};",
            (user.id,),
        ).fetchall()

    summaries = [_row_to_summary(row) for row in rows]
    if search_term:
        summaries = [
            item
            for item in summaries
            if search_term in item.name.lower() or search_term in item.client_name.lower()
        ]
    return ProjectListResponse(projects=summaries)


@account_router.post("/projects", response_model=ProjectResponse, status_code=201)
async def create_project(
    payload: ProjectPayload,
    request: Request,
) -> ProjectResponse:
    user, _token_hash, _csrf = _require_authenticated_session(request, require_csrf=True)
    confirmed, unclear, missing = _compute_item_counts(payload.snapshot)
    project_id = uuid.uuid4().hex
    now = utc_now_iso()
    serialized_snapshot = json.dumps(payload.snapshot)

    db: Database = request.app.state.db
    with db.connection() as conn:
        conn.execute(
            """
            INSERT INTO projects (
                id, user_id, name, client_name, input_source, original_text,
                snapshot_json, confirmed_count, unclear_count, missing_count,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
            """,
            (
                project_id,
                user.id,
                payload.name,
                payload.client_name.strip(),
                payload.input_source.strip(),
                payload.original_text,
                serialized_snapshot,
                confirmed,
                unclear,
                missing,
                now,
                now,
            ),
        )
        created_row = _load_owned_project_row(conn, request, project_id, user.id)

    return ProjectResponse(project=_row_to_detail(created_row))


@account_router.get("/projects/{project_id}", response_model=ProjectResponse)
async def get_project(project_id: str, request: Request) -> ProjectResponse:
    user, _token_hash, _csrf = _require_authenticated_session(request, require_csrf=False)
    db: Database = request.app.state.db
    with db.connection() as conn:
        row = _load_owned_project_row(conn, request, project_id, user.id)
    return ProjectResponse(project=_row_to_detail(row))


@account_router.put("/projects/{project_id}", response_model=ProjectResponse)
async def update_project(
    project_id: str,
    payload: ProjectPayload,
    request: Request,
) -> ProjectResponse:
    user, _token_hash, _csrf = _require_authenticated_session(request, require_csrf=True)
    confirmed, unclear, missing = _compute_item_counts(payload.snapshot)
    now = utc_now_iso()
    serialized_snapshot = json.dumps(payload.snapshot)

    db: Database = request.app.state.db
    with db.connection() as conn:
        _load_owned_project_row(conn, request, project_id, user.id)
        conn.execute(
            """
            UPDATE projects
            SET name = ?, client_name = ?, input_source = ?, original_text = ?,
                snapshot_json = ?, confirmed_count = ?, unclear_count = ?,
                missing_count = ?, updated_at = ?
            WHERE id = ? AND user_id = ?;
            """,
            (
                payload.name,
                payload.client_name.strip(),
                payload.input_source.strip(),
                payload.original_text,
                serialized_snapshot,
                confirmed,
                unclear,
                missing,
                now,
                project_id,
                user.id,
            ),
        )
        updated_row = _load_owned_project_row(conn, request, project_id, user.id)

    return ProjectResponse(project=_row_to_detail(updated_row))


@account_router.delete("/projects/{project_id}")
async def delete_project(project_id: str, request: Request) -> dict[str, bool]:
    user, _token_hash, _csrf = _require_authenticated_session(request, require_csrf=True)
    db: Database = request.app.state.db
    with db.connection() as conn:
        _load_owned_project_row(conn, request, project_id, user.id)
        conn.execute(
            "DELETE FROM project_messages WHERE project_id = ? AND user_id = ?;",
            (project_id, user.id),
        )
        conn.execute(
            "DELETE FROM projects WHERE id = ? AND user_id = ?;",
            (project_id, user.id),
        )
    return {"deleted": True}


@account_router.get("/projects/{project_id}/messages", response_model=ProjectMessagesResponse)
async def list_project_messages(
    project_id: str,
    request: Request,
) -> ProjectMessagesResponse:
    user, _token_hash, _csrf = _require_authenticated_session(request, require_csrf=False)
    db: Database = request.app.state.db
    with db.connection() as conn:
        _load_owned_project_row(conn, request, project_id, user.id)
        rows = conn.execute(
            """
            SELECT * FROM project_messages
            WHERE project_id = ? AND user_id = ?
            ORDER BY seq ASC, created_at ASC;
            """,
            (project_id, user.id),
        ).fetchall()

    messages: list[ProjectMessageOut] = []
    for row in rows:
        try:
            raw_props = json.loads(str(row["proposals_json"]))
            valid_props, _ = (
                validate_proposal_list(raw_props)
                if isinstance(raw_props, list)
                else ([], 0)
            )
        except json.JSONDecodeError:
            valid_props = []
        messages.append(
            ProjectMessageOut(
                id=str(row["id"]),
                project_id=str(row["project_id"]),
                role="assistant" if row["role"] == "assistant" else "user",
                text=str(row["text"]),
                proposals=valid_props[:MAX_CHAT_PROPOSALS],
                seq=int(row["seq"]),
                created_at=str(row["created_at"]),
            )
        )
    return ProjectMessagesResponse(messages=messages)


@account_router.post(
    "/projects/{project_id}/messages",
    response_model=ProjectMessageOut,
    status_code=201,
)
async def create_project_message(
    project_id: str,
    payload: ProjectMessageCreate,
    request: Request,
) -> ProjectMessageOut:
    user, _token_hash, _csrf = _require_authenticated_session(request, require_csrf=True)
    db: Database = request.app.state.db
    msg_id = uuid.uuid4().hex
    now = utc_now_iso()
    proposals_list: list[ProposalRaw] = list(payload.proposals)[:MAX_CHAT_PROPOSALS]
    proposals_json = json.dumps([p.model_dump() for p in proposals_list])

    with db.connection() as conn:
        _load_owned_project_row(conn, request, project_id, user.id)
        if payload.seq is None:
            max_row = conn.execute(
                """
                SELECT COALESCE(MAX(seq), 0) AS max_seq
                FROM project_messages
                WHERE project_id = ? AND user_id = ?;
                """,
                (project_id, user.id),
            ).fetchone()
            next_seq = int(max_row["max_seq"]) + 1 if max_row else 1
        else:
            next_seq = payload.seq

        conn.execute(
            """
            INSERT INTO project_messages (
                id, project_id, user_id, role, text, proposals_json, seq, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);
            """,
            (
                msg_id,
                project_id,
                user.id,
                payload.role,
                payload.text,
                proposals_json,
                next_seq,
                now,
            ),
        )
        conn.execute(
            "UPDATE projects SET updated_at = ? WHERE id = ? AND user_id = ?;",
            (now, project_id, user.id),
        )

    return ProjectMessageOut(
        id=msg_id,
        project_id=project_id,
        role=payload.role,
        text=payload.text,
        proposals=proposals_list,
        seq=next_seq,
        created_at=now,
    )
