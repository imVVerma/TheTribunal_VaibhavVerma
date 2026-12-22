"""Pydantic schemas for models, Tribunal sessions, orchestration runs, judgments, and audit."""

from datetime import datetime
from enum import Enum
from typing import Any
from pydantic import BaseModel, Field

from app.schemas.case import HumanVerdict


ROLE_KEYS_ORDERED = [
    "advocate_1",
    "advocate_2",
    "advocate_3",
    "advocate_4",
    "judge_1",
    "judge_2",
    "judge_3",
]

ADVOCATE_ROLE_KEYS = ["advocate_1", "advocate_2", "advocate_3", "advocate_4"]
JUDGE_ROLE_KEYS = ["judge_1", "judge_2", "judge_3"]


class CourtroomMode(str, Enum):
    """Explicitly supported courtroom model-assignment modes."""

    MULTI_MODEL_ROOM = "MULTI_MODEL_ROOM"
    SINGLE_MODEL_COURTROOM = "SINGLE_MODEL_COURTROOM"


class SessionStatus(str, Enum):
    """Session-level deliberation lifecycle states."""

    DRAFT = "DRAFT"
    READY = "READY"
    RUNNING_ADVOCATES = "RUNNING_ADVOCATES"
    BLOCKED_ADVOCATES = "BLOCKED_ADVOCATES"
    RUNNING_JUDGES = "RUNNING_JUDGES"
    PARTIAL = "PARTIAL"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    CANCELLED = "CANCELLED"


class RoleRunStatus(str, Enum):
    """Per-role and per-attempt execution states."""

    PENDING = "PENDING"
    RUNNING = "RUNNING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    INVALID_OUTPUT = "INVALID_OUTPUT"


class ModelCatalogueEntry(BaseModel):
    """Server-controlled model entry."""

    id: str
    provider: str
    model_name: str
    display_name: str
    is_mock: bool = False
    available: bool = True
    notes: str = ""


class ModelCatalogueOut(BaseModel):
    """Server model catalogue plus Multi-Model Room availability status."""

    models: list[ModelCatalogueEntry]
    multi_model_room_available: bool
    multi_model_room_reason: str


class SessionCreateRequest(BaseModel):
    """Request to create a Tribunal session with an explicit mode and model assignments."""

    case_id: str = Field(..., min_length=2, max_length=64)
    mode: CourtroomMode
    model_assignments: dict[str, str] | None = None
    single_model_id: str | None = Field(default=None, max_length=150)


class HumanJudgmentRequest(BaseModel):
    """User's own final judgment recorded separately from AI outputs."""

    verdict: HumanVerdict
    reasoning: str = Field(default="", max_length=5000)


class HumanJudgmentOut(BaseModel):
    """Stored personal judgment record."""

    id: str
    session_id: str
    verdict: HumanVerdict
    reasoning: str
    created_at: datetime
    updated_at: datetime


class AgentAttemptSummaryOut(BaseModel):
    """Safe summary of one execution attempt (never exposes secrets)."""

    id: str
    attempt_number: int
    provider: str
    model_id: str
    prompt_version: str
    profile_version: str
    schema_version: str
    status: RoleRunStatus
    parsed_output: dict[str, Any] | None = None
    validation_errors: list[str] | None = None
    error_category: str | None = None
    error_message: str | None = None
    input_tokens: int | None = None
    output_tokens: int | None = None
    cost_usd: float | None = None
    latency_ms: int | None = None
    started_at: datetime
    finished_at: datetime | None = None


class AgentRunOut(BaseModel):
    """Current role state plus latest validated output (or safe failure details)."""

    id: str
    role_key: str
    role_type: str
    display_name: str
    assigned_model: str
    status: RoleRunStatus
    latest_attempt_number: int
    output: dict[str, Any] | None = None
    validation_errors: list[str] | None = None
    error_category: str | None = None
    error_message: str | None = None
    input_tokens: int | None = None
    output_tokens: int | None = None
    cost_usd: float | None = None
    latency_ms: int | None = None


class SessionSummary(BaseModel):
    """Summary of a user's Tribunal session."""

    id: str
    case_id: str
    case_code: str = ""
    case_title: str = ""
    case_version: str
    mode: str
    status: str
    human_verdict: str | None = None
    created_at: datetime


class SessionDetailOut(BaseModel):
    """Full inspectable state for a Tribunal session."""

    id: str
    case_id: str
    case_code: str = ""
    case_title: str = ""
    case_version: str
    case_snapshot: dict[str, Any]
    mode: str
    model_assignments: dict[str, str]
    status: str
    agent_runs: list[AgentRunOut] = Field(default_factory=list)
    human_judgment: HumanJudgmentOut | None = None
    created_at: datetime
    updated_at: datetime


class AuditEventOut(BaseModel):
    """Safe audit event entry."""

    id: str
    event_type: str
    actor: str
    details: dict[str, Any]
    created_at: datetime


class UsageTotalsOut(BaseModel):
    """Aggregated usage totals for a session, tracking unavailable fields explicitly."""

    total_attempts: int
    total_input_tokens: int
    total_output_tokens: int
    total_cost_usd: float
    total_latency_ms: int
    attempts_with_unavailable_usage: int
    attempts_with_unavailable_cost: int


class SessionAuditOut(BaseModel):
    """Complete inspectable audit trail for a Tribunal session."""

    session_id: str
    case_code: str
    case_version: str
    mode: str
    status: str
    model_assignments: dict[str, str]
    runs_with_attempts: list[dict[str, Any]]
    audit_events: list[AuditEventOut]
    usage_totals: UsageTotalsOut
