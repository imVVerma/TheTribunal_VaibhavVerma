"""Tests for Case Library, Case Builder CRUD, duplication, validation, and case ownership."""

from collections.abc import Generator
from pathlib import Path

from fastapi.testclient import TestClient
import pytest
from sqlalchemy.orm import Session, sessionmaker

from app.db import Base, create_app_engine, get_db
from app.main import app
from app.services.seeder import seed_prepared_cases


@pytest.fixture()
def db_session(tmp_path: Path) -> Generator[Session, None, None]:
    db_file = tmp_path / "cases_crud_test.db"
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
    try:
        seed_prepared_cases(db)
        yield db
    finally:
        db.close()
        app.dependency_overrides.clear()
        test_engine.dispose()


def _sample_case_payload() -> dict:
    return {
        "title": "The Evacuation Order at Sector 7",
        "category": "Emergency Ethics",
        "summary": "A regional commander ordered an immediate forced evacuation before storm data was fully confirmed.",
        "decision_maker": "Commander Priya Nair",
        "central_question": "Was Commander Nair justified in ordering the forced evacuation without waiting for full confirmation?",
        "charge_or_action": "Ordered an immediate mandatory evacuation affecting 40,000 residents based on an early sensor spike.",
        "background": "A severe storm was approaching the coast while two of three coastal buoys were offline.",
        "agreed_facts": [
            {"id": "f1", "text": "One coastal buoy recorded rapid pressure drop at 02:00."},
            {"id": "f2", "text": "Two other buoys were offline due to maintenance."},
        ],
        "disputed_claims": [
            {
                "id": "c1",
                "topic": "Delay risk",
                "text": "Waiting two more hours would have trapped residents on flooded causeways.",
            }
        ],
        "evidence_boundary": {
            "allowed_sources": ["Official weather logs prior to 02:30", "Evacuation order transcript"],
            "exclusions": ["Post-storm satellite estimates discovered the next morning"],
            "rules_for_using_evidence": ["Distinguish confirmed sensor readings from projections."],
        },
        "deliberation_questions": [
            {
                "topic": "Urgency",
                "question": "Was the available evidence strong enough to justify immediate coercion?",
            }
        ],
        "source_references": ["Scenario Case Note 2026"],
    }


def _register_user(client: TestClient, email: str, name: str) -> None:
    resp = client.post(
        "/api/auth/register",
        json={"email": email, "display_name": name, "password": "Password123"},
    )
    assert resp.status_code == 201


def test_case_builder_lifecycle_validation_and_version_bump(db_session: Session) -> None:
    client = TestClient(app)

    # Unauthenticated creation is blocked
    assert client.post("/api/cases", json=_sample_case_payload()).status_code == 401

    _register_user(client, "builder@example.com", "Builder")

    created = client.post("/api/cases", json=_sample_case_payload())
    assert created.status_code == 201
    case_data = created.json()
    case_code = case_data["case_id"]
    assert case_data["case_type"] == "USER_CREATED"
    assert case_data["is_confirmed"] is False
    assert case_data["version"] == "1.0"
    assert case_data["advocate_profile_set"] == "generic_advocates"

    # Generic advocates resolve for custom case
    adv = client.get(f"/api/cases/{case_code}/advocates")
    assert adv.status_code == 200
    assert len(adv.json()["advocates"]) == 4

    # Validate and confirm
    val_resp = client.post(f"/api/cases/{case_code}/validate", json={"confirm": True})
    assert val_resp.status_code == 200
    val_body = val_resp.json()
    assert val_body["valid"] is True
    assert val_body["is_confirmed"] is True
    assert "does not independently verify" in val_body["disclaimer"]

    # Editing after confirmation bumps minor version and requires re-confirmation
    patched = client.patch(
        f"/api/cases/{case_code}",
        json={"title": "The Evacuation Order at Sector 7 (Revised)"},
    )
    assert patched.status_code == 200
    assert patched.json()["version"] == "1.1"
    assert patched.json()["is_confirmed"] is False


