import logging
from pathlib import Path
import sys
from typing import Any
from fastapi.testclient import TestClient

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.config import Settings  # noqa: E402
from app.main import create_app  # noqa: E402
from app.security import hash_session_token  # noqa: E402


def make_level3_settings(
    *,
    db_path: str = ":memory:",
    secure_cookie: bool = True,
    auth_rate_limit: int = 30,
) -> Settings:
    return Settings(
        gemini_api_key="test-fake-key",
        gemini_model="test-gemini-model",
        allowed_origins=["https://testserver", "http://localhost:5173"],
        ai_timeout_seconds=15.0,
        rate_limit_per_minute=30,
        database_path=db_path,
        session_cookie_secure=secure_cookie,
        session_ttl_seconds=3600,
        auth_rate_limit_per_minute=auth_rate_limit,
    )


def _extract_set_cookie(headers: Any) -> str:
    # FastAPI / Starlette may fold Set-Cookie headers.
    if hasattr(headers, "get_list"):
        values = headers.get_list("set-cookie")
        if values:
            return "; ".join(values)
    return str(headers.get("set-cookie", ""))


def test_register_hashes_password_sets_secure_cookie_and_enforces_min_length(tmp_path) -> None:
    db_file = str(tmp_path / "accounts.sqlite3")
    app = create_app(settings=make_level3_settings(db_path=db_file, secure_cookie=True))
    client = TestClient(app, base_url="https://testserver")

    # Under 10 chars rejected cleanly.
    r_short = client.post(
        "/api/auth/register",
        json={"name": "Aman", "email": "aman@example.com", "password": "short9ch"},
    )
    assert r_short.status_code == 422
    assert r_short.json()["error"]["code"] == "INVALID_INPUT"
    assert "short9ch" not in r_short.text

    secret_pw = "CorrectHorseBattery10!"
    r_ok = client.post(
        "/api/auth/register",
        json={"name": "Aman", "email": "Aman@Example.com", "password": secret_pw},
    )
    assert r_ok.status_code == 201
    body = r_ok.json()
    assert body["user"]["email"] == "aman@example.com"
    assert body["user"]["name"] == "Aman"
    assert body["csrf_token"]

    set_cookie_hdr = _extract_set_cookie(r_ok.headers).lower()
    assert "httponly" in set_cookie_hdr
    assert "samesite=lax" in set_cookie_hdr
    assert "secure" in set_cookie_hdr

    raw_cookie = client.cookies.get("briefready_session")
    assert raw_cookie

    # Password in DB must be Argon2id hashed; session table must hold hash, never raw cookie token.
    with app.state.db.connection() as conn:
        user_row = conn.execute(
            "SELECT password_hash FROM users WHERE email = ?;",
            ("aman@example.com",),
        ).fetchone()
        assert user_row is not None
        assert str(user_row["password_hash"]).startswith("$argon2id$")
        assert secret_pw not in str(user_row["password_hash"])

        sess_row = conn.execute(
            "SELECT token_hash FROM sessions WHERE user_id = ?;",
            (body["user"]["id"],),
        ).fetchone()
        assert sess_row is not None
        assert sess_row["token_hash"] == hash_session_token(raw_cookie)
        assert sess_row["token_hash"] != raw_cookie

    # Duplicate registration fails cleanly.
    r_dup = client.post(
        "/api/auth/register",
        json={"name": "Aman 2", "email": "aman@example.com", "password": secret_pw},
    )
    assert r_dup.status_code == 409
    assert r_dup.json()["error"]["code"] == "EMAIL_EXISTS"


def test_login_generic_error_csrf_logout_and_env_secure_flag() -> None:
    app = create_app(settings=make_level3_settings(secure_cookie=False))
    client = TestClient(app, base_url="http://localhost:5173")

    r_reg = client.post(
        "/api/auth/register",
        json={"name": "Priya", "email": "priya@example.com", "password": "StrongPassword!123"},
    )
    assert r_reg.status_code == 201
    assert "secure" not in _extract_set_cookie(r_reg.headers).lower()
    csrf = r_reg.json()["csrf_token"]

    # Mutating route without X-CSRF-Token rejected with 403.
    r_no_csrf = client.post("/api/auth/logout")
    assert r_no_csrf.status_code == 403
    assert r_no_csrf.json()["error"]["code"] == "CSRF_FAILED"

    # Foreign Origin blocked cleanly even with valid CSRF token.
    r_bad_origin = client.post(
        "/api/auth/logout",
        headers={"X-CSRF-Token": csrf, "Origin": "https://evil.example.org"},
    )
    assert r_bad_origin.status_code == 403
    assert r_bad_origin.json()["error"]["code"] == "CSRF_FAILED"

    # Valid logout destroys session.
    r_logout = client.post("/api/auth/logout", headers={"X-CSRF-Token": csrf})
    assert r_logout.status_code == 200
    assert client.get("/api/auth/me").status_code == 401

    # Both wrong password and unknown email emit exact identical generic error.
    r_wrong_pw = client.post(
        "/api/auth/login",
        json={"email": "priya@example.com", "password": "WrongPassword!999"},
    )
    r_unknown_email = client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "StrongPassword!123"},
    )
    assert r_wrong_pw.status_code == 401
    assert r_unknown_email.status_code == 401
    assert r_wrong_pw.json() == r_unknown_email.json()
    assert r_wrong_pw.json()["error"]["message"] == "Email or password is incorrect."


