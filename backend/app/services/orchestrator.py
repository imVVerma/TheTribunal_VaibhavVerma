"""7-role Tribunal deliberation orchestrator with strict isolation and validation barriers.

Concurrency note (2026-12-22):
    In the 14-run Latin-Square benchmark (`audit-champaklal-benchmark.md`), sequential
    execution caused Multi-Model wall time (54.9-67.5s) to equal the sum of all 7 HTTP
    calls. Because the 4 advocates are strictly isolated from one another and the 3 judges
    are strictly isolated from one another, `_execute_stage_parallel()` runs pending role
    HTTP calls concurrently within each stage via `ThreadPoolExecutor` while keeping:
      - zero SQLAlchemy `Session` access inside worker threads (all DB writes and validation
        stay on the main thread in deterministic role order), and
      - the mandatory advocate validation barrier between Phase 1 and Phase 2 intact.
"""

from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
from typing import Any

from fastapi import HTTPException, status
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.dependencies.auth import require_owner
from app.models.entities import (
    AgentRun,
    AgentRunAttempt,
    AuditEvent,
    HumanJudgment,
    TribunalSession,
    UsageRecord,
    User,
)
from app.schemas.case import AdvocateOutput, AdvocateProfile, JudgeOutput
from app.schemas.session import (
    ADVOCATE_ROLE_KEYS,
    JUDGE_ROLE_KEYS,
    ROLE_KEYS_ORDERED,
    AgentAttemptSummaryOut,
    AgentRunOut,
    AuditEventOut,
    HumanJudgmentOut,
    HumanJudgmentRequest,
    ModelCatalogueEntry,
    RoleRunStatus,
    SessionAuditOut,
    SessionCreateRequest,
    SessionDetailOut,
    SessionStatus,
    SessionSummary,
    UsageTotalsOut,
)
from app.services.case_service import get_readable_case, to_case_out
from app.services.data_loader import get_advocate_profile_set, get_judge_profile_set
from app.services.model_catalogue import (
    get_server_model_catalogue,
    validate_and_resolve_assignments,
)
from app.services.prompts import (
    ADVOCATE_SCHEMA_VERSION,
    JUDGE_SCHEMA_VERSION,
    PROMPT_VERSION as CURRENT_PROMPT_VERSION,
    build_advocate_prompt,
    build_judge_prompt,
)
from app.services.providers import (
    ProviderAdapter,
    ProviderCallRequest,
    ProviderExecutionError,
    resolve_provider_adapter,
)

ProviderResolver = Callable[[str], ProviderAdapter]


def _strip_json_fences(raw_text: str) -> str:
    text = raw_text.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text


def _load_role_maps(case_snapshot: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any], str, str]:
    judge_set_id = case_snapshot.get("judge_profile_set", "default_judges")
    judge_set = get_judge_profile_set(judge_set_id)
    if judge_set is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Configured judge profile set could not be loaded.",
        )

    custom_advs = case_snapshot.get("custom_advocates")
    if custom_advs and len(custom_advs) == 4:
        adv_profiles = [AdvocateProfile.model_validate(item) for item in custom_advs]
        adv_map = {a.role_key: a for a in adv_profiles}
        adv_version = str(case_snapshot.get("version", "1.0"))
    else:
        adv_set_id = case_snapshot.get("advocate_profile_set", "generic_advocates")
        adv_set = get_advocate_profile_set(adv_set_id)
        if adv_set is None:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Configured advocate profile set could not be loaded.",
            )
        adv_map = {a.role_key: a for a in adv_set.advocates}
        adv_version = adv_set.version

    judge_map = {j.role_key: j for j in judge_set.judges}
    return adv_map, judge_map, adv_version, judge_set.version


