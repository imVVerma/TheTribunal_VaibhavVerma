"""Case Library, Case Builder, duplication, and deterministic validation service."""

import uuid

from fastapi import HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.dependencies.auth import require_owner
from app.models.entities import AuditEvent, CaseRecord, TribunalSession, User
from app.schemas.case import (
    AdvocateProfile,
    AdvocateProfileSet,
    AdvocateSide,
    CaseCreateRequest,
    CaseRecordOut,
    CaseType,
    CaseUpdateRequest,
    CaseValidationReport,
    ClaimItem,
    DeliberationQuestion,
    EvidenceBoundary,
    FactItem,
)
from app.services.data_loader import get_advocate_profile_set


DEFAULT_ADVOCATE_OUTPUT_REQUIREMENTS = {
    "position": "One sentence stating whether the action was justified and why.",
    "argument": "Three points, each backed by facts from the charge sheet.",
    "strongest_point_against": "State it fairly, then answer it.",
    "doubt": "Name one unclear fact or 'what if' that could change the outcome.",
    "closing": "120 words or fewer. Argue your side and leave the verdict to the judges.",
}


def resolve_advocate_profile_set(record: CaseRecord) -> AdvocateProfileSet | None:
    """Return case-specific custom advocates if stored, otherwise the named profile set."""
    if record.custom_advocates:
        advocates = [AdvocateProfile.model_validate(item) for item in record.custom_advocates]
        return AdvocateProfileSet(
            profile_set_id=f"custom-{record.case_code.lower()}",
            case_id=record.case_code,
            version=record.version,
            output_requirements=DEFAULT_ADVOCATE_OUTPUT_REQUIREMENTS,
            advocates=advocates,
        )
    return get_advocate_profile_set(record.advocate_profile_set)


def to_case_out(record: CaseRecord) -> CaseRecordOut:
    """Convert a CaseRecord ORM row to a typed CaseRecordOut schema."""
    return CaseRecordOut(
        id=record.id,
        case_id=record.case_code,
        version=record.version,
        case_type=CaseType(record.case_type),
        title=record.title,
        category=record.category,
        summary=record.summary,
        source=record.source,
        decision_maker=record.decision_maker,
        subject_deceased=record.subject_deceased,
        central_question=record.central_question,
        charge_or_action=record.charge_or_action,
        background=record.background,
        allowed_verdicts=list(record.allowed_verdicts),
        type_of_judgment=record.type_of_judgment,
        note_to_judges=record.note_to_judges,
        agreed_facts=[FactItem.model_validate(f) for f in record.agreed_facts],
        disputed_claims=[ClaimItem.model_validate(c) for c in record.disputed_claims],
        evidence_boundary=EvidenceBoundary.model_validate(record.evidence_boundary),
        deliberation_questions=[
            DeliberationQuestion.model_validate(q) for q in record.deliberation_questions
        ],
        source_references=list(record.source_references),
        advocate_profile_set=record.advocate_profile_set,
        custom_advocates=(
            [AdvocateProfile.model_validate(a) for a in record.custom_advocates]
            if record.custom_advocates
            else None
        ),
        judge_profile_set=record.judge_profile_set,
        owner_user_id=record.owner_user_id,
        source_case_id=record.source_case_id,
        is_confirmed=record.is_confirmed,
        created_at=record.created_at,
        updated_at=record.updated_at,
    )


def find_case_by_identifier(db: Session, case_identifier: str) -> CaseRecord | None:
    """Look up a case by either its database UUID or human-readable case_code."""
    return db.scalar(
        select(CaseRecord).where(
            or_(CaseRecord.id == case_identifier, CaseRecord.case_code == case_identifier)
        )
    )


def get_readable_case(
    db: Session, case_identifier: str, current_user: User | None
) -> CaseRecord:
    """Return a case if prepared (public) or owned by current_user."""
    record = find_case_by_identifier(db, case_identifier)
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Case '{case_identifier}' not found.",
        )
    if record.case_type == CaseType.PREPARED.value:
        return record
    if current_user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to access private cases.",
        )
    require_owner(record.owner_user_id, current_user)
    return record


def list_accessible_cases(db: Session, current_user: User | None) -> list[CaseRecord]:
    """List prepared cases plus the authenticated user's own custom/copied cases."""
    if current_user is None:
        stmt = (
            select(CaseRecord)
            .where(CaseRecord.case_type == CaseType.PREPARED.value)
            .order_by(CaseRecord.created_at.asc())
        )
    else:
        stmt = (
            select(CaseRecord)
            .where(
                or_(
                    CaseRecord.case_type == CaseType.PREPARED.value,
                    CaseRecord.owner_user_id == current_user.id,
                )
            )
            .order_by(CaseRecord.created_at.asc())
        )
    return list(db.scalars(stmt).all())


def _generate_case_code(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8].upper()}"