def test_login_and_register_rate_limits() -> None:
    app = create_app(settings=make_level3_settings(auth_rate_limit=2, secure_cookie=False))
    client = TestClient(app, base_url="http://localhost:5173")

    r1 = client.post(
        "/api/auth/login",
        json={"email": "a@example.com", "password": "WrongPassword1"},
    )
    r2 = client.post(
        "/api/auth/login",
        json={"email": "b@example.com", "password": "WrongPassword1"},
    )
    r3 = client.post(
        "/api/auth/login",
        json={"email": "c@example.com", "password": "WrongPassword1"},
    )
    assert r1.status_code == 401
    assert r2.status_code == 401
    assert r3.status_code == 429
    assert r3.json()["error"]["code"] == "RATE_LIMITED"

    # Per-account rate limit on register cleanly blocks repeated attempts for one email too.
    reg_app = create_app(settings=make_level3_settings(auth_rate_limit=1, secure_cookie=False))
    reg_client = TestClient(reg_app, base_url="http://localhost:5173")
    r_first = reg_client.post(
        "/api/auth/register",
        json={"name": "One", "email": "limit@example.com", "password": "ValidPassword10!"},
    )
    assert r_first.status_code == 201
    r_second = reg_client.post(
        "/api/auth/register",
        json={"name": "Two", "email": "other@example.com", "password": "ValidPassword10!"},
    )
    assert r_second.status_code == 429
    assert r_second.json()["error"]["code"] == "RATE_LIMITED"


def test_authorisation_isolation_and_cascade_account_deletion() -> None:
    app = create_app(settings=make_level3_settings(secure_cookie=True))
    client_a = TestClient(app, base_url="https://testserver")
    client_b = TestClient(app, base_url="https://testserver")

    reg_a = client_a.post(
        "/api/auth/register",
        json={"name": "User A", "email": "usera@example.com", "password": "UserAPassword123!"},
    )
    reg_b = client_b.post(
        "/api/auth/register",
        json={"name": "User B", "email": "userb@example.com", "password": "UserBPassword123!"},
    )
    assert reg_a.status_code == 201 and reg_b.status_code == 201
    csrf_a = reg_a.json()["csrf_token"]
    csrf_b = reg_b.json()["csrf_token"]
    user_a_id = reg_a.json()["user"]["id"]
    user_b_id = reg_b.json()["user"]["id"]

    # User A creates a project and a saved chat message.
    proj_a_res = client_a.post(
        "/api/projects",
        headers={"X-CSRF-Token": csrf_a},
        json={
            "name": "Bakery Website",
            "client_name": "Rohan",
            "input_source": "Email",
            "original_text": "We need a 5 page bakery website.",
            "snapshot": {
                "items": [
                    {"id": "I1", "label": "confirmed", "dismissed": False},
                    {"id": "I2", "label": "unclear", "dismissed": False},
                    {"id": "I3", "label": "missing", "dismissed": False},
                    {"id": "I4", "label": "confirmed", "dismissed": True},
                ]
            },
        },
    )
    assert proj_a_res.status_code == 201
    proj_a = proj_a_res.json()["project"]
    proj_a_id = proj_a["id"]
    assert proj_a["confirmed_count"] == 1
    assert proj_a["unclear_count"] == 1
    assert proj_a["missing_count"] == 1

    msg_a = client_a.post(
        f"/api/projects/{proj_a_id}/messages",
        headers={"X-CSRF-Token": csrf_a},
        json={"role": "user", "text": "What is still missing?", "proposals": []},
    )
    assert msg_a.status_code == 201
    assert len(client_a.get(f"/api/projects/{proj_a_id}/messages").json()["messages"]) == 1

    # Search, sort, and PUT update work cleanly on User A's project.
    assert len(client_a.get("/api/projects?q=bakery&sort=name").json()["projects"]) == 1
    assert len(client_a.get("/api/projects?q=nonexistent").json()["projects"]) == 0
    upd_a = client_a.put(
        f"/api/projects/{proj_a_id}",
        headers={"X-CSRF-Token": csrf_a},
        json={
            "name": "Bakery Updated",
            "client_name": "Rohan",
            "input_source": "Email",
            "original_text": "We need a 6 page bakery website.",
            "snapshot": {"items": [{"id": "I1", "label": "confirmed", "dismissed": False}]},
        },
    )
    assert upd_a.status_code == 200
    assert upd_a.json()["project"]["confirmed_count"] == 1
    assert upd_a.json()["project"]["unclear_count"] == 0

    # User B creates their own project to confirm cascade deletion of A never touches B.
    proj_b_res = client_b.post(
        "/api/projects",
        headers={"X-CSRF-Token": csrf_b},
        json={
            "name": "User B Studio",
            "client_name": "Maya",
            "input_source": "WhatsApp",
            "original_text": "Need a portfolio site.",
            "snapshot": {"items": []},
        },
    )
    assert proj_b_res.status_code == 201
    proj_b_id = proj_b_res.json()["project"]["id"]

    # User B CANNOT list, read, update, delete, or read/post messages on User A's project.
    assert [p["id"] for p in client_b.get("/api/projects").json()["projects"]] == [proj_b_id]
    assert client_b.get(f"/api/projects/{proj_a_id}").status_code == 404
    assert (
        client_b.put(
            f"/api/projects/{proj_a_id}",
            headers={"X-CSRF-Token": csrf_b},
            json={
                "name": "Hijacked",
                "client_name": "",
                "input_source": "",
                "original_text": "Hijacked text",
                "snapshot": {"items": []},
            },
        ).status_code
        == 404
    )
    assert client_b.delete(f"/api/projects/{proj_a_id}", headers={"X-CSRF-Token": csrf_b}).status_code == 404
    assert client_b.get(f"/api/projects/{proj_a_id}/messages").status_code == 404
    assert (
        client_b.post(
            f"/api/projects/{proj_a_id}/messages",
            headers={"X-CSRF-Token": csrf_b},
            json={"role": "user", "text": "Snooping", "proposals": []},
        ).status_code
        == 404
    )

    # Wrong typed email confirmation rejects deletion cleanly.
    r_bad_del = client_a.request(
        "DELETE",
        "/api/account",
        headers={"X-CSRF-Token": csrf_a},
        json={"confirm_email": "wrong@example.com"},
    )
    assert r_bad_del.status_code == 422

    # Valid account deletion cascades to User A's projects, messages, sessions, and user record.
    r_del = client_a.request(
        "DELETE",
        "/api/account",
        headers={"X-CSRF-Token": csrf_a},
        json={"confirm_email": "usera@example.com"},
    )
    assert r_del.status_code == 200
    assert r_del.json() == {"deleted": True}
    assert client_a.get("/api/auth/me").status_code == 401

    with app.state.db.connection() as conn:
        assert conn.execute("SELECT COUNT(*) FROM users WHERE id = ?;", (user_a_id,)).fetchone()[0] == 0
        assert conn.execute("SELECT COUNT(*) FROM sessions WHERE user_id = ?;", (user_a_id,)).fetchone()[0] == 0
        assert conn.execute("SELECT COUNT(*) FROM projects WHERE user_id = ?;", (user_a_id,)).fetchone()[0] == 0
        assert (
            conn.execute(
                "SELECT COUNT(*) FROM project_messages WHERE user_id = ?;", (user_a_id,)
            ).fetchone()[0]
            == 0
        )
        # User B remains completely intact.
        assert conn.execute("SELECT COUNT(*) FROM users WHERE id = ?;", (user_b_id,)).fetchone()[0] == 1
        assert conn.execute("SELECT COUNT(*) FROM projects WHERE id = ?;", (proj_b_id,)).fetchone()[0] == 1