def test_validation_rejects_identical_agreed_fact_and_disputed_claim(db_session: Session) -> None:
    client = TestClient(app)
    _register_user(client, "validator@example.com", "Validator")

    payload = _sample_case_payload()
    payload["disputed_claims"] = [
        {
            "id": "c-dup",
            "topic": "Overlap",
            "text": "One coastal buoy recorded rapid pressure drop at 02:00.",
        }
    ]
    created = client.post("/api/cases", json=payload)
    assert created.status_code == 201
    case_code = created.json()["case_id"]

    val_resp = client.post(f"/api/cases/{case_code}/validate", json={"confirm": True})
    assert val_resp.status_code == 200
    body = val_resp.json()
    assert body["valid"] is False
    assert body["is_confirmed"] is False
    assert any("distinct" in err.lower() for err in body["errors"])


def test_duplicate_prepared_case_preserves_original_and_enforces_ownership(
    db_session: Session,
) -> None:
    owner_client = TestClient(app)
    other_client = TestClient(app)

    _register_user(owner_client, "owner@example.com", "Owner")
    _register_user(other_client, "other@example.com", "Other")

    # Canonical prepared case cannot be mutated directly
    assert (
        owner_client.patch("/api/cases/TRB-JS-001", json={"title": "Hacked Title"}).status_code
        == 403
    )

    # Duplicating creates a CUSTOMIZED_COPY owned by owner
    dup = owner_client.post("/api/cases/TRB-JS-001/duplicate")
    assert dup.status_code == 201
    copy_data = dup.json()
    copy_code = copy_data["case_id"]
    assert copy_data["case_type"] == "CUSTOMIZED_COPY"
    assert copy_data["source_case_id"] is not None
    assert copy_data["is_confirmed"] is False
    assert copy_data["advocate_profile_set"] == "trb-js-001_advocates"

    # Original prepared case stays intact
    orig = owner_client.get("/api/cases/TRB-JS-001")
    assert orig.status_code == 200
    assert orig.json()["title"] == "The killing of Daenerys Targaryen"

    # Owner can edit copy
    edited = owner_client.patch(f"/api/cases/{copy_code}", json={"title": "Jon Snow Custom Variant"})
    assert edited.status_code == 200
    assert edited.json()["title"] == "Jon Snow Custom Variant"

    # Other user cannot list, read, update, duplicate, validate, or read advocates of owner's private copy
    other_list = other_client.get("/api/cases")
    assert other_list.status_code == 200
    assert all(c["case_id"] != copy_code for c in other_list.json())

    assert other_client.get(f"/api/cases/{copy_code}").status_code == 403
    assert other_client.patch(f"/api/cases/{copy_code}", json={"title": "Nope"}).status_code == 403
    assert other_client.post(f"/api/cases/{copy_code}/duplicate").status_code == 403
    assert other_client.post(f"/api/cases/{copy_code}/validate", json={"confirm": True}).status_code == 403
    assert other_client.get(f"/api/cases/{copy_code}/advocates").status_code == 403

    # Unauthenticated visitor only sees prepared cases, not private copies
    anon = TestClient(app)
    anon_list = anon.get("/api/cases")
    assert anon_list.status_code == 200
    assert [c["case_id"] for c in anon_list.json()] == ["TRB-JS-001"]
    assert anon.get(f"/api/cases/{copy_code}").status_code == 401


def test_delete_case_protects_base_and_enforces_ownership(db_session: Session) -> None:
    owner_client = TestClient(app)
    other_client = TestClient(app)

    _register_user(owner_client, "del-owner@example.com", "Owner")
    _register_user(other_client, "del-other@example.com", "Other")

    # Base prepared case can never be deleted
    assert owner_client.delete("/api/cases/TRB-JS-001").status_code == 403

    # Duplicate creates a deletable copy
    dup = owner_client.post("/api/cases/TRB-JS-001/duplicate")
    assert dup.status_code == 201
    copy_code = dup.json()["case_id"]

    # Another user cannot delete it
    assert other_client.delete(f"/api/cases/{copy_code}").status_code == 403

    # Unauthenticated visitor cannot delete it
    anon = TestClient(app)
    assert anon.delete(f"/api/cases/{copy_code}").status_code == 401

    # Owner deletes the copy successfully
    deleted = owner_client.delete(f"/api/cases/{copy_code}")
    assert deleted.status_code == 200
    assert deleted.json()["case_id"] == copy_code
    assert owner_client.get(f"/api/cases/{copy_code}").status_code == 404

    # Base case remains intact
    assert owner_client.get("/api/cases/TRB-JS-001").status_code == 200