def create_tribunal_session(
    db: Session,
    current_user: User,
    payload: SessionCreateRequest,
    catalogue: list[ModelCatalogueEntry] | None = None,
) -> TribunalSession:
    """Create a READY Tribunal session with snapshotted case and model assignments."""
    user_session_count = db.scalar(
        select(func.count(TribunalSession.id)).where(
            TribunalSession.owner_user_id == current_user.id
        )
    )
    if (user_session_count or 0) >= settings.max_sessions_per_user:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Per-user session limit ({settings.max_sessions_per_user}) reached.",
        )

    case_record = get_readable_case(db, payload.case_id, current_user)
    if not case_record.is_confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Charge sheet must be validated and confirmed before starting a session.",
        )

    assignments = validate_and_resolve_assignments(
        mode=payload.mode,
        model_assignments=payload.model_assignments,
        single_model_id=payload.single_model_id,
        catalogue=catalogue,
    )

    case_snapshot = to_case_out(case_record).model_dump(mode="json")
    adv_map, judge_map, _, _ = _load_role_maps(case_snapshot)

    session = TribunalSession(
        owner_user_id=current_user.id,
        case_id=case_record.id,
        case_version=case_record.version,
        case_snapshot=case_snapshot,
        mode=payload.mode.value,
        model_assignments=assignments,
        status=SessionStatus.READY.value,
    )
    db.add(session)
    db.flush()

    for role_key in ROLE_KEYS_ORDERED:
        if role_key in adv_map:
            role_type = "ADVOCATE"
            display_name = adv_map[role_key].display_name
        else:
            role_type = "JUDGE"
            display_name = judge_map[role_key].display_name

        db.add(
            AgentRun(
                session_id=session.id,
                role_key=role_key,
                role_type=role_type,
                display_name=display_name,
                assigned_model=assignments[role_key],
                status=RoleRunStatus.PENDING.value,
                latest_attempt_number=0,
            )
        )

    db.add(
        AuditEvent(
            session_id=session.id,
            user_id=current_user.id,
            event_type="session_created",
            actor=current_user.id,
            details={
                "case_code": case_record.case_code,
                "case_version": case_record.version,
                "mode": payload.mode.value,
                "model_assignments": assignments,
            },
        )
    )
    db.commit()
    db.refresh(session)
    return session


def _provider_from_model_id(model_id: str) -> str:
    if "/" in model_id:
        return model_id.split("/", 1)[0]
    return "unknown"


def _prepare_role_attempt(
    db: Session,
    session: TribunalSession,
    run: AgentRun,
    validated_advocates: list[dict[str, Any]] | None,
) -> tuple[AgentRunAttempt, ProviderCallRequest]:
    """Prepare DB attempt record and pure-data ProviderCallRequest on the main thread."""
    adv_map, judge_map, adv_version, judge_version = _load_role_maps(session.case_snapshot)

    if run.role_type == "ADVOCATE":
        profile = adv_map[run.role_key]
        system_prompt, user_prompt = build_advocate_prompt(session.case_snapshot, profile)
        profile_version = adv_version
        schema_version = ADVOCATE_SCHEMA_VERSION
        profile_summary = {
            "role_key": profile.role_key,
            "display_name": profile.display_name,
            "side": profile.side.value,
        }
    else:
        if validated_advocates is None or len(validated_advocates) != 4:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Judges cannot run until all four advocates have validated outputs.",
            )
        profile = judge_map[run.role_key]
        system_prompt, user_prompt = build_judge_prompt(
            session.case_snapshot, profile, validated_advocates
        )
        profile_version = judge_version
        schema_version = JUDGE_SCHEMA_VERSION
        profile_summary = {
            "role_key": profile.role_key,
            "display_name": profile.display_name,
            "thinker_basis": profile.thinker_basis,
        }

    attempt_num = run.latest_attempt_number + 1
    run.latest_attempt_number = attempt_num
    run.status = RoleRunStatus.RUNNING.value
    provider_name = _provider_from_model_id(run.assigned_model)
    started_at = datetime.now(timezone.utc)

    attempt = AgentRunAttempt(
        agent_run_id=run.id,
        attempt_number=attempt_num,
        provider=provider_name,
        model_id=run.assigned_model,
        prompt_version=CURRENT_PROMPT_VERSION,
        profile_version=profile_version,
        schema_version=schema_version,
        status=RoleRunStatus.RUNNING.value,
        started_at=started_at,
    )
    db.add(attempt)
    db.flush()

    call_request = ProviderCallRequest(
        provider=provider_name,
        model_id=run.assigned_model,
        role_key=run.role_key,
        role_type=run.role_type,
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        case_snapshot=session.case_snapshot,
        role_profile_summary=profile_summary,
    )
    return attempt, call_request


