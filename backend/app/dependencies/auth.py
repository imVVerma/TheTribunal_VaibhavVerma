"""Authentication and ownership enforcement dependencies."""

from datetime import datetime, timezone

from fastapi import Cookie, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.entities import User, UserSession
from app.services.security import hash_session_token

SESSION_COOKIE_NAME = "tribunal_session"


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def get_current_user(
    db: Session = Depends(get_db),
    session_token: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> User:
    """Resolve and validate the authenticated user from the HTTP-only session cookie."""
    if not session_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    token_hash = hash_session_token(session_token)
    user_session = db.scalar(select(UserSession).where(UserSession.token_hash == token_hash))
    if user_session is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session.",
        )

    now = datetime.now(timezone.utc)
    if _ensure_utc(user_session.expires_at) <= now:
        db.delete(user_session)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please log in again.",
        )

    user = db.get(User, user_session.user_id)
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Account is inactive or unavailable.",
        )
    return user


def get_optional_current_user(
    db: Session = Depends(get_db),
    session_token: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> User | None:
    """Resolve authenticated user if a valid cookie is present, else return None."""
    if not session_token:
        return None
    token_hash = hash_session_token(session_token)
    user_session = db.scalar(select(UserSession).where(UserSession.token_hash == token_hash))
    if user_session is None:
        return None
    if _ensure_utc(user_session.expires_at) <= datetime.now(timezone.utc):
        return None
    user = db.get(User, user_session.user_id)
    if user is None or not user.is_active:
        return None
    return user


def require_owner(owner_user_id: str | None, current_user: User) -> None:
    """Enforce backend ownership for private user resources."""
    if owner_user_id is None or owner_user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to access this resource.",
        )