def _bump_minor_version(version: str) -> str:
    parts = version.split(".")
    if len(parts) == 2 and parts[0].isdigit() and parts[1].isdigit():
        return f"{parts[0]}.{int(parts[1]) + 1}"
    return f"{version}.1"


def create_user_case(db: Session, current_user: User, payload: CaseCreateRequest) -> CaseRecord:
    """Create a private user-authored case (starts unconfirmed until validated)."""
    record = CaseRecord(
        case_code=_generate_case_code("USR"),
        owner_user_id=current_user.id,
        source_case_id=None,
        case_type=CaseType.USER_CREATED.value,
        version="1.0",
        title=payload.title.strip(),
        category=payload.category.strip(),
        summary=payload.summary.strip(),
        source=payload.source.strip(),
        decision_maker=payload.decision_maker.strip(),
        subject_deceased=payload.subject_deceased.strip() if payload.subject_deceased else None,
        central_question=payload.central_question.strip(),
        charge_or_action=payload.charge_or_action.strip(),
        background=payload.background.strip(),
        allowed_verdicts=["JUSTIFIED", "NOT JUSTIFIED"],
        type_of_judgment=payload.type_of_judgment.strip(),
        note_to_judges=payload.note_to_judges.strip(),
        agreed_facts=[f.model_dump() for f in payload.agreed_facts],
        disputed_claims=[c.model_dump() for c in payload.disputed_claims],
        evidence_boundary=payload.evidence_boundary.model_dump(),
        deliberation_questions=[q.model_dump() for q in payload.deliberation_questions],
        source_references=[r.strip() for r in payload.source_references if r.strip()],
        advocate_profile_set="generic_advocates",
        custom_advocates=(
            [a.model_dump(mode="json") for a in payload.custom_advocates]
            if payload.custom_advocates
            else None
        ),
        judge_profile_set="default_judges",
        is_confirmed=False,
    )
    db.add(record)
    db.flush()
    db.add(
        AuditEvent(
            user_id=current_user.id,
            event_type="case_created",
            actor=current_user.id,
            details={"case_id": record.case_code, "case_type": record.case_type},
        )
    )
    db.commit()
    db.refresh(record)
    return record


def update_user_case(
    db: Session,
    current_user: User,
    case_identifier: str,
    payload: CaseUpdateRequest,
) -> CaseRecord:
    """Update a user-owned case; forbids mutating prepared canonical cases."""
    record = find_case_by_identifier(db, case_identifier)
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Case '{case_identifier}' not found.",
        )
    if record.case_type == CaseType.PREPARED.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Prepared cases cannot be modified directly. Duplicate the case to customize a copy.",
        )
    require_owner(record.owner_user_id, current_user)

    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        return record

    for field, value in updates.items():
        if field == "agreed_facts":
            record.agreed_facts = [FactItem.model_validate(f).model_dump() for f in value]
        elif field == "disputed_claims":
            record.disputed_claims = [ClaimItem.model_validate(c).model_dump() for c in value]
        elif field == "evidence_boundary":
            record.evidence_boundary = EvidenceBoundary.model_validate(value).model_dump()
        elif field == "deliberation_questions":
            record.deliberation_questions = [
                DeliberationQuestion.model_validate(q).model_dump() for q in value
            ]
        elif field == "source_references":
            record.source_references = [str(r).strip() for r in value if str(r).strip()]
        elif field == "custom_advocates":
            record.custom_advocates = (
                [AdvocateProfile.model_validate(a).model_dump(mode="json") for a in value]
                if value is not None
                else None
            )
        elif isinstance(value, str):
            setattr(record, field, value.strip())
        else:
            setattr(record, field, value)

    if record.is_confirmed:
        record.version = _bump_minor_version(record.version)
    record.is_confirmed = False

    db.add(
        AuditEvent(
            user_id=current_user.id,
            event_type="case_updated",
            actor=current_user.id,
            details={"case_id": record.case_code, "updated_fields": sorted(updates.keys())},
        )
    )
    db.commit()
    db.refresh(record)
    return record


