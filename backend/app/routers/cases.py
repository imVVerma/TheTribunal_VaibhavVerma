"""Case Library, Case Builder CRUD, duplication, and charge-sheet validation routes."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.dependencies.auth import get_current_user, get_optional_current_user
from app.models.entities import User
from app.schemas.case import (
    AdvocateProfileSet,
    CaseCreateRequest,
    CaseRecordOut,
    CaseStructureRequest,
    CaseStructureResponse,
    CaseUpdateRequest,
    CaseValidateRequest,
    CaseValidationReport,
)
from app.services.case_importer import (
    CaseImportRequest,
    CaseImportResponse,
    parse_and_map_case_json,
)
from app.services.case_service import (
    create_user_case,
    delete_user_case,
    duplicate_case_for_user,
    get_readable_case,
    list_accessible_cases,
    resolve_advocate_profile_set,
    to_case_out,
    update_user_case,
    validate_case_record,
)
from app.services.case_structuring import structure_case_from_story

router = APIRouter(prefix="/api/cases", tags=["cases"])


@router.get("", response_model=list[CaseRecordOut])
def list_cases(
    current_user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> list[CaseRecordOut]:
    """List prepared cases and, when logged in, the user's own custom/copied cases."""
    return [to_case_out(row) for row in list_accessible_cases(db, current_user)]


@router.post("", response_model=CaseRecordOut, status_code=status.HTTP_201_CREATED)
def create_case(
    payload: CaseCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CaseRecordOut:
    """Create a new custom charge sheet owned by the authenticated user."""
    return to_case_out(create_user_case(db, current_user, payload))


@router.post("/structure", response_model=CaseStructureResponse)
def structure_case(
    payload: CaseStructureRequest,
    current_user: User = Depends(get_current_user),
) -> CaseStructureResponse:
    """Organize a plain-language case description into an editable draft via the structuring assistant."""
    _ = current_user
    return structure_case_from_story(payload)


@router.post("/import", response_model=CaseImportResponse)
def import_case(
    payload: CaseImportRequest,
    current_user: User = Depends(get_current_user),
) -> CaseImportResponse:
    """Deterministically parse, validate, and map imported case JSON (zero LLM calls)."""
    _ = current_user
    return parse_and_map_case_json(payload.raw_json)


@router.get("/{case_id}", response_model=CaseRecordOut)
def get_case(
    case_id: str,
    current_user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> CaseRecordOut:
    """Retrieve a prepared case or an owned custom/copied case."""
    return to_case_out(get_readable_case(db, case_id, current_user))


@router.patch("/{case_id}", response_model=CaseRecordOut)
def update_case(
    case_id: str,
    payload: CaseUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CaseRecordOut:
    """Update a user-created or customized case (prepared cases are immutable)."""
    return to_case_out(update_user_case(db, current_user, case_id, payload))


@router.post("/{case_id}/duplicate", response_model=CaseRecordOut, status_code=status.HTTP_201_CREATED)
def duplicate_case(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CaseRecordOut:
    """Clone a prepared or owned case into an editable custom copy."""
    return to_case_out(duplicate_case_for_user(db, current_user, case_id))


@router.post("/{case_id}/validate", response_model=CaseValidationReport)
def validate_case(
    case_id: str,
    payload: CaseValidateRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CaseValidationReport:
    """Validate structural completeness and optionally confirm the charge sheet."""
    confirm = payload.confirm if payload is not None else True
    return validate_case_record(db, current_user, case_id, confirm=confirm)


@router.delete("/{case_id}")
def delete_case(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    """Delete a user-owned draft or customized copy (prepared base cases are protected)."""
    return delete_user_case(db, current_user, case_id)


@router.get("/{case_id}/advocates", response_model=AdvocateProfileSet)
def get_case_advocates(
    case_id: str,
    current_user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> AdvocateProfileSet:
    """Retrieve the four advocate profiles configured for this case."""
    record = get_readable_case(db, case_id, current_user)
    profiles = resolve_advocate_profile_set(record)
    if profiles is None:
        raise HTTPException(status_code=404, detail="Advocate profile set not found.")
    return profiles
