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
    assert {c["case_id"] for c in anon_list.json()} == {
        "TRB-JS-001",
        "TRB-HP-001",
        "TRB-TM-001",
        "TRB-RW-001",
    }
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


def test_structure_endpoint_and_custom_advocates_validation(db_session: Session) -> None:
    client = TestClient(app)

    # Structuring endpoint requires authentication
    assert (
        client.post(
            "/api/cases/structure",
            json={"description": "A city introduced facial recognition cameras across public spaces."},
        ).status_code
        == 401
    )

    _register_user(client, "story@example.com", "Storyteller")

    # INVALID_INPUT for gibberish/too short
    invalid_resp = client.post("/api/cases/structure", json={"description": "asdf"})
    assert invalid_resp.status_code == 200
    assert invalid_resp.json()["status"] == "INVALID_INPUT"
    assert invalid_resp.json()["draft"] is None

    # NEEDS_MORE_INFORMATION for brief description without conflict detail
    needs_resp = client.post(
        "/api/cases/structure",
        json={"description": "A manager changed our office policy on Monday morning."},
    )
    assert needs_resp.status_code == 200
    assert needs_resp.json()["status"] == "NEEDS_MORE_INFORMATION"
    assert 1 <= len(needs_resp.json()["clarifying_questions"]) <= 3
    assert needs_resp.json()["draft"] is None

    structured = client.post(
        "/api/cases/structure",
        json={
            "description": (
                "A city government introduced facial recognition cameras across public spaces to reduce crime. "
                "Some citizens believe it violates their privacy."
            ),
            "answers": {"decision_maker": "City Council"},
        },
    )
    assert structured.status_code == 200
    body = structured.json()
    assert body["status"] == "READY"
    assert body["is_mock"] is True
    assert body["provider"] == "mock"
    draft = body["draft"]
    assert draft["decision_maker"] == "City Council"
    assert len(draft["advocates"]) == 4
    # Must never reuse Jon Snow / Tyrion / Daenerys / Grey Worm
    names = {a["display_name"] for a in draft["advocates"]}
    assert "Jon Snow" not in names
    assert "Daenerys Targaryen" not in names

    # Persist custom case with custom advocates
    create_payload = {
        "title": draft["title"],
        "category": draft["category"],
        "summary": draft["summary"],
        "decision_maker": draft["decision_maker"],
        "central_question": draft["central_question"],
        "charge_or_action": draft["charge_or_action"],
        "background": draft["background"],
        "agreed_facts": draft["agreed_facts"],
        "disputed_claims": draft["disputed_claims"],
        "evidence_boundary": draft["evidence_boundary"],
        "deliberation_questions": draft["deliberation_questions"],
        "source_references": draft["source_references"],
        "custom_advocates": draft["advocates"],
    }
    created = client.post("/api/cases", json=create_payload)
    assert created.status_code == 201
    case_code = created.json()["case_id"]
    assert created.json()["is_confirmed"] is False

    # Advocates endpoint returns the stored case-specific advocates
    adv_resp = client.get(f"/api/cases/{case_code}/advocates")
    assert adv_resp.status_code == 200
    adv_names = [a["display_name"] for a in adv_resp.json()["advocates"]]
    assert "Public Safety Official" in adv_names
    assert "Civil Liberties Advocate" in adv_names

    # Unapproved case cannot start a Tribunal session
    blocked_session = client.post(
        "/api/sessions",
        json={
            "case_id": case_code,
            "mode": "SINGLE_MODEL_COURTROOM",
            "single_model_id": "mock/advocate-alpha",
        },
    )
    assert blocked_session.status_code == 400

    # Validation rejects unbalanced sides (e.g. 3 Defense, 1 Prosecution)
    bad_advs = [dict(a) for a in draft["advocates"]]
    bad_advs[2]["side"] = "DEFENSE"
    patched_bad = client.patch(f"/api/cases/{case_code}", json={"custom_advocates": bad_advs})
    assert patched_bad.status_code == 200
    bad_val = client.post(f"/api/cases/{case_code}/validate", json={"confirm": True})
    assert bad_val.status_code == 200
    assert bad_val.json()["valid"] is False
    assert any("two defense" in e.lower() for e in bad_val.json()["errors"])

    # Restore balanced advocates, validate, confirm, and run a full session
    client.patch(f"/api/cases/{case_code}", json={"custom_advocates": draft["advocates"]})
    ok_val = client.post(f"/api/cases/{case_code}/validate", json={"confirm": True})
    assert ok_val.status_code == 200
    assert ok_val.json()["valid"] is True

    sess = client.post(
        "/api/sessions",
        json={
            "case_id": case_code,
            "mode": "SINGLE_MODEL_COURTROOM",
            "single_model_id": "mock/advocate-alpha",
        },
    )
    assert sess.status_code == 201
    started = client.post(f"/api/sessions/{sess.json()['id']}/start")
    assert started.status_code == 200
    assert started.json()["status"] == "COMPLETED"
    adv_runs = [r["display_name"] for r in started.json()["agent_runs"] if r["role_type"] == "ADVOCATE"]
    assert "Public Safety Official" in adv_runs


