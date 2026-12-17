"""FastAPI application entrypoint for The Tribunal."""

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.schemas.case import AdvocateProfileSet, ChargeSheet, JudgeProfileSet
from app.services.data_loader import (
    get_advocate_profile_set,
    get_judge_profile_set,
    get_prepared_case,
    list_prepared_cases,
)


app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    description="Backend API for The Tribunal multi-agent deliberation system.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check() -> dict[str, str]:
    """Basic health endpoint for monitoring and deployment checks."""
    return {"status": "ok", "environment": settings.app_env}


@app.get("/api/cases", response_model=list[ChargeSheet])
def api_list_prepared_cases() -> list[ChargeSheet]:
    """List version-controlled prepared cases in the Case Library."""
    return list_prepared_cases()


@app.get("/api/cases/{case_id}", response_model=ChargeSheet)
def api_get_prepared_case(case_id: str) -> ChargeSheet:
    """Retrieve a prepared case charge sheet by ID."""
    case = get_prepared_case(case_id)
    if case is None:
        raise HTTPException(status_code=404, detail=f"Case '{case_id}' not found.")
    return case


@app.get("/api/cases/{case_id}/advocates", response_model=AdvocateProfileSet)
def api_get_case_advocates(case_id: str) -> AdvocateProfileSet:
    """Retrieve the four advocate profiles configured for a prepared case."""
    case = get_prepared_case(case_id)
    if case is None:
        raise HTTPException(status_code=404, detail=f"Case '{case_id}' not found.")
    profiles = get_advocate_profile_set(case.advocate_profile_set)
    if profiles is None:
        raise HTTPException(status_code=404, detail="Advocate profile set not found.")
    return profiles


@app.get("/api/profiles/judges", response_model=JudgeProfileSet)
def api_get_default_judges() -> JudgeProfileSet:
    """Retrieve the default three independent judge profiles."""
    judges = get_judge_profile_set("default_judges")
    if judges is None:
        raise HTTPException(status_code=404, detail="Default judge profile set not found.")
    return judges