def _invoke_provider_isolated(
    call_request: ProviderCallRequest,
    provider_resolver: ProviderResolver,
) -> tuple[Any | None, Exception | None]:
    """Run one provider HTTP call without touching SQLAlchemy state (thread-safe)."""
    try:
        adapter = provider_resolver(call_request.provider)
        return adapter.call_role(call_request), None
    except Exception as exc:  # pragma: no cover - captured and classified on main thread
        return None, exc


def _finalize_role_attempt(
    db: Session,
    session: TribunalSession,
    run: AgentRun,
    attempt: AgentRunAttempt,
    current_user: User,
    call_result: Any | None,
    call_error: Exception | None,
) -> AgentRunAttempt:
    """Validate provider outcome and persist usage + audit records on the main thread."""
    if call_error is not None:
        if isinstance(call_error, ProviderExecutionError):
            attempt.status = RoleRunStatus.FAILED.value
            attempt.error_category = call_error.category
            attempt.error_message = call_error.message
            run.status = RoleRunStatus.FAILED.value
        else:
            attempt.status = RoleRunStatus.FAILED.value
            attempt.error_category = "PROVIDER_UNEXPECTED_ERROR"
            attempt.error_message = str(call_error)[:500]
            run.status = RoleRunStatus.FAILED.value
    else:
        assert call_result is not None
        attempt.model_id = call_result.model_id
        attempt.raw_output = call_result.raw_output
        attempt.input_tokens = call_result.input_tokens
        attempt.output_tokens = call_result.output_tokens
        attempt.cost_usd = call_result.cost_usd
        attempt.latency_ms = call_result.latency_ms

        try:
            decoded = json.loads(_strip_json_fences(call_result.raw_output))
        except json.JSONDecodeError as exc:
            attempt.status = RoleRunStatus.INVALID_OUTPUT.value
            attempt.error_category = "MALFORMED_JSON"
            attempt.error_message = f"Model response was not valid JSON: {exc.msg}"
            attempt.validation_errors = [attempt.error_message]
            run.status = RoleRunStatus.INVALID_OUTPUT.value
        else:
            try:
                if run.role_type == "ADVOCATE":
                    validated = AdvocateOutput.model_validate(decoded)
                else:
                    validated = JudgeOutput.model_validate(decoded)
                attempt.parsed_output = validated.model_dump(mode="json")
                attempt.status = RoleRunStatus.COMPLETED.value
                run.status = RoleRunStatus.COMPLETED.value
            except ValidationError as exc:
                err_msgs = [
                    f"{'.'.join(str(p) for p in err['loc'])}: {err['msg']}"
                    for err in exc.errors()
                ]
                attempt.status = RoleRunStatus.INVALID_OUTPUT.value
                attempt.error_category = "SCHEMA_VALIDATION_FAILED"
                attempt.error_message = "Output failed required role schema validation."
                attempt.validation_errors = err_msgs
                run.status = RoleRunStatus.INVALID_OUTPUT.value

    attempt.finished_at = datetime.now(timezone.utc)

    db.add(
        UsageRecord(
            user_id=current_user.id,
            session_id=session.id,
            attempt_id=attempt.id,
            provider=attempt.provider,
            model_id=attempt.model_id,
            input_tokens=attempt.input_tokens,
            output_tokens=attempt.output_tokens,
            cost_usd=attempt.cost_usd,
            latency_ms=attempt.latency_ms,
        )
    )
    db.add(
        AuditEvent(
            session_id=session.id,
            user_id=current_user.id,
            event_type=(
                "role_attempt_completed"
                if attempt.status == RoleRunStatus.COMPLETED.value
                else "role_attempt_failed"
            ),
            actor="orchestrator",
            details={
                "role_key": run.role_key,
                "role_type": run.role_type,
                "attempt_number": attempt.attempt_number,
                "model_id": attempt.model_id,
                "status": attempt.status,
                "error_category": attempt.error_category,
            },
        )
    )
    return attempt