def test_case_json_import_handles_fences_errors_and_advocate_balance(db_session: Session) -> None:
    client = TestClient(app)

    # Unauthenticated import blocked
    assert client.post("/api/cases/import", json={"raw_json": "{}"}).status_code == 401

    _register_user(client, "importer@example.com", "Importer")

    # Malformed JSON returns clear syntax error
    bad_syntax = client.post("/api/cases/import", json={"raw_json": "{not valid json"})
    assert bad_syntax.status_code == 200
    assert bad_syntax.json()["valid"] is False
    assert any("syntax" in e.lower() for e in bad_syntax.json()["errors"])

    # Valid JSON wrapped in markdown fences parses and maps cleanly
    fenced_payload = """Here is your case:
```json
{
  "title": "Curfew on campus lawns",
  "category": "Campus Policy",
  "summary": "University restricts shared lawns after 10 PM following noise complaints.",
  "decision_maker": "Dean of Students",
  "central_question": "Was the 10 PM lawn curfew justified?",
  "charge_or_action": "Imposed a blanket 10 PM curfew on all outdoor common lawns.",
  "background": "Students gather on lawns in the evenings. Some hostel residents reported late-night noise.",
  "agreed_facts": ["The lawns are shared spaces.", "The curfew applies to all students after 10 PM."],
  "disputed_claims": [{"topic": "Proportionality", "text": "A blanket curfew is fairer than noise warnings."}],
  "evidence_boundary": {
    "allowed_sources": ["Campus circular and resident statements"],
    "exclusions": ["Unverified social media rumors"]
  },
  "deliberation_questions": [{"topic": "Alternatives", "question": "Would targeted noise limits work better?"}],
  "source_references": [],
  "advocates": [
    {"display_name": "Dean of Students", "side": "DEFENSE", "task": "Defend consistent rules for student safety and quiet."},
    {"display_name": "Hostel Warden", "side": "DEFENSE", "task": "Protect sleep and exam preparation for residents."},
    {"display_name": "Student Council Rep", "side": "PROSECUTION", "task": "Challenge the blanket restriction as disproportionate."},
    {"display_name": "Cultural Club Lead", "side": "PROSECUTION", "task": "Defend shared community life and consultation."}
  ]
}
```"""
    ok_resp = client.post("/api/cases/import", json={"raw_json": fenced_payload})
    assert ok_resp.status_code == 200
    body = ok_resp.json()
    assert body["valid"] is True
    assert body["draft"]["title"] == "Curfew on campus lawns"
    assert len(body["draft"]["advocates"]) == 4

    # Unbalanced advocates rejected with explicit error
    unbalanced = fenced_payload.replace('"PROSECUTION"', '"DEFENSE"', 1)
    unbal_resp = client.post("/api/cases/import", json={"raw_json": unbalanced})
    assert unbal_resp.status_code == 200
    assert unbal_resp.json()["valid"] is False
    assert any("2 defense and 2 prosecution" in e.lower() for e in unbal_resp.json()["errors"])
