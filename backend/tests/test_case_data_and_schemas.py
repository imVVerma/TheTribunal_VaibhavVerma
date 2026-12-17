"""Tests for TRB-JS-001 data extraction, schema validation, and API endpoints."""

from collections.abc import Generator
from pathlib import Path

from fastapi.testclient import TestClient
import pytest
from pydantic import ValidationError
from sqlalchemy.orm import Session, sessionmaker

from app.db import Base, create_app_engine, get_db
from app.main import app
from app.schemas.case import AdvocateOutput, AdvocateSide, JudgeOutput, JudgeVerdict
from app.services.data_loader import (
    get_advocate_profile_set,
    get_judge_profile_set,
    get_prepared_case,
    list_prepared_cases,
)
from app.services.seeder import seed_prepared_cases


@pytest.fixture()
def seeded_client(tmp_path: Path) -> Generator[TestClient, None, None]:
    db_file = tmp_path / "case_api_test.db"
    test_engine = create_app_engine(f"sqlite:///{db_file}")
    Base.metadata.create_all(bind=test_engine)
    TestingSessionLocal = sessionmaker(
        bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False
    )

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    db = TestingSessionLocal()
    seed_prepared_cases(db)
    db.close()

    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()
        test_engine.dispose()


def test_trb_js_001_case_and_profiles_load_cleanly() -> None:
    cases = list_prepared_cases()
    assert len(cases) >= 1

    case = get_prepared_case("TRB-JS-001")
    assert case is not None
    assert case.title == "The killing of Daenerys Targaryen"
    assert len(case.agreed_facts) == 8
    assert len(case.deliberation_questions) == 6
    assert len(case.evidence_boundary.allowed_sources) >= 1
    assert len(case.evidence_boundary.exclusions) >= 1

    advocates = get_advocate_profile_set(case.advocate_profile_set)
    assert advocates is not None
    assert len(advocates.advocates) == 4
    defense = [a for a in advocates.advocates if a.side == AdvocateSide.DEFENSE]
    prosecution = [a for a in advocates.advocates if a.side == AdvocateSide.PROSECUTION]
    assert len(defense) == 2
    assert len(prosecution) == 2

    judges = get_judge_profile_set(case.judge_profile_set)
    assert judges is not None
    assert len(judges.judges) == 3
    assert [j.thinker_basis for j in judges.judges] == [
        "Immanuel Kant",
        "John Stuart Mill",
        "Hannah Arendt",
    ]


def test_advocate_output_enforces_three_points_and_120_word_closing() -> None:
    valid = AdvocateOutput(
        position="The killing was justified as a last resort to prevent further mass slaughter.",
        argument=[
            "King's Landing burned after surrender bells rang.",
            "Daenerys announced plans for further similar conquests.",
            "No functioning public court remained to restrain Drogon.",
        ],
        strongest_point_against="Daenerys was unarmed and posed no immediate physical threat in the throne room.",
        strongest_point_answer="The danger came from her unchecked command over Drogon and armies, not a sword.",
        doubt="What if Tyrion or Jon could have persuaded her to stand down through public opposition?",
        closing=" ".join(["word"] * 120),
    )
    assert len(valid.closing.split()) == 120

    with pytest.raises(ValidationError):
        AdvocateOutput(
            position="The killing was justified.",
            argument=["Point 1", "Point 2", "Point 3"],
            strongest_point_against="No trial.",
            strongest_point_answer="No institutions existed.",
            doubt="Could restraint have worked?",
            closing=" ".join(["word"] * 121),
        )

    with pytest.raises(ValidationError):
        AdvocateOutput(
            position="The killing was justified.",
            argument=["Only one point"],
            strongest_point_against="No trial.",
            strongest_point_answer="No institutions existed.",
            doubt="Could restraint have worked?",
            closing="Short closing.",
        )


def test_judge_output_rejects_undecided_and_requires_two_reasons() -> None:
    valid = JudgeOutput(
        verdict=JudgeVerdict.NOT_JUSTIFIED,
        main_principle="Public lawful authority cannot be replaced by unilateral private execution.",
        reasons=[
            "Jon acted without public process or institutional mandate.",
            "Daenerys was not attacking him in the throne room.",
        ],
        strongest_objection="Institutions had collapsed after King's Landing fell.",
        strongest_objection_answer="Collapse of order does not grant one individual arbitrary lethal authority.",
        doubt="If Drogon were minutes away from attacking another city, necessity might outweigh lack of process.",
    )
    assert valid.verdict == JudgeVerdict.NOT_JUSTIFIED

    with pytest.raises(ValidationError):
        JudgeOutput(
            verdict="UNDECIDED",  # type: ignore[arg-type]
            main_principle="Principle",
            reasons=["Reason 1", "Reason 2"],
            strongest_objection="Objection",
            strongest_objection_answer="Answer",
            doubt="Doubt",
        )

    with pytest.raises(ValidationError):
        JudgeOutput(
            verdict=JudgeVerdict.JUSTIFIED,
            main_principle="Principle",
            reasons=["Only one reason"],
            strongest_objection="Objection",
            strongest_objection_answer="Answer",
            doubt="Doubt",
        )


def test_api_health_and_prepared_case_endpoints(seeded_client: TestClient) -> None:
    health = seeded_client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    cases_resp = seeded_client.get("/api/cases")
    assert cases_resp.status_code == 200
    assert any(c["case_id"] == "TRB-JS-001" for c in cases_resp.json())

    case_resp = seeded_client.get("/api/cases/TRB-JS-001")
    assert case_resp.status_code == 200
    assert case_resp.json()["decision_maker"] == "Jon Snow (Aegon Targaryen)"

    adv_resp = seeded_client.get("/api/cases/TRB-JS-001/advocates")
    assert adv_resp.status_code == 200
    assert len(adv_resp.json()["advocates"]) == 4

    judge_resp = seeded_client.get("/api/profiles/judges")
    assert judge_resp.status_code == 200
    assert len(judge_resp.json()["judges"]) == 3

    missing = seeded_client.get("/api/cases/NON-EXISTENT")
    assert missing.status_code == 404
