"""Load and validate version-controlled cases and role profile sets from disk."""

import json
from pathlib import Path

from app.config import settings
from app.schemas.case import AdvocateProfileSet, ChargeSheet, JudgeProfileSet


def _read_json(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def list_prepared_cases(data_dir: Path | None = None) -> list[ChargeSheet]:
    """Load and validate all prepared case JSON files."""
    base = (data_dir or settings.data_dir) / "cases"
    if not base.exists():
        return []
    cases: list[ChargeSheet] = []
    for path in sorted(base.glob("*.json")):
        cases.append(ChargeSheet.model_validate(_read_json(path)))
    return cases


def get_prepared_case(case_id: str, data_dir: Path | None = None) -> ChargeSheet | None:
    """Find a prepared case by exact case_id."""
    for case in list_prepared_cases(data_dir=data_dir):
        if case.case_id == case_id:
            return case
    return None


def get_advocate_profile_set(
    profile_set_id: str, data_dir: Path | None = None
) -> AdvocateProfileSet | None:
    """Load an advocate profile set by identifier."""
    path = (data_dir or settings.data_dir) / "profiles" / f"{profile_set_id}.json"
    if not path.is_file():
        return None
    return AdvocateProfileSet.model_validate(_read_json(path))


def get_judge_profile_set(
    profile_set_id: str = "default_judges", data_dir: Path | None = None
) -> JudgeProfileSet | None:
    """Load a judge profile set by identifier."""
    path = (data_dir or settings.data_dir) / "profiles" / f"{profile_set_id}.json"
    if not path.is_file():
        return None
    return JudgeProfileSet.model_validate(_read_json(path))
