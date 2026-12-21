"""Pydantic schemas for cases, role profiles, and validated agent outputs."""

from datetime import datetime
from enum import Enum
from typing import Literal
from pydantic import BaseModel, Field, field_validator


class CaseType(str, Enum):
    """Origin category of a Tribunal case."""

    PREPARED = "PREPARED"
    USER_CREATED = "USER_CREATED"
    CUSTOMIZED_COPY = "CUSTOMIZED_COPY"


class AdvocateSide(str, Enum):
    """Adversarial side assigned to an advocate profile."""

    DEFENSE = "DEFENSE"
    PROSECUTION = "PROSECUTION"


class JudgeVerdict(str, Enum):
    """Permitted verdicts for AI judge rulings (UNDECIDED is forbidden)."""

    JUSTIFIED = "JUSTIFIED"
    NOT_JUSTIFIED = "NOT JUSTIFIED"


class HumanVerdict(str, Enum):
    """Permitted verdicts for the human user's personal judgment."""

    JUSTIFIED = "JUSTIFIED"
    NOT_JUSTIFIED = "NOT JUSTIFIED"
    UNDECIDED = "UNDECIDED"


class FactItem(BaseModel):
    """An agreed factual statement treated as established for the case."""

    id: str = Field(..., min_length=1, max_length=64)
    text: str = Field(..., min_length=5, max_length=2000)


class ClaimItem(BaseModel):
    """A disputed or contested claim that advocates may challenge."""

    id: str = Field(..., min_length=1, max_length=64)
    topic: str = Field(..., min_length=2, max_length=200)
    text: str = Field(..., min_length=5, max_length=2000)


class EvidenceBoundary(BaseModel):
    """Explicitly allowed evidence sources, exclusions, and rules."""

    allowed_sources: list[str] = Field(..., min_length=1, max_length=30)
    exclusions: list[str] = Field(..., min_length=1, max_length=30)
    rules_for_using_evidence: list[str] = Field(default_factory=list, max_length=30)

    @field_validator("allowed_sources", "exclusions", "rules_for_using_evidence")
    @classmethod
    def check_non_empty_items(cls, items: list[str]) -> list[str]:
        cleaned = [item.strip() for item in items if item.strip()]
        if len(cleaned) != len(items):
            raise ValueError("Evidence boundary items must not be blank.")
        return cleaned


class DeliberationQuestion(BaseModel):
    """Structured open question for advocates and judges to weigh."""

    topic: str = Field(..., min_length=2, max_length=150)
    question: str = Field(..., min_length=5, max_length=1000)


class ChargeSheet(BaseModel):
    """Normalized charge sheet shared across prepared and custom cases."""

    case_id: str = Field(..., min_length=2, max_length=64)
    version: str = Field(..., min_length=1, max_length=32)
    case_type: CaseType
    title: str = Field(..., min_length=3, max_length=250)
    category: str = Field(default="General", min_length=2, max_length=150)
    summary: str = Field(..., min_length=10, max_length=2000)
    source: str = Field(..., min_length=3, max_length=500)
    decision_maker: str = Field(..., min_length=2, max_length=200)
    subject_deceased: str | None = Field(default=None, max_length=200)
    central_question: str = Field(..., min_length=10, max_length=1500)
    charge_or_action: str = Field(..., min_length=10, max_length=3000)
    background: str = Field(..., min_length=10, max_length=5000)
    allowed_verdicts: list[Literal["JUSTIFIED", "NOT JUSTIFIED"]] = Field(
        default_factory=lambda: ["JUSTIFIED", "NOT JUSTIFIED"]
    )
    type_of_judgment: str = Field(..., min_length=5, max_length=1000)
    note_to_judges: str = Field(default="", max_length=1500)
    agreed_facts: list[FactItem] = Field(..., min_length=1, max_length=50)
    disputed_claims: list[ClaimItem] = Field(default_factory=list, max_length=50)
    evidence_boundary: EvidenceBoundary
    deliberation_questions: list[DeliberationQuestion] = Field(..., min_length=1, max_length=20)
    source_references: list[str] = Field(default_factory=list, max_length=30)
    advocate_profile_set: str = Field(..., min_length=2, max_length=100)
    judge_profile_set: str = Field(..., min_length=2, max_length=100)


class AdvocateProfile(BaseModel):
    """Case-specific persona and instructions for one advocate role."""

    role_key: str = Field(..., min_length=2, max_length=64)
    display_name: str = Field(..., min_length=2, max_length=150)
    side: AdvocateSide
    subtitle: str = Field(..., min_length=2, max_length=250)
    task: str = Field(..., min_length=5, max_length=1500)
    background: str = Field(..., min_length=5, max_length=2500)
    values: list[str] = Field(..., min_length=1, max_length=20)
    key_evidence_to_stress: list[str] = Field(..., min_length=1, max_length=20)
    how_to_argue: str = Field(..., min_length=5, max_length=2500)
    must_admit: list[str] = Field(..., min_length=1, max_length=20)
    blind_spots: list[str] = Field(..., min_length=1, max_length=20)
    tone: str = Field(..., min_length=3, max_length=1000)
    must_not: list[str] = Field(..., min_length=1, max_length=20)


