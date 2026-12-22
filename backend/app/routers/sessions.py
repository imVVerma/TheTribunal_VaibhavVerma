"""Tribunal session lifecycle, orchestration, retry, human judgment, and audit routes."""

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.dependencies.auth import get_current_user
from app.models.entities import HumanJudgment, TribunalSession, User
from app.schemas.session import (
    HumanJudgmentOut,
    HumanJudgmentRequest,
    SessionAuditOut,
    SessionCreateRequest,
    SessionDetailOut,
    SessionSummary,
)
from app.services.orchestrator import (
    ProviderResolver,
    build_session_summary,
    create_tribunal_session,
    delete_tribunal_session,
    get_session_audit,
    get_session_detail,
    record_human_judgment,
    retry_role_execution,
    start_tribunal_session,
)
from app.services.providers import resolve_provider_adapter

router = APIRouter(prefix="/api/sessions", tags=["sessions"])


def get_provider_resolver() -> ProviderResolver:
    """FastAPI dependency returning the provider resolver (overridable in tests)."""
    return resolve_provider_adapter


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
    if not rows:
        return []
    session_ids = [r.id for r in rows]
    judgments = db.scalars(
        select(HumanJudgment).where(HumanJudgment.session_id.in_(session_ids))
    ).all()
    verdict_by_session = {j.session_id: j.verdict for j in judgments}
    return [build_session_summary(row, verdict_by_session.get(row.id)) for row in rows]


@router.post("", response_model=SessionDetailOut, status_code=status.HTTP_201_CREATED)
def create_session(
    payload: SessionCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SessionDetailOut:
    """Create a new Tribunal deliberation session after validating mode and case."""
    session = create_tribunal_session(db, current_user, payload)
    return get_session_detail(db, current_user, session.id)


@router.get("/{session_id}", response_model=SessionDetailOut)
def get_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SessionDetailOut:
    """Retrieve one Tribunal session after verifying backend ownership."""
    return get_session_detail(db, current_user, session_id)


@router.post("/{session_id}/start", response_model=SessionDetailOut)
def start_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    provider_resolver: ProviderResolver = Depends(get_provider_resolver),
) -> SessionDetailOut:
    """Run the 4 advocates, enforce the validation barrier, and run the 3 judges."""
    start_tribunal_session(db, current_user, session_id, provider_resolver=provider_resolver)
    return get_session_detail(db, current_user, session_id)


@router.post("/{session_id}/agents/{role_key}/retry", response_model=SessionDetailOut)
def retry_agent(
    session_id: str,
    role_key: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    provider_resolver: ProviderResolver = Depends(get_provider_resolver),
) -> SessionDetailOut:
    """Retry a failed or invalid role as a new attempt preserving prior history."""
    retry_role_execution(
        db, current_user, session_id, role_key, provider_resolver=provider_resolver
    )
    return get_session_detail(db, current_user, session_id)


@router.post("/{session_id}/judgment", response_model=HumanJudgmentOut)
def save_human_judgment(
    session_id: str,
    payload: HumanJudgmentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> HumanJudgmentOut:
    """Record or update the human user's personal judgment separately from AI rulings."""
    return record_human_judgment(db, current_user, session_id, payload)


@router.get("/{session_id}/audit", response_model=SessionAuditOut)
def get_audit_trail(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SessionAuditOut:
    """Retrieve the full attempt history, audit events, and usage totals for a session."""
    return get_session_audit(db, current_user, session_id)


@router.delete("/{session_id}")
def delete_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Delete an owned Tribunal session."""
    return delete_tribunal_session(db, current_user, session_id)
