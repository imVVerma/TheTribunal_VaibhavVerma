"""Canonical server-controlled model registry and assignment validation."""

from fastapi import HTTPException, status

from app.config import settings
from app.schemas.session import (
    ADVOCATE_ROLE_KEYS,
    JUDGE_ROLE_KEYS,
    ROLE_KEYS_ORDERED,
    CourtroomMode,
    ModelCatalogueEntry,
    ModelCatalogueOut,
)

_DISPLAY_NAMES = {
    "openai/gpt-4o-mini": "GPT-4o Mini (OpenAI)",
    "upstage/solar-mini-4-5": "Solar Mini 4.5 (Upstage)",
    "qwen/qwen3.7-flash": "Qwen 3.7 Flash (Alibaba)",
    "amazon/nova-lite-v1": "Nova Lite v1 (Amazon)",
    "google/gemma-3-12b-it": "Gemma 3 12B IT (Google)",
    "openai/gpt-6-luna": "GPT-6 Luna (OpenAI)",
    "anthropic/claude-haiku-5.5": "Claude Haiku 5.5 (Anthropic)",
    "google/gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite (Google)",
}


def get_server_model_catalogue() -> list[ModelCatalogueEntry]:
    """Build the approved live registry from the server's environment config."""
    live_ids = settings.configured_advocate_models + settings.configured_judge_models
    ready = bool(settings.aicredits_api_key.strip())
    entries = [
        ModelCatalogueEntry(
            id=f"aicredits/{model_name}",
            provider="aicredits",
            model_name=model_name,
            display_name=_DISPLAY_NAMES.get(model_name, model_name),
            available=ready,
            notes=(
                "Live model via AICredits OpenAI-compatible gateway."
                if ready
                else "Set AICREDITS_API_KEY in .env to enable."
            ),
        )
        for model_name in live_ids
    ]
    mocks = [
        ("mock/advocate-alpha", "advocate-alpha", "Mock Advocate Alpha"),
        ("mock/advocate-beta", "advocate-beta", "Mock Advocate Beta"),
        ("mock/advocate-gamma", "advocate-gamma", "Mock Advocate Gamma"),
        ("mock/advocate-delta", "advocate-delta", "Mock Advocate Delta"),
        ("mock/judge-kant-lens", "judge-kant-lens", "Mock Judge Kant Lens"),
        ("mock/judge-mill-lens", "judge-mill-lens", "Mock Judge Mill Lens"),
        ("mock/judge-arendt-lens", "judge-arendt-lens", "Mock Judge Arendt Lens"),
    ]
    entries.extend(
        ModelCatalogueEntry(
            id=model_id,
            provider="mock",
            model_name=model_name,
            display_name=display_name,
            is_mock=True,
            available=True,
            notes="Deterministic mock adapter for offline development and tests.",
        )
        for model_id, model_name, display_name in mocks
    )
    return entries


def validate_model_registry() -> None:
    """Fail startup when configured assignments do not form the expected registry."""
    advocates = settings.configured_advocate_models
    judges = settings.configured_judge_models
    if len(advocates) != len(ADVOCATE_ROLE_KEYS):
        raise ValueError("AICREDITS_ADVOCATE_MODELS must contain exactly four model IDs.")
    if len(judges) != len(JUDGE_ROLE_KEYS):
        raise ValueError("AICREDITS_JUDGE_MODELS must contain exactly three model IDs.")
    configured = advocates + judges
    if len(set(configured)) != len(ROLE_KEYS_ORDERED):
        raise ValueError("AICredits role assignments must use seven distinct model IDs.")
    if settings.aicredits_api_key.strip():
        valid_names = {entry.model_name for entry in get_server_model_catalogue() if entry.provider == "aicredits"}
        unknown = [model for model in configured if model not in valid_names]
        if unknown:
            raise ValueError(f"Configured model IDs are missing from the registry: {', '.join(unknown)}")


def build_catalogue_response(
    catalogue: list[ModelCatalogueEntry] | None = None,
) -> ModelCatalogueOut:
    entries = catalogue if catalogue is not None else get_server_model_catalogue()
    available_distinct = {entry.id for entry in entries if entry.available}
    multi_ok = len(available_distinct) >= 7
    reason = (
        "Seven distinct model identities are available."
        if multi_ok
        else f"Multi-Model Room requires 7 distinct available model identities; only {len(available_distinct)} available."
    )
    return ModelCatalogueOut(
        models=entries,
        multi_model_room_available=multi_ok,
        multi_model_room_reason=reason,
    )


def validate_and_resolve_assignments(
    mode: CourtroomMode,
    model_assignments: dict[str, str] | None,
    single_model_id: str | None,
    catalogue: list[ModelCatalogueEntry] | None = None,
) -> dict[str, str]:
    entries = catalogue if catalogue is not None else get_server_model_catalogue()
    all_models = {entry.id: entry for entry in entries}
    available_map = {model_id: entry for model_id, entry in all_models.items() if entry.available}

    if mode == CourtroomMode.SINGLE_MODEL_COURTROOM:
        chosen = single_model_id
        if chosen is None and model_assignments:
            unique_vals = set(model_assignments.values())
            if len(unique_vals) != 1 or set(model_assignments) != set(ROLE_KEYS_ORDERED):
                raise HTTPException(status_code=422, detail="Single-Model Courtroom must assign the exact same model to all seven roles.")
            chosen = next(iter(unique_vals))
        if not chosen:
            raise HTTPException(status_code=422, detail="Single-Model Courtroom requires a selected model identifier.")
        if chosen not in available_map:
            reason = "unavailable" if chosen in all_models else "not in the server-approved catalogue"
            raise HTTPException(status_code=400, detail=f"Model '{chosen}' is {reason}.")
        return {role_key: chosen for role_key in ROLE_KEYS_ORDERED}

    if len(available_map) < 7:
        raise HTTPException(status_code=400, detail=f"Multi-Model Room is unavailable: requires 7 distinct available models, but only {len(available_map)} are available.")
    if not model_assignments or set(model_assignments) != set(ROLE_KEYS_ORDERED):
        raise HTTPException(status_code=422, detail=f"Multi-Model Room requires explicit assignments for all 7 roles: {ROLE_KEYS_ORDERED}.")
    for role_key, model_id in model_assignments.items():
        if model_id not in available_map:
            reason = "configured but unavailable" if model_id in all_models else "not in the server-approved catalogue"
            raise HTTPException(status_code=400, detail=f"Model '{model_id}' for '{role_key}' is {reason}.")
    if len(set(model_assignments.values())) != 7:
        raise HTTPException(status_code=400, detail="Multi-Model Room requires seven distinct model identities. Duplicate model reuse is not permitted.")
    return {role_key: model_assignments[role_key] for role_key in ROLE_KEYS_ORDERED}
