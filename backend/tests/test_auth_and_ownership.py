"""Tests for database seeding, authentication, invite codes, and ownership isolation."""

from collections.abc import Generator
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.config import settings
from app.db import Base, create_app_engine, get_db
from app.main import app
from app.models.entities import CaseRecord, TribunalSession, User, UserSession
from app.services.security import hash_password, hash_session_token, verify_password
from app.services.seeder import seed_prepared_cases


@pytest.fixture()
def test_db_session(tmp_path: Path) -> Generator[Session, None, None]:
    db_file = tmp_path / "test_tribunal.db"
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


def test_password_hashing_and_verification() -> None:
    hashed = hash_password("correct-horse-battery-staple")
    assert hashed.startswith("scrypt$")
    assert "correct-horse-battery-staple" not in hashed
    assert verify_password("correct-horse-battery-staple", hashed) is True
    assert verify_password("wrong-password", hashed) is False


def test_prepared_case_seeding_is_idempotent(test_db_session: Session) -> None:
    cases = test_db_session.scalars(select(CaseRecord)).all()
    assert len(cases) >= 1
    assert any(c.case_code == "TRB-JS-001" for c in cases)
    # Second call inserts nothing new
    assert seed_prepared_cases(test_db_session) == 0


def test_register_login_me_logout_and_secret_redaction(test_db_session: Session) -> None:
    client = TestClient(app)

    # Unauthenticated request to private endpoints must return 401
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/sessions").status_code == 401

    # Register
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "Alice@Example.com",
            "display_name": "Alice",
            "password": "StrongPassword123",
        },
    )
    assert reg.status_code == 201
    reg_body = reg.json()
    assert reg_body["user"]["email"] == "alice@example.com"
    assert "password" not in reg.text
    assert "password_hash" not in reg.text
    assert "token_hash" not in reg.text

    # Duplicate email rejected
    dup = client.post(
        "/api/auth/register",
        json={
            "email": "alice@example.com",
            "display_name": "Alice 2",
            "password": "StrongPassword123",
        },
    )
    assert dup.status_code == 409

    # Authenticated /me succeeds via cookie
    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["email"] == "alice@example.com"

    # Logout invalidates session
    out = client.post("/api/auth/logout")
    assert out.status_code == 200
    assert client.get("/api/auth/me").status_code == 401

    # Wrong password rejected
    bad_login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "wrong"},
    )
    assert bad_login.status_code == 401

    # Valid login restores /me
    good_login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "StrongPassword123"},
    )
    assert good_login.status_code == 200
    assert client.get("/api/auth/me").status_code == 200


def test_invite_code_enforcement_when_configured(
    test_db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settings, "invite_code", "PLAKSHA-2026")
    client = TestClient(app)

    missing_code = client.post(
        "/api/auth/register",
        json={
            "email": "bob@example.com",
            "display_name": "Bob",
            "password": "StrongPassword123",
        },
    )
    assert missing_code.status_code == 403

    valid_code = client.post(
        "/api/auth/register",
        json={
            "email": "bob@example.com",
            "display_name": "Bob",
            "password": "StrongPassword123",
            "invite_code": "PLAKSHA-2026",
        },
    )
    assert valid_code.status_code == 201


def test_user_a_cannot_access_user_b_private_session(test_db_session: Session) -> None:
    client_a = TestClient(app)
    client_b = TestClient(app)

    reg_a = client_a.post(
        "/api/auth/register",
        json={"email": "usera@example.com", "display_name": "User A", "password": "Password123"},
    )
    reg_b = client_b.post(
        "/api/auth/register",
        json={"email": "userb@example.com", "display_name": "User B", "password": "Password123"},
    )
    assert reg_a.status_code == 201
    assert reg_b.status_code == 201

    user_b_id = reg_b.json()["user"]["id"]
    case = test_db_session.scalar(select(CaseRecord).where(CaseRecord.case_code == "TRB-JS-001"))
    assert case is not None

    session_b = TribunalSession(
        owner_user_id=user_b_id,
        case_id=case.id,
        case_version=case.version,
        case_snapshot={"case_id": case.case_code},
        mode="SINGLE_MODEL_COURTROOM",
        model_assignments={"advocate_1": "mock/model-a"},
        status="DRAFT",
    )
    test_db_session.add(session_b)
    test_db_session.commit()

    # User B sees own session
    list_b = client_b.get("/api/sessions")
    assert list_b.status_code == 200
    assert len(list_b.json()) == 1
    assert list_b.json()[0]["id"] == session_b.id
    assert client_b.get(f"/api/sessions/{session_b.id}").status_code == 200

    # User A sees empty list and gets 403 on User B's session
    list_a = client_a.get("/api/sessions")
    assert list_a.status_code == 200
    assert list_a.json() == []
    assert client_a.get(f"/api/sessions/{session_b.id}").status_code == 403


def test_expired_session_cookie_is_rejected(test_db_session: Session) -> None:
    user = User(
        email="expired@example.com",
        display_name="Expired User",
        password_hash=hash_password("Password123"),
    )
    test_db_session.add(user)
    test_db_session.flush()

    raw_token = "expired-raw-token-value"
    expired_session = UserSession(
        user_id=user.id,
        token_hash=hash_session_token(raw_token),
        expires_at=datetime.now(timezone.utc) - timedelta(minutes=5),
    )
    test_db_session.add(expired_session)
    test_db_session.commit()

    client = TestClient(app)
    client.cookies.set("tribunal_session", raw_token)
    assert client.get("/api/auth/me").status_code == 401