def _execute_role_attempt(
    db: Session,
    session: TribunalSession,
    run: AgentRun,
    current_user: User,
    validated_advocates: list[dict[str, Any]] | None,
    provider_resolver: ProviderResolver,
) -> AgentRunAttempt:
    """Execute one isolated provider call, validate output, and record attempt + usage."""
    attempt, call_request = _prepare_role_attempt(db, session, run, validated_advocates)
    call_result, call_error = _invoke_provider_isolated(call_request, provider_resolver)
    return _finalize_role_attempt(db, session, run, attempt, current_user, call_result, call_error)


def _execute_stage_parallel(
    db: Session,
    session: TribunalSession,
    pending_runs: list[AgentRun],
    current_user: User,
    validated_advocates: list[dict[str, Any]] | None,
    provider_resolver: ProviderResolver,
) -> None:
    """Run isolated provider calls for one stage concurrently; keep DB writes single-threaded.

    Rationale:
        In sequential mode, Multi-Model wall time is the sum of all 7 role calls (~55-67.5s
        in `audit-champaklal-benchmark.md`). Roles within a single stage (4 advocates or
        3 judges) have zero data dependencies on one another, so executing only the HTTP
        I/O in `ThreadPoolExecutor` cuts wall time toward `max(stage latencies)` while
        preserving SQLite/SQLAlchemy thread safety and deterministic audit ordering.
    """
    if not pending_runs:
        return
    if len(pending_runs) == 1:
        _execute_role_attempt(
            db=db,
            session=session,
            run=pending_runs[0],
            current_user=current_user,
            validated_advocates=validated_advocates,
            provider_resolver=provider_resolver,
        )
        return

    prepared: list[tuple[AgentRun, AgentRunAttempt, ProviderCallRequest]] = []
    for run in pending_runs:
        attempt, call_request = _prepare_role_attempt(db, session, run, validated_advocates)
        prepared.append((run, attempt, call_request))

    with ThreadPoolExecutor(max_workers=len(prepared)) as executor:
        futures = [
            executor.submit(_invoke_provider_isolated, call_request, provider_resolver)
            for _, _, call_request in prepared
        ]
        outcomes = [future.result() for future in futures]

    for (run, attempt, _), (call_result, call_error) in zip(prepared, outcomes, strict=True):
        _finalize_role_attempt(db, session, run, attempt, current_user, call_result, call_error)


def _get_session_runs(db: Session, session_id: str) -> dict[str, AgentRun]:
    runs = db.scalars(select(AgentRun).where(AgentRun.session_id == session_id)).all()
    return {run.role_key: run for run in runs}


def _collect_validated_advocates(
    db: Session, runs_by_key: dict[str, AgentRun]
) -> list[dict[str, Any]] | None:
    validated_list: list[dict[str, Any]] = []
    for key in ADVOCATE_ROLE_KEYS:
        run = runs_by_key.get(key)
        if run is None or run.status != RoleRunStatus.COMPLETED.value:
            return None
        attempt = db.scalar(
            select(AgentRunAttempt).where(
                AgentRunAttempt.agent_run_id == run.id,
                AgentRunAttempt.attempt_number == run.latest_attempt_number,
            )
        )
        if attempt is None or attempt.parsed_output is None:
            return None
        validated_list.append(
            {
                "role_key": run.role_key,
                "display_name": run.display_name,
                "output": attempt.parsed_output,
            }
        )
    return validated_list


