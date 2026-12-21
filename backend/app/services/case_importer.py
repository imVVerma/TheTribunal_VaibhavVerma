"""Deterministic native JSON Case Importer (zero LLM calls).

Parses raw JSON or a single fenced ```json ... ``` code block produced by an
external AI assistant (ChatGPT, Claude, etc.), validates structure and advocate
side balance, and maps cleanly into an editable CaseStructureDraft compatible
with The Tribunal's canonical ChargeSheet model.
"""

import json
import re
from typing import Any

from pydantic import BaseModel, Field

from app.schemas.case import (
    AdvocateProfile,
    AdvocateSide,
    CaseStructureDraft,
    ClaimItem,
    DeliberationQuestion,
    EvidenceBoundary,
    FactItem,
)


class CaseImportRequest(BaseModel):
    """Raw JSON text uploaded or pasted by the user."""

    raw_json: str = Field(..., min_length=1, max_length=100_000)


class CaseImportResponse(BaseModel):
    """Validation outcome and mapped draft ready for user review and approval."""

    valid: bool
    errors: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    draft: CaseStructureDraft | None = None


_FENCE_RE = re.compile(r"```(?:json)?\s*([\s\S]*?)\s*```", re.IGNORECASE)


def _extract_json_text(raw: str) -> str:
    stripped = raw.strip()
    match = _FENCE_RE.search(stripped)
    if match:
        return match.group(1).strip()
    return stripped


def _as_non_empty_str(data: dict[str, Any], key: str, errors: list[str], *, min_len: int = 2) -> str:
    val = data.get(key)
    if not isinstance(val, str) or len(val.strip()) < min_len:
        errors.append(f"Field '{key}' is required and must be text (at least {min_len} characters).")
        return ""
    return val.strip()


def _normalize_side(raw_side: Any, idx: int, errors: list[str]) -> AdvocateSide | None:
    if not isinstance(raw_side, str):
        errors.append(f"advocates[{idx}].side must be 'DEFENSE' or 'PROSECUTION'.")
        return None
    cleaned = raw_side.strip().upper()
    if cleaned in {"DEFENSE", "DEFENCE", "FOR", "SUPPORTING"}:
        return AdvocateSide.DEFENSE
    if cleaned in {"PROSECUTION", "AGAINST", "OPPOSING", "CHALLENGING"}:
        return AdvocateSide.PROSECUTION
    errors.append(f"advocates[{idx}].side must be 'DEFENSE' or 'PROSECUTION' (got '{raw_side}').")
    return None


def _clean_str_list(raw: Any, field_name: str, errors: list[str], *, required: bool = False) -> list[str]:
    if raw is None:
        if required:
            errors.append(f"Field '{field_name}' is required and must be a non-empty list of strings.")
        return []
    if not isinstance(raw, list):
        errors.append(f"Field '{field_name}' must be a list of strings.")
        return []
    items = [str(item).strip() for item in raw if isinstance(item, str) and item.strip()]
    if required and not items:
        errors.append(f"Field '{field_name}' must contain at least one non-empty entry.")
    return items


