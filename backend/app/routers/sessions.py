"""Private session listing and ownership-checked retrieval endpoints."""

from datetime import datetime
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.dependencies.auth import get_current_user, require_owner
from app.models.entities import TribunalSession, User

router = APIRouter(prefix="/api/sessions", tags=["sessions"])


class SessionSummary(BaseModel):
    """Summary of a user's Tribunal session."""

    id: str
    case_id: str
    case_version: str
    mode: str
    status: str
    created_at: datetime


@router.get("", response_model=list[SessionSummary])
def list_my_sessions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SessionSummary]:
    """Return only Tribunal sessions owned by the authenticated user."""
    rows = db.scalars(
        select(TribunalSession)
        .where(TribunalSession.owner_user_id == current_user.id)
        .order_by(TribunalSession.created_at.desc())
    ).all()
    return [
        SessionSummary(
            id=row.id,
            case_id=row.case_id,
            case_version=row.case_version,
            mode=row.mode,
            status=row.status,
            created_at=row.created_at,
        )
        for row in rows
    ]


@router.get("/{session_id}", response_model=SessionSummary)
def get_session_summary(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SessionSummary:
    """Retrieve one Tribunal session after verifying backend ownership."""
    row = db.get(TribunalSession, session_id)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    require_owner(row.owner_user_id, current_user)
    return SessionSummary(
        id=row.id,
        case_id=row.case_id,
        case_version=row.case_version,
        mode=row.mode,
        status=row.status,
        created_at=row.created_at,
    )