def _run_judges_stage(
    db: Session,
    session: TribunalSession,
    runs_by_key: dict[str, AgentRun],
    validated_advocates: list[dict[str, Any]],
    current_user: User,
    provider_resolver: ProviderResolver,
) -> None:
    session.status = SessionStatus.RUNNING_JUDGES.value
    db.add(
        AuditEvent(
            session_id=session.id,
            user_id=current_user.id,
            event_type="judge_stage_started",
            actor="orchestrator",
            details={"validated_advocates": [a["role_key"] for a in validated_advocates]},
        )
    )

    pending_judges = [
        runs_by_key[key]
        for key in JUDGE_ROLE_KEYS
        if runs_by_key[key].status != RoleRunStatus.COMPLETED.value
    ]
    _execute_stage_parallel(
        db=db,
        session=session,
        pending_runs=pending_judges,
        current_user=current_user,
        validated_advocates=validated_advocates,
        provider_resolver=provider_resolver,
    )

    _update_final_session_status(db, session, runs_by_key, current_user)


def _update_final_session_status(
    db: Session,
    session: TribunalSession,
    runs_by_key: dict[str, AgentRun],
    current_user: User,
) -> None:
    completed_judges = sum(
        1
        for key in JUDGE_ROLE_KEYS
        if runs_by_key[key].status == RoleRunStatus.COMPLETED.value
    )
    if completed_judges == 3:
        session.status = SessionStatus.COMPLETED.value
        event_type = "session_completed"
    elif completed_judges > 0:
        session.status = SessionStatus.PARTIAL.value
        event_type = "session_partial"
    else:
        session.status = SessionStatus.FAILED.value
        event_type = "session_failed"

    db.add(
        AuditEvent(
            session_id=session.id,
            user_id=current_user.id,
            event_type=event_type,
            actor="orchestrator",
            details={"completed_judges": completed_judges, "status": session.status},
        )
    )


def start_tribunal_session(
    db: Session,
    current_user: User,
    session_id: str,
    provider_resolver: ProviderResolver = resolve_provider_adapter,
) -> TribunalSession:
    """Execute advocates, enforce the validation barrier, and run judges if barrier passes."""
    session = db.get(TribunalSession, session_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    require_owner(session.owner_user_id, current_user)

    if session.status != SessionStatus.READY.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Session cannot be started from status '{session.status}'.",
        )

    runs_by_key = _get_session_runs(db, session.id)
    session.status = SessionStatus.RUNNING_ADVOCATES.value
    db.add(
        AuditEvent(
            session_id=session.id,
            user_id=current_user.id,
            event_type="advocate_stage_started",
            actor=current_user.id,
            details={},
        )
    )

    pending_advocates = [
        runs_by_key[key]
        for key in ADVOCATE_ROLE_KEYS
        if runs_by_key[key].status != RoleRunStatus.COMPLETED.value
    ]
    _execute_stage_parallel(
        db=db,
        session=session,
        pending_runs=pending_advocates,
        current_user=current_user,
        validated_advocates=None,
        provider_resolver=provider_resolver,
    )

    validated_advocates = _collect_validated_advocates(db, runs_by_key)
    if validated_advocates is None:
        session.status = SessionStatus.BLOCKED_ADVOCATES.value
        blocked_roles = [
            key
            for key in ADVOCATE_ROLE_KEYS
            if runs_by_key[key].status != RoleRunStatus.COMPLETED.value
        ]
        db.add(
            AuditEvent(
                session_id=session.id,
                user_id=current_user.id,
                event_type="advocate_barrier_blocked",
                actor="orchestrator",
                details={"blocked_roles": blocked_roles},
            )
        )
        db.commit()
        db.refresh(session)
        return session

    _run_judges_stage(
        db=db,
        session=session,
        runs_by_key=runs_by_key,
        validated_advocates=validated_advocates,
        current_user=current_user,
        provider_resolver=provider_resolver,
    )
    db.commit()
    db.refresh(session)
    return session