def test_auth_and_project_logs_and_errors_omit_sensitive_data(caplog) -> None:
    secret_pw = "UltraSecretPassword!777"
    sentinel_client = "CONFIDENTIAL_PROJECT_TEXT_9988"
    sentinel_msg = "CONFIDENTIAL_CHAT_MSG_9989"

    app = create_app(settings=make_level3_settings(secure_cookie=True))
    client = TestClient(app, base_url="https://testserver")

    with caplog.at_level(logging.INFO):
        reg = client.post(
            "/api/auth/register",
            json={"name": "Ravi", "email": "ravi@example.com", "password": secret_pw},
        )
        assert reg.status_code == 201
        csrf = reg.json()["csrf_token"]

        proj = client.post(
            "/api/projects",
            headers={"X-CSRF-Token": csrf},
            json={
                "name": "Secret Site",
                "client_name": "Client X",
                "input_source": "Call notes",
                "original_text": sentinel_client,
                "snapshot": {"items": []},
            },
        )
        assert proj.status_code == 201
        pid = proj.json()["project"]["id"]

        msg = client.post(
            f"/api/projects/{pid}/messages",
            headers={"X-CSRF-Token": csrf},
            json={"role": "user", "text": sentinel_msg, "proposals": []},
        )
        assert msg.status_code == 201

        bad_login = client.post(
            "/api/auth/login",
            json={"email": "ravi@example.com", "password": secret_pw + "wrong"},
        )
        assert bad_login.status_code == 401
        assert secret_pw not in bad_login.text

        bad_proj = client.post(
            "/api/projects",
            headers={"X-CSRF-Token": csrf},
            json={
                "name": "",
                "original_text": sentinel_client + " " + ("z" * 20001),
                "snapshot": {},
            },
        )
        assert bad_proj.status_code == 422
        assert sentinel_client not in bad_proj.text

    for sensitive in (secret_pw, sentinel_client, sentinel_msg, "ravi@example.com"):
        assert sensitive not in caplog.text
