"""
Password hashing (Argon2id), opaque cookie token hashing, and constant-time CSRF verification.
"""

import hashlib
import hmac
import secrets
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

_HASHER = PasswordHasher()
_DUMMY_HASH = _HASHER.hash("briefready-constant-time-dummy-password")


def hash_password(password: str) -> str:
    """Hash a password using Argon2id with random per-user salt."""
    return _HASHER.hash(password)


def verify_password(password_hash: str | None, candidate_password: str) -> bool:
    """
    Verify candidate password against an Argon2id hash.
    Runs a dummy verification when no stored hash exists to reduce timing side-channels.
    """
    target_hash = password_hash or _DUMMY_HASH
    try:
        verified = _HASHER.verify(target_hash, candidate_password)
        return bool(password_hash and verified)
    except (VerifyMismatchError, InvalidHashError):
        return False


def generate_session_secrets() -> tuple[str, str, str]:
    """
    Returns (raw_session_token, hashed_session_token, csrf_token).
    Only the SHA-256 hash is stored in SQLite; raw_session_token lives solely in the HttpOnly cookie.
    """
    raw_token = secrets.token_urlsafe(32)
    token_hash = hash_session_token(raw_token)
    csrf_token = secrets.token_urlsafe(24)
    return raw_token, token_hash, csrf_token


def hash_session_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def constant_time_equals(expected: str, provided: str) -> bool:
    if not expected or not provided:
        return False
    return hmac.compare_digest(expected.encode("utf-8"), provided.encode("utf-8"))