class AdvocateProfileSet(BaseModel):
    """Collection of four advocate profiles bound to a case."""

    profile_set_id: str = Field(..., min_length=2, max_length=100)
    case_id: str = Field(..., min_length=2, max_length=64)
    version: str = Field(..., min_length=1, max_length=32)
    output_requirements: dict[str, str]
    advocates: list[AdvocateProfile] = Field(..., min_length=4, max_length=4)


class JudgeBook(BaseModel):
    """Reference text summary informing a judge's analytical lens."""

    title: str = Field(..., min_length=2, max_length=250)
    takeaway: str = Field(..., min_length=5, max_length=1500)


class JudgeProfile(BaseModel):
    """Philosophical lens profile and constraints for one independent judge."""

    role_key: str = Field(..., min_length=2, max_length=64)
    display_name: str = Field(..., min_length=2, max_length=150)
    thinker_basis: str = Field(..., min_length=2, max_length=150)
    main_focus: str = Field(..., min_length=5, max_length=1500)
    books: list[JudgeBook] = Field(..., min_length=1, max_length=10)
    questions: list[str] = Field(..., min_length=1, max_length=20)
    what_matters_most: str = Field(..., min_length=5, max_length=1500)
    limits: list[str] = Field(..., min_length=1, max_length=20)
    ruling_instructions: str = Field(..., min_length=5, max_length=1000)


class JudgeProfileSet(BaseModel):
    """Collection of three independent judge profiles."""

    profile_set_id: str = Field(..., min_length=2, max_length=100)
    version: str = Field(..., min_length=1, max_length=32)
    disclaimer: str = Field(..., min_length=5, max_length=1000)
    output_requirements: dict[str, str]
    judges: list[JudgeProfile] = Field(..., min_length=3, max_length=3)


class AdvocateOutput(BaseModel):
    """Validated structured output required from each advocate call."""

    position: str = Field(..., min_length=5, max_length=1000)
    argument: list[str] = Field(..., min_length=3, max_length=3)
    strongest_point_against: str = Field(..., min_length=5, max_length=1500)
    strongest_point_answer: str = Field(..., min_length=5, max_length=1500)
    doubt: str = Field(..., min_length=5, max_length=1000)
    closing: str = Field(..., min_length=5, max_length=2000)

    @field_validator("argument")
    @classmethod
    def check_argument_points(cls, points: list[str]) -> list[str]:
        cleaned = [p.strip() for p in points if p.strip()]
        if len(cleaned) != 3:
            raise ValueError("Advocate output must contain exactly three non-empty argument points.")
        return cleaned

    @field_validator("closing")
    @classmethod
    def check_closing_word_limit(cls, value: str) -> str:
        words = value.strip().split()
        if not words:
            raise ValueError("Closing statement must not be empty.")
        if len(words) > 120:
            raise ValueError(f"Closing statement must be 120 words or fewer (got {len(words)}).")
        return value.strip()


class JudgeOutput(BaseModel):
    """Validated structured output required from each independent judge call."""

    verdict: JudgeVerdict
    main_principle: str = Field(..., min_length=5, max_length=1000)
    reasons: list[str] = Field(..., min_length=2, max_length=10)
    strongest_objection: str = Field(..., min_length=5, max_length=1500)
    strongest_objection_answer: str = Field(..., min_length=5, max_length=1500)
    doubt: str = Field(..., min_length=5, max_length=1000)

    @field_validator("reasons")
    @classmethod
    def check_reasons(cls, items: list[str]) -> list[str]:
        cleaned = [item.strip() for item in items if item.strip()]
        if len(cleaned) < 2:
            raise ValueError("Judge output must include at least two non-empty reasons.")
        return cleaned


