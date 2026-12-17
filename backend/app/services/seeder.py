"""Seed version-controlled prepared cases into the database idempotently."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.entities import CaseRecord
from app.services.data_loader import list_prepared_cases


def seed_prepared_cases(db: Session) -> int:
    """Insert any missing prepared cases from data/cases into the cases table."""
    inserted = 0
    for case in list_prepared_cases():
        existing = db.scalar(select(CaseRecord).where(CaseRecord.case_code == case.case_id))
        if existing is not None:
            continue
        record = CaseRecord(
            case_code=case.case_id,
            owner_user_id=None,
            source_case_id=None,
            case_type=case.case_type.value,
            version=case.version,
            title=case.title,
            category=case.category,
            summary=case.summary,
            source=case.source,
            decision_maker=case.decision_maker,
            subject_deceased=case.subject_deceased,
            central_question=case.central_question,
            charge_or_action=case.charge_or_action,
            background=case.background,
            allowed_verdicts=list(case.allowed_verdicts),
            type_of_judgment=case.type_of_judgment,
            note_to_judges=case.note_to_judges,
            agreed_facts=[f.model_dump() for f in case.agreed_facts],
            disputed_claims=[c.model_dump() for c in case.disputed_claims],
            evidence_boundary=case.evidence_boundary.model_dump(),
            deliberation_questions=[q.model_dump() for q in case.deliberation_questions],
            source_references=list(case.source_references),
            advocate_profile_set=case.advocate_profile_set,
            judge_profile_set=case.judge_profile_set,
            is_confirmed=True,
        )
        db.add(record)
        inserted += 1
    if inserted:
        db.commit()
    return inserted
