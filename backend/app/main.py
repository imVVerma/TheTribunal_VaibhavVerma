"""FastAPI application entrypoint for The Tribunal."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.db import Base, SessionLocal, engine
from app.models import entities as _models  # noqa: F401 - registers ORM models with Base.metadata
from app.routers import auth as auth_router
from app.routers import sessions as sessions_router
from app.schemas.case import AdvocateProfileSet, ChargeSheet, JudgeProfileSet
from app.services.data_loader import (
    get_advocate_profile_set,
    get_judge_profile_set,
    get_prepared_case,
    list_prepared_cases,
)
from app.services.seeder import seed_prepared_cases


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Initialize schema in non-production environments and seed prepared cases."""
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_prepared_cases(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.app_name,
    version="0.2.0",
    description="Backend API for The Tribunal multi-agent deliberation system.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router.router)
app.include_router(sessions_router.router)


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