def parse_and_map_case_json(raw_json: str) -> CaseImportResponse:
    """Parse, validate, and map imported case JSON to CaseStructureDraft."""
    errors: list[str] = []
    warnings: list[str] = []

    extracted = _extract_json_text(raw_json)
    try:
        parsed = json.loads(extracted)
    except json.JSONDecodeError as exc:
        return CaseImportResponse(
            valid=False,
            errors=[f"Invalid JSON syntax at line {exc.lineno}, column {exc.colno}: {exc.msg}."],
            warnings=[],
            draft=None,
        )

    if not isinstance(parsed, dict):
        return CaseImportResponse(
            valid=False,
            errors=["Root JSON value must be an object ({ ... })."],
            warnings=[],
            draft=None,
        )

    title = _as_non_empty_str(parsed, "title", errors, min_len=3)
    central_question = _as_non_empty_str(parsed, "central_question", errors, min_len=10)
    if central_question and "?" not in central_question:
        warnings.append("Central question does not contain a question mark; verify it reads as a clear prompt.")

    decision_maker = _as_non_empty_str(parsed, "decision_maker", errors, min_len=2)
    background = _as_non_empty_str(parsed, "background", errors, min_len=10)
    charge_or_action = _as_non_empty_str(parsed, "charge_or_action", errors, min_len=10)
    category = str(parsed.get("category") or "Custom Case").strip() or "Custom Case"
    summary_raw = parsed.get("summary")
    summary = (
        summary_raw.strip()
        if isinstance(summary_raw, str) and len(summary_raw.strip()) >= 10
        else (background[:280] if len(background) >= 10 else "")
    )

    # Agreed facts
    raw_facts = parsed.get("agreed_facts")
    agreed_facts: list[FactItem] = []
    if not isinstance(raw_facts, list) or not raw_facts:
        errors.append("Field 'agreed_facts' must be a non-empty list.")
    else:
        for i, item in enumerate(raw_facts):
            if isinstance(item, str) and item.strip():
                text = item.strip()
            elif isinstance(item, dict) and isinstance(item.get("text"), str) and item["text"].strip():
                text = item["text"].strip()
            else:
                errors.append(f"agreed_facts[{i}] must be a non-empty string or object with 'text'.")
                continue
            agreed_facts.append(FactItem(id=f"fact-{len(agreed_facts) + 1}", text=text))

    # Disputed claims
    raw_claims = parsed.get("disputed_claims")
    disputed_claims: list[ClaimItem] = []
    if raw_claims is None:
        warnings.append("No 'disputed_claims' provided; consider adding contested views before approving.")
    elif not isinstance(raw_claims, list):
        errors.append("Field 'disputed_claims' must be a list.")
    else:
        for i, item in enumerate(raw_claims):
            if isinstance(item, str) and item.strip():
                disputed_claims.append(
                    ClaimItem(id=f"claim-{len(disputed_claims) + 1}", topic=f"Claim {i + 1}", text=item.strip())
                )
            elif isinstance(item, dict) and isinstance(item.get("text"), str) and item["text"].strip():
                topic = str(item.get("topic") or f"Claim {i + 1}").strip()
                disputed_claims.append(
                    ClaimItem(id=f"claim-{len(disputed_claims) + 1}", topic=topic, text=item["text"].strip())
                )
            else:
                errors.append(f"disputed_claims[{i}] must be a non-empty string or object with 'topic' and 'text'.")

    # Check exact overlap between agreed facts and disputed claims
    fact_texts = {f.text.lower() for f in agreed_facts}
    claim_texts = {c.text.lower() for c in disputed_claims}
    if fact_texts & claim_texts:
        errors.append("Agreed facts and disputed claims must stay distinct (identical text found in both).")

    # Evidence boundary
    raw_boundary = parsed.get("evidence_boundary")
    allowed_sources: list[str] = []
    exclusions: list[str] = []
    rules: list[str] = []
    if not isinstance(raw_boundary, dict):
        errors.append("Field 'evidence_boundary' must be an object with 'allowed_sources' and 'exclusions'.")
    else:
        allowed_sources = _clean_str_list(raw_boundary.get("allowed_sources"), "evidence_boundary.allowed_sources", errors, required=True)
        exclusions = _clean_str_list(raw_boundary.get("exclusions"), "evidence_boundary.exclusions", errors, required=True)
        rules = _clean_str_list(raw_boundary.get("rules_for_using_evidence"), "evidence_boundary.rules_for_using_evidence", errors)
    if not rules:
        rules = ["Separate agreed facts from guesses or contested claims."]

    # Deliberation questions
    raw_questions = parsed.get("deliberation_questions")
    deliberation_questions: list[DeliberationQuestion] = []
    if not isinstance(raw_questions, list) or not raw_questions:
        errors.append("Field 'deliberation_questions' must be a non-empty list.")
    else:
        for i, item in enumerate(raw_questions):
            if isinstance(item, str) and len(item.strip()) >= 5:
                deliberation_questions.append(
                    DeliberationQuestion(topic=f"Question {i + 1}", question=item.strip())
                )
            elif isinstance(item, dict) and isinstance(item.get("question"), str) and len(item["question"].strip()) >= 5:
                topic = str(item.get("topic") or f"Question {i + 1}").strip()
                deliberation_questions.append(
                    DeliberationQuestion(topic=topic, question=item["question"].strip())
                )
            else:
                errors.append(
                    f"deliberation_questions[{i}] must be a string or object with 'topic' and 'question'."
                )

    # Four advocates (2 DEFENSE, 2 PROSECUTION)
    raw_advocates = parsed.get("advocates")
    advocates: list[AdvocateProfile] = []
    if not isinstance(raw_advocates, list) or len(raw_advocates) != 4:
        errors.append("Field 'advocates' must contain exactly 4 advocate profiles (2 DEFENSE, 2 PROSECUTION).")
    else:
        for i, item in enumerate(raw_advocates):
            if not isinstance(item, dict):
                errors.append(f"advocates[{i}] must be an object.")
                continue
            name = item.get("display_name") or item.get("name")
            if not isinstance(name, str) or len(name.strip()) < 2:
                errors.append(f"advocates[{i}].display_name is required (at least 2 characters).")
                continue
            side = _normalize_side(item.get("side"), i, errors)
            if side is None:
                continue
            task = str(item.get("task") or item.get("perspective") or "").strip()
            if len(task) < 5:
                errors.append(f"advocates[{i}].task (or perspective) is required (at least 5 characters).")
                continue
            subtitle = str(item.get("subtitle") or f"{side.value.title()} — Representative perspective").strip()
            advocates.append(
                AdvocateProfile(
                    role_key=f"advocate_{i + 1}",
                    display_name=name.strip(),
                    side=side,
                    subtitle=subtitle,
                    task=task,
                    background=str(item.get("background") or f"Represents {name.strip()} in this deliberation.").strip(),
                    values=_clean_str_list(item.get("values"), f"advocates[{i}].values", []) or ["Fairness", "Accountability"],
                    key_evidence_to_stress=_clean_str_list(
                        item.get("key_evidence_to_stress"), f"advocates[{i}].key_evidence_to_stress", []
                    ) or ["Agreed facts in the charge sheet"],
                    how_to_argue=str(item.get("how_to_argue") or "Ground every argument in the agreed facts and answer the strongest opposing point.").strip(),
                    must_admit=_clean_str_list(item.get("must_admit"), f"advocates[{i}].must_admit", []) or [
                        str(item.get("limitations") or "Reasonable people disagree on how to weigh the trade-offs.").strip()
                    ],
                    blind_spots=_clean_str_list(item.get("blind_spots"), f"advocates[{i}].blind_spots", []) or [
                        "May overweight its primary concern at the expense of competing values."
                    ],
                    tone=str(item.get("tone") or "Clear, direct, and grounded in the record.").strip(),
                    must_not=_clean_str_list(item.get("must_not"), f"advocates[{i}].must_not", []) or [
                        "Do not invent facts or claim certainty beyond the charge sheet."
                    ],
                )
            )

        if len(advocates) == 4:
            defense_count = sum(1 for a in advocates if a.side == AdvocateSide.DEFENSE)
            prosecution_count = sum(1 for a in advocates if a.side == AdvocateSide.PROSECUTION)
            if defense_count != 2 or prosecution_count != 2:
                errors.append(
                    f"advocates must have 2 DEFENSE and 2 PROSECUTION profiles (got {defense_count} DEFENSE, {prosecution_count} PROSECUTION)."
                )

    if errors:
        return CaseImportResponse(valid=False, errors=errors, warnings=warnings, draft=None)

    source_refs = _clean_str_list(parsed.get("source_references"), "source_references", errors)
    warnings.append(
        "Imported as an editable draft. Structural validation does not verify the factual truth of submitted claims."
    )

    draft = CaseStructureDraft(
        title=title,
        category=category,
        summary=summary,
        decision_maker=decision_maker,
        central_question=central_question,
        charge_or_action=charge_or_action,
        background=background,
        agreed_facts=agreed_facts,
        disputed_claims=disputed_claims,
        evidence_boundary=EvidenceBoundary(
            allowed_sources=allowed_sources,
            exclusions=exclusions,
            rules_for_using_evidence=rules,
        ),
        deliberation_questions=deliberation_questions,
        source_references=source_refs,
        advocates=advocates,
    )
    return CaseImportResponse(valid=True, errors=[], warnings=warnings, draft=draft)