class CaseCreateRequest(BaseModel):
    """Guided Case Builder creation payload for user-authored cases."""

    title: str = Field(..., min_length=3, max_length=250)
    category: str = Field(default="Custom Case", min_length=2, max_length=150)
    summary: str = Field(..., min_length=10, max_length=2000)
    source: str = Field(default="User-submitted framing", min_length=3, max_length=500)
    decision_maker: str = Field(..., min_length=2, max_length=200)
    subject_deceased: str | None = Field(default=None, max_length=200)
    central_question: str = Field(..., min_length=10, max_length=1500)
    charge_or_action: str = Field(..., min_length=10, max_length=3000)
    background: str = Field(..., min_length=10, max_length=5000)
    type_of_judgment: str = Field(
        default="Evaluate whether the decision was justified in moral and political terms based on the submitted charge sheet.",
        min_length=5,
        max_length=1000,
    )
    note_to_judges: str = Field(default="", max_length=1500)
    agreed_facts: list[FactItem] = Field(..., min_length=1, max_length=50)
    disputed_claims: list[ClaimItem] = Field(default_factory=list, max_length=50)
    evidence_boundary: EvidenceBoundary
    deliberation_questions: list[DeliberationQuestion] = Field(..., min_length=1, max_length=20)
    source_references: list[str] = Field(default_factory=list, max_length=30)
    custom_advocates: list[AdvocateProfile] | None = Field(default=None, min_length=4, max_length=4)


class CaseUpdateRequest(BaseModel):
    """Partial update payload for user-created or customized cases."""

    title: str | None = Field(default=None, min_length=3, max_length=250)
    category: str | None = Field(default=None, min_length=2, max_length=150)
    summary: str | None = Field(default=None, min_length=10, max_length=2000)
    source: str | None = Field(default=None, min_length=3, max_length=500)
    decision_maker: str | None = Field(default=None, min_length=2, max_length=200)
    subject_deceased: str | None = Field(default=None, max_length=200)
    central_question: str | None = Field(default=None, min_length=10, max_length=1500)
    charge_or_action: str | None = Field(default=None, min_length=10, max_length=3000)
    background: str | None = Field(default=None, min_length=10, max_length=5000)
    type_of_judgment: str | None = Field(default=None, min_length=5, max_length=1000)
    note_to_judges: str | None = Field(default=None, max_length=1500)
    agreed_facts: list[FactItem] | None = Field(default=None, min_length=1, max_length=50)
    disputed_claims: list[ClaimItem] | None = Field(default=None, max_length=50)
    evidence_boundary: EvidenceBoundary | None = None
    deliberation_questions: list[DeliberationQuestion] | None = Field(default=None, min_length=1, max_length=20)
    source_references: list[str] | None = Field(default=None, max_length=30)
    custom_advocates: list[AdvocateProfile] | None = Field(default=None, min_length=4, max_length=4)


class CaseValidateRequest(BaseModel):
    """Optional confirmation flag when validating a charge sheet."""

    confirm: bool = True


class CaseValidationReport(BaseModel):
    """Result of deterministic charge-sheet validation."""

    case_id: str
    valid: bool
    is_confirmed: bool
    errors: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    disclaimer: str = (
        "Structural validation confirms completeness only; it does not independently verify "
        "the factual truth of user-submitted claims."
    )


class CaseRecordOut(ChargeSheet):
    """Full database-backed charge sheet response."""

    id: str
    owner_user_id: str | None = None
    source_case_id: str | None = None
    custom_advocates: list[AdvocateProfile] | None = None
    is_confirmed: bool
    created_at: datetime | None = None
    updated_at: datetime | None = None


class ClarifyingQuestion(BaseModel):
    """Follow-up prompt surfaced by the preparatory Case Structuring Assistant."""

    id: str
    question: str
    hint: str = ""
    options: list[str] = Field(default_factory=list)


class StructureStatus(str, Enum):
    """Completeness outcome from a single Case Structuring call."""

    READY = "READY"
    NEEDS_MORE_INFORMATION = "NEEDS_MORE_INFORMATION"
    INVALID_INPUT = "INVALID_INPUT"


class CaseStructureRequest(BaseModel):
    """One-call natural-language input sent to the Case Structuring Assistant."""

    description: str = Field(..., min_length=1, max_length=6000)
    decision: str = Field(default="", max_length=1000)
    additional_context: str = Field(default="", max_length=3000)
    answers: dict[str, str] = Field(default_factory=dict)


class CaseStructureDraft(BaseModel):
    """AI-assisted editable draft mapped directly to the canonical ChargeSheet shape."""

    title: str
    category: str
    summary: str
    decision_maker: str
    central_question: str
    charge_or_action: str
    background: str
    agreed_facts: list[FactItem]
    disputed_claims: list[ClaimItem]
    evidence_boundary: EvidenceBoundary
    deliberation_questions: list[DeliberationQuestion]
    source_references: list[str] = Field(default_factory=list)
    advocates: list[AdvocateProfile] = Field(..., min_length=4, max_length=4)


class CaseStructureResponse(BaseModel):
    """Completeness assessment, optional questions, and draft returned from one call."""

    status: StructureStatus = StructureStatus.READY
    is_mock: bool = True
    provider: str = "mock"
    assistant_note: str
    missing_reason: str = ""
    clarifying_questions: list[ClarifyingQuestion] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    draft: CaseStructureDraft | None = None