def retry_role_execution(
    db: Session,
    current_user: User,
    session_id: str,
    role_key: str,
    provider_resolver: ProviderResolver = resolve_provider_adapter,
) -> TribunalSession:
    """Retry a failed or invalid role as a new attempt while preserving prior history."""
    session = db.get(TribunalSession, session_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    require_owner(session.owner_user_id, current_user)

    if role_key not in ROLE_KEYS_ORDERED:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Unknown role '{role_key}'.")

    runs_by_key = _get_session_runs(db, session.id)
    run = runs_by_key.get(role_key)
    if run is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Role run not found.")

    if run.status == RoleRunStatus.COMPLETED.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Role '{role_key}' already completed validation and cannot be overwritten.",
        )

    db.add(
        AuditEvent(
            session_id=session.id,
            user_id=current_user.id,
            event_type="role_retried",
            actor=current_user.id,
            details={"role_key": role_key, "previous_status": run.status},
        )
    )

    if run.role_type == "ADVOCATE":
        _execute_role_attempt(
            db=db,
            session=session,
            run=run,
            current_user=current_user,
            validated_advocates=None,
            provider_resolver=provider_resolver,
        )
        validated_advocates = _collect_validated_advocates(db, runs_by_key)
        if validated_advocates is None:
            session.status = SessionStatus.BLOCKED_ADVOCATES.value
        else:
            _run_judges_stage(
                db=db,
                session=session,
                runs_by_key=runs_by_key,
                validated_advocates=validated_advocates,
                current_user=current_user,
                provider_resolver=provider_resolver,
            )
    else:
        validated_advocates = _collect_validated_advocates(db, runs_by_key)
        if validated_advocates is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Cannot retry a judge while the advocate validation barrier is blocked.",
            )
        _execute_role_attempt(
            db=db,
            session=session,
            run=run,
            current_user=current_user,
            validated_advocates=validated_advocates,
            provider_resolver=provider_resolver,
        )
        _update_final_session_status(db, session, runs_by_key, current_user)

    db.commit()
    db.refresh(session)
    return session


def record_human_judgment(
    db: Session,
    current_user: User,
    session_id: str,
    payload: HumanJudgmentRequest,
) -> HumanJudgmentOut:
    """Save or update the user's own judgment separately from AI judge rulings."""
    session = db.get(TribunalSession, session_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    require_owner(session.owner_user_id, current_user)

    if session.status not in {
        SessionStatus.COMPLETED.value,
        SessionStatus.PARTIAL.value,
        SessionStatus.FAILED.value,
    }:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Human judgment can be recorded once judge deliberation has run.",
        )

    existing = db.scalar(select(HumanJudgment).where(HumanJudgment.session_id == session.id))
    if existing is None:
        judgment = HumanJudgment(
            session_id=session.id,
            owner_user_id=current_user.id,
            verdict=payload.verdict.value,
            reasoning=payload.reasoning.strip(),
        )
        db.add(judgment)
    else:
        judgment = existing
        judgment.verdict = payload.verdict.value
        judgment.reasoning = payload.reasoning.strip()

    db.add(
        AuditEvent(
            session_id=session.id,
            user_id=current_user.id,
            event_type="human_judgment_recorded",
            actor=current_user.id,
            details={"verdict": payload.verdict.value},
        )
    )
    db.commit()
    db.refresh(judgment)

    return HumanJudgmentOut(
        id=judgment.id,
        session_id=judgment.session_id,
        verdict=payload.verdict,
        reasoning=judgment.reasoning,
        created_at=judgment.created_at,
        updated_at=judgment.updated_at,
    )


