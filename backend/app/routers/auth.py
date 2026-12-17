"""Authentication endpoints (register, login, logout, current user)."""

from datetime import datetime, timedelta, timezone
import hmac

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.dependencies.auth import SESSION_COOKIE_NAME, get_current_user
from app.models.entities import AuditEvent, User, UserSession
from app.schemas.auth import AuthResponse, LoginRequest, RegisterRequest, UserPublic
from app.services.security import (
    generate_session_token,
    hash_password,
    hash_session_token,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])

SESSION_TTL_HOURS = 24 * 7


def _set_session_cookie(response: Response, raw_token: str) -> None:
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=raw_token,
        httponly=True,
        samesite="lax",
        secure=settings.app_env == "production",
        max_age=SESSION_TTL_HOURS * 3600,
        path="/",
    )


def _create_user_session(db: Session, user_id: str) -> str:
    raw_token = generate_session_token()
    session = UserSession(
        user_id=user_id,
        token_hash=hash_session_token(raw_token),
        expires_at=datetime.now(timezone.utc) + timedelta(hours=SESSION_TTL_HOURS),
    )
    db.add(session)
    return raw_token


def _to_public_user(user: User) -> UserPublic:
    return UserPublic(
        id=user.id,
        email=user.email,
        display_name=user.display_name,
        created_at=user.created_at,
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthResponse:
    """Register a new user account and start an HTTP-only session."""
    if settings.invite_code:
        supplied = (payload.invite_code or "").strip()
        if not hmac.compare_digest(supplied, settings.invite_code):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Valid invite code is required to register.",
            )

    existing = db.scalar(select(User).where(User.email == payload.email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        email=payload.email,
        display_name=payload.display_name,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.flush()

    raw_token = _create_user_session(db, user.id)
    db.add(
        AuditEvent(
            user_id=user.id,
            event_type="user_registered",
            actor=user.id,
            details={"email": user.email},
        )
    )
    db.commit()
    db.refresh(user)

    _set_session_cookie(response, raw_token)
    return AuthResponse(user=_to_public_user(user), message="Account registered.")


@router.post("/login", response_model=AuthResponse)
def login(
    payload: LoginRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> AuthResponse:
    """Authenticate an existing user and issue an HTTP-only session cookie."""
    user = db.scalar(select(User).where(User.email == payload.email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is disabled.",
        )

    raw_token = _create_user_session(db, user.id)
    db.add(
        AuditEvent(
            user_id=user.id,
            event_type="user_logged_in",
            actor=user.id,
            details={},
        )
    )
    db.commit()

    _set_session_cookie(response, raw_token)
    return AuthResponse(user=_to_public_user(user), message="Logged in.")


@router.post("/logout")
def logout(
    response: Response,
    db: Session = Depends(get_db),
    session_token: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> dict[str, str]:
    """Invalidate the current session cookie and delete its server-side session record."""
    if session_token:
        token_hash = hash_session_token(session_token)
        existing = db.scalar(select(UserSession).where(UserSession.token_hash == token_hash))
        if existing is not None:
            db.delete(existing)
            db.commit()

    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    return {"message": "Logged out."}


@router.get("/me", response_model=UserPublic)
def get_me(current_user: User = Depends(get_current_user)) -> UserPublic:
    """Return the authenticated user's profile."""
    return _to_public_user(current_user)