def duplicate_case_for_user(
    db: Session, current_user: User, case_identifier: str
) -> CaseRecord:
    """Create an editable CUSTOMIZED_COPY owned by current_user without altering the original."""
    source_record = get_readable_case(db, case_identifier, current_user)

    copy_record = CaseRecord(
        case_code=_generate_case_code("CPY"),
        owner_user_id=current_user.id,
        source_case_id=source_record.id,
        case_type=CaseType.CUSTOMIZED_COPY.value,
        version="1.0",
        title=f"{source_record.title} (Custom Copy)",
        category=source_record.category,
        summary=source_record.summary,
        source=source_record.source,
        decision_maker=source_record.decision_maker,
        subject_deceased=source_record.subject_deceased,
        central_question=source_record.central_question,
        charge_or_action=source_record.charge_or_action,
        background=source_record.background,
        allowed_verdicts=list(source_record.allowed_verdicts),
        type_of_judgment=source_record.type_of_judgment,
        note_to_judges=source_record.note_to_judges,
        agreed_facts=list(source_record.agreed_facts),
        disputed_claims=list(source_record.disputed_claims),
        evidence_boundary=dict(source_record.evidence_boundary),
        deliberation_questions=list(source_record.deliberation_questions),
        source_references=list(source_record.source_references),
        advocate_profile_set=source_record.advocate_profile_set,
        custom_advocates=list(source_record.custom_advocates) if source_record.custom_advocates else None,
        judge_profile_set=source_record.judge_profile_set,
        is_confirmed=False,
    )
    db.add(copy_record)
    db.flush()
    db.add(
        AuditEvent(
            user_id=current_user.id,
            event_type="case_duplicated",
            actor=current_user.id,
            details={
                "source_case_id": source_record.case_code,
                "new_case_id": copy_record.case_code,
            },
        )
    )
    db.commit()
    db.refresh(copy_record)
    return copy_record


def validate_case_record(
    db: Session,
    current_user: User,
    case_identifier: str,
    confirm: bool,
) -> CaseValidationReport:
    """Run deterministic structural checks on a charge sheet and optionally confirm it."""
    record = get_readable_case(db, case_identifier, current_user)
    errors: list[str] = []
    warnings: list[str] = []

    if len(record.central_question.strip()) < 15:
        errors.append("Central question is too short to frame deliberation clearly.")
    if "?" not in record.central_question:
        warnings.append("Central question does not contain a question mark; verify it reads as a clear decision prompt.")

    if not record.agreed_facts:
        errors.append("At least one agreed fact is required.")

    fact_texts = {str(f.get("text", "")).strip().lower() for f in record.agreed_facts}
    claim_texts = {str(c.get("text", "")).strip().lower() for c in record.disputed_claims}
    overlap = fact_texts & claim_texts
    if overlap:
        errors.append("Agreed facts and disputed claims must remain distinct (identical entries found in both).")

    if not record.disputed_claims:
        warnings.append("No disputed claims listed; consider adding contested interpretations for advocates to test.")

    boundary = record.evidence_boundary or {}
    if not boundary.get("allowed_sources"):
        errors.append("Evidence boundary must specify at least one allowed source.")
    if not boundary.get("exclusions"):
        errors.append("Evidence boundary must specify at least one explicit exclusion.")

    if not record.deliberation_questions:
        errors.append("At least one deliberation question is required.")

    if record.custom_advocates is not None:
        if len(record.custom_advocates) != 4:
            errors.append("Exactly four advocate profiles are required.")
        else:
            parsed_advs = [AdvocateProfile.model_validate(a) for a in record.custom_advocates]
            defense_count = sum(1 for a in parsed_advs if a.side == AdvocateSide.DEFENSE)
            prosecution_count = sum(1 for a in parsed_advs if a.side == AdvocateSide.PROSECUTION)
            if defense_count != 2 or prosecution_count != 2:
                errors.append(
                    "Four advocate profiles must include two Defense and two Prosecution perspectives."
                )

    valid = len(errors) == 0

    if valid and confirm and record.case_type != CaseType.PREPARED.value:
        require_owner(record.owner_user_id, current_user)
        record.is_confirmed = True
        db.add(
            AuditEvent(
                user_id=current_user.id,
                event_type="case_confirmed",
                actor=current_user.id,
                details={"case_id": record.case_code, "version": record.version},
            )
        )
        db.commit()
        db.refresh(record)

    return CaseValidationReport(
        case_id=record.case_code,
        valid=valid,
        is_confirmed=record.is_confirmed if valid else False,
        errors=errors,
        warnings=warnings,
    )


def delete_user_case(
    db: Session,
    current_user: User,
    case_identifier: str,
) -> dict[str, str]:
    """Delete a user-owned draft or customized copy. Base prepared cases are protected."""
    record = find_case_by_identifier(db, case_identifier)
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Case '{case_identifier}' not found.",
        )
    if record.case_type == CaseType.PREPARED.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Prepared base cases cannot be deleted.",
        )
    require_owner(record.owner_user_id, current_user)

    linked_sessions = db.scalar(
        select(func.count(TribunalSession.id)).where(TribunalSession.case_id == record.id)
    )
    if linked_sessions and linked_sessions > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Cannot delete '{record.case_code}' because it has {linked_sessions} "
                f"deliberation session(s) attached. Audit history is preserved."
            ),
        )

    case_code = record.case_code
    db.delete(record)
    db.add(
        AuditEvent(
            user_id=current_user.id,
            event_type="case_deleted",
            actor=current_user.id,
            details={"case_id": case_code, "case_type": record.case_type},
        )
    )
    db.commit()
    return {"message": f"Deleted case {case_code}.", "case_id": case_code}