def build_session_summary(
    session: TribunalSession, human_verdict: str | None = None
) -> SessionSummary:
    """Convert a TribunalSession row into a SessionSummary."""
    return SessionSummary(
        id=session.id,
        case_id=session.case_id,
        case_code=str(session.case_snapshot.get("case_id", "")),
        case_title=str(session.case_snapshot.get("title", "")),
        case_version=session.case_version,
        mode=session.mode,
        status=session.status,
        human_verdict=human_verdict,
        created_at=session.created_at,
    )


def get_session_detail(db: Session, current_user: User, session_id: str) -> SessionDetailOut:
    """Return full session detail including isolated role outputs and human judgment."""
    session = db.get(TribunalSession, session_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    require_owner(session.owner_user_id, current_user)

    runs = db.scalars(select(AgentRun).where(AgentRun.session_id == session.id)).all()
    order_index = {key: idx for idx, key in enumerate(ROLE_KEYS_ORDERED)}
    runs_sorted = sorted(runs, key=lambda r: order_index.get(r.role_key, 99))

    agent_run_outs: list[AgentRunOut] = []
    for run in runs_sorted:
        latest_attempt = None
        if run.latest_attempt_number > 0:
            latest_attempt = db.scalar(
                select(AgentRunAttempt).where(
                    AgentRunAttempt.agent_run_id == run.id,
                    AgentRunAttempt.attempt_number == run.latest_attempt_number,
                )
            )
        # Never present output if the run did not complete validation cleanly
        safe_output = (
            latest_attempt.parsed_output
            if latest_attempt is not None and run.status == RoleRunStatus.COMPLETED.value
            else None
        )
        agent_run_outs.append(
            AgentRunOut(
                id=run.id,
                role_key=run.role_key,
                role_type=run.role_type,
                display_name=run.display_name,
                assigned_model=run.assigned_model,
                status=RoleRunStatus(run.status),
                latest_attempt_number=run.latest_attempt_number,
                output=safe_output,
                validation_errors=latest_attempt.validation_errors if latest_attempt else None,
                error_category=latest_attempt.error_category if latest_attempt else None,
                error_message=latest_attempt.error_message if latest_attempt else None,
                input_tokens=latest_attempt.input_tokens if latest_attempt else None,
                output_tokens=latest_attempt.output_tokens if latest_attempt else None,
                cost_usd=latest_attempt.cost_usd if latest_attempt else None,
                latency_ms=latest_attempt.latency_ms if latest_attempt else None,
            )
        )

    judgment_row = db.scalar(select(HumanJudgment).where(HumanJudgment.session_id == session.id))
    judgment_out = (
        HumanJudgmentOut(
            id=judgment_row.id,
            session_id=judgment_row.session_id,
            verdict=judgment_row.verdict,  # type: ignore[arg-type]
            reasoning=judgment_row.reasoning,
            created_at=judgment_row.created_at,
            updated_at=judgment_row.updated_at,
        )
        if judgment_row is not None
        else None
    )

    return SessionDetailOut(
        id=session.id,
        case_id=session.case_id,
        case_code=str(session.case_snapshot.get("case_id", "")),
        case_title=str(session.case_snapshot.get("title", "")),
        case_version=session.case_version,
        case_snapshot=session.case_snapshot,
        mode=session.mode,
        model_assignments=dict(session.model_assignments),
        status=session.status,
        agent_runs=agent_run_outs,
        human_judgment=judgment_out,
        created_at=session.created_at,
        updated_at=session.updated_at,
    )


def get_session_audit(db: Session, current_user: User, session_id: str) -> SessionAuditOut:
    """Return full attempt history, safe audit events, and usage totals for a session."""
    session = db.get(TribunalSession, session_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    require_owner(session.owner_user_id, current_user)

    runs = db.scalars(select(AgentRun).where(AgentRun.session_id == session.id)).all()
    order_index = {key: idx for idx, key in enumerate(ROLE_KEYS_ORDERED)}
    runs_sorted = sorted(runs, key=lambda r: order_index.get(r.role_key, 99))

    runs_with_attempts: list[dict[str, Any]] = []
    total_attempts = 0
    total_in = 0
    total_out = 0
    total_cost = 0.0
    total_latency = 0
    unavailable_usage = 0
    unavailable_cost = 0

    for run in runs_sorted:
        attempts = db.scalars(
            select(AgentRunAttempt)
            .where(AgentRunAttempt.agent_run_id == run.id)
            .order_by(AgentRunAttempt.attempt_number.asc())
        ).all()
        attempt_items: list[dict[str, Any]] = []
        for att in attempts:
            total_attempts += 1
            if att.input_tokens is not None and att.output_tokens is not None:
                total_in += att.input_tokens
                total_out += att.output_tokens
            else:
                unavailable_usage += 1

            if att.cost_usd is not None:
                total_cost += att.cost_usd
            else:
                unavailable_cost += 1

            if att.latency_ms is not None:
                total_latency += att.latency_ms

            attempt_items.append(
                AgentAttemptSummaryOut(
                    id=att.id,
                    attempt_number=att.attempt_number,
                    provider=att.provider,
                    model_id=att.model_id,
                    prompt_version=att.prompt_version,
                    profile_version=att.profile_version,
                    schema_version=att.schema_version,
                    status=RoleRunStatus(att.status),
                    parsed_output=att.parsed_output,
                    validation_errors=att.validation_errors,
                    error_category=att.error_category,
                    error_message=att.error_message,
                    input_tokens=att.input_tokens,
                    output_tokens=att.output_tokens,
                    cost_usd=att.cost_usd,
                    latency_ms=att.latency_ms,
                    started_at=att.started_at,
                    finished_at=att.finished_at,
                ).model_dump(mode="json")
            )

        runs_with_attempts.append(
            {
                "role_key": run.role_key,
                "role_type": run.role_type,
                "display_name": run.display_name,
                "assigned_model": run.assigned_model,
                "status": run.status,
                "attempts": attempt_items,
            }
        )

    events = db.scalars(
        select(AuditEvent)
        .where(AuditEvent.session_id == session.id)
        .order_by(AuditEvent.created_at.asc())
    ).all()

    return SessionAuditOut(
        session_id=session.id,
        case_code=str(session.case_snapshot.get("case_id", "")),
        case_version=session.case_version,
        mode=session.mode,
        status=session.status,
        model_assignments=dict(session.model_assignments),
        runs_with_attempts=runs_with_attempts,
        audit_events=[
            AuditEventOut(
                id=ev.id,
                event_type=ev.event_type,
                actor=ev.actor,
                details=ev.details,
                created_at=ev.created_at,
            )
            for ev in events
        ],
        usage_totals=UsageTotalsOut(
            total_attempts=total_attempts,
            total_input_tokens=total_in,
            total_output_tokens=total_out,
            total_cost_usd=round(total_cost, 6),
            total_latency_ms=total_latency,
            attempts_with_unavailable_usage=unavailable_usage,
            attempts_with_unavailable_cost=unavailable_cost,
        ),
    )


def delete_tribunal_session(
    db: Session,
    current_user: User,
    session_id: str,
) -> dict[str, str]:
    """Delete an owned Tribunal session and its dependent records."""
    session = db.get(TribunalSession, session_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    require_owner(session.owner_user_id, current_user)

    for usage in db.scalars(select(UsageRecord).where(UsageRecord.session_id == session.id)).all():
        db.delete(usage)
    for event in db.scalars(select(AuditEvent).where(AuditEvent.session_id == session.id)).all():
        db.delete(event)
    for judgment in db.scalars(select(HumanJudgment).where(HumanJudgment.session_id == session.id)).all():
        db.delete(judgment)
    for run in db.scalars(select(AgentRun).where(AgentRun.session_id == session.id)).all():
        for attempt in db.scalars(
            select(AgentRunAttempt).where(AgentRunAttempt.agent_run_id == run.id)
        ).all():
            db.delete(attempt)
        db.delete(run)
    db.delete(session)
    db.commit()
    return {"message": "Session deleted.", "session_id": session_id}
