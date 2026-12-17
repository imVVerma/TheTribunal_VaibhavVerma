"""Server-controlled model catalogue and courtroom mode assignment validator."""

from fastapi import HTTPException, status

from app.schemas.session import (
    ROLE_KEYS_ORDERED,
    CourtroomMode,
    ModelCatalogueEntry,
    ModelCatalogueOut,
)


def get_server_model_catalogue() -> list[ModelCatalogueEntry]:
    """Return the server-controlled model catalogue.

    Includes seven distinct deterministic mock models for local development and
    verification while live provider keys are pending.
    """
    return [
        ModelCatalogueEntry(
            id="mock/advocate-alpha",
            provider="mock",
            model_name="advocate-alpha",
            display_name="Mock Advocate Alpha",
            is_mock=True,
            available=True,
            notes="Deterministic mock adapter for offline development and tests.",
        ),
        ModelCatalogueEntry(
            id="mock/advocate-beta",
            provider="mock",
            model_name="advocate-beta",
            display_name="Mock Advocate Beta",
            is_mock=True,
            available=True,
            notes="Deterministic mock adapter for offline development and tests.",
        ),
        ModelCatalogueEntry(
            id="mock/advocate-gamma",
            provider="mock",
            model_name="advocate-gamma",
            display_name="Mock Advocate Gamma",
            is_mock=True,
            available=True,
            notes="Deterministic mock adapter for offline development and tests.",
        ),
        ModelCatalogueEntry(
            id="mock/advocate-delta",
            provider="mock",
            model_name="advocate-delta",
            display_name="Mock Advocate Delta",
            is_mock=True,
            available=True,
            notes="Deterministic mock adapter for offline development and tests.",
        ),
        ModelCatalogueEntry(
            id="mock/judge-kant-lens",
            provider="mock",
            model_name="judge-kant-lens",
            display_name="Mock Judge Kant Lens",
            is_mock=True,
            available=True,
            notes="Deterministic mock adapter for offline development and tests.",
        ),
        ModelCatalogueEntry(
            id="mock/judge-mill-lens",
            provider="mock",
            model_name="judge-mill-lens",
            display_name="Mock Judge Mill Lens",
            is_mock=True,
            available=True,
            notes="Deterministic mock adapter for offline development and tests.",
        ),
        ModelCatalogueEntry(
            id="mock/judge-arendt-lens",
            provider="mock",
            model_name="judge-arendt-lens",
            display_name="Mock Judge Arendt Lens",
            is_mock=True,
            available=True,
            notes="Deterministic mock adapter for offline development and tests.",
        ),
    ]


def build_catalogue_response(
    catalogue: list[ModelCatalogueEntry] | None = None,
) -> ModelCatalogueOut:
    """Summarize catalogue and whether 7 distinct models exist for Multi-Model Room."""
    entries = catalogue if catalogue is not None else get_server_model_catalogue()
    available_distinct = {entry.id for entry in entries if entry.available}
    multi_ok = len(available_distinct) >= 7
    reason = (
        "Seven distinct model identities are available."
        if multi_ok
        else (
            f"Multi-Model Room requires 7 distinct available model identities; "
            f"only {len(available_distinct)} available."
        )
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
    """Validate mode constraints against the server catalogue and return 7-role mapping."""
    entries = catalogue if catalogue is not None else get_server_model_catalogue()
    available_map = {entry.id: entry for entry in entries if entry.available}

    if mode == CourtroomMode.SINGLE_MODEL_COURTROOM:
        chosen = single_model_id
        if chosen is None and model_assignments:
            unique_vals = set(model_assignments.values())
            if len(unique_vals) != 1 or set(model_assignments.keys()) != set(ROLE_KEYS_ORDERED):
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Single-Model Courtroom must assign the exact same model to all seven roles.",
                )
            chosen = next(iter(unique_vals))
        if not chosen:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Single-Model Courtroom requires a selected model identifier.",
            )
        if chosen not in available_map:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Model '{chosen}' is not in the server-approved available catalogue.",
            )
        return {role_key: chosen for role_key in ROLE_KEYS_ORDERED}

    # MULTI_MODEL_ROOM
    if len(available_map) < 7:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Multi-Model Room is unavailable: requires 7 distinct available models, "
                f"but only {len(available_map)} are available."
            ),
        )
    if not model_assignments or set(model_assignments.keys()) != set(ROLE_KEYS_ORDERED):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Multi-Model Room requires explicit assignments for all 7 roles: {ROLE_KEYS_ORDERED}.",
        )

    for role_key, model_id in model_assignments.items():
        if model_id not in available_map:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Model '{model_id}' for '{role_key}' is not in the approved available catalogue.",
            )

    if len(set(model_assignments.values())) != 7:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Multi-Model Room requires seven distinct model identities. "
                "Duplicate model reuse is not permitted."
            ),
        )

    return {role_key: model_assignments[role_key] for role_key in ROLE_KEYS_ORDERED}
