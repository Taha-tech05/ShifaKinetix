"""Email and password sign-in: hashing, sign-up, sign-in, lockout, sign-out and the doctor command."""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text, update

from app import accounts, db
from app.api import create_app

PASSWORD = "correct horse 42"


@pytest.fixture
def api(tmp_path):
    app = create_app(f"sqlite:///{tmp_path / 'a.db'}", dev_login=False)
    with TestClient(app) as client:
        yield client
    app.state.engine.dispose()


def register(api, email="Ana@Example.com", password=PASSWORD, **extra):
    return api.post("/auth/register", json={"email": email, "password": password, **extra})


def login(api, email="ana@example.com", password=PASSWORD):
    return api.post("/auth/login", json={"email": email, "password": password})


def bearer(reply):
    return {"Authorization": f"Bearer {reply.json()['token']}"}


# ---------------------------------------------------------------- hashing

def test_a_password_is_stored_as_a_salted_hash_and_verifies():
    stored = accounts.hash_password(PASSWORD)
    assert stored.startswith("scrypt$") and PASSWORD not in stored
    assert accounts.verify_password(PASSWORD, stored) and not accounts.verify_password(PASSWORD + "x", stored)
    assert accounts.hash_password(PASSWORD) != stored  # a fresh salt every time


@pytest.mark.parametrize("stored", ["", "x", "scrypt$1$2", "bcrypt$1$1$1$00$00", "scrypt$a$b$c$zz$yy", None, 5])
def test_a_malformed_stored_hash_is_simply_not_a_match(stored):
    assert accounts.verify_password(PASSWORD, stored) is False


@pytest.mark.parametrize("raw,ok", [("a@b.co", True), ("  Ana@Example.COM ", True), ("no-at-sign", False), ("a@b", False),
                                    ("", False), (None, False), (5, False), ("a b@c.de", False), ("x" * 250 + "@a.bc", False)])
def test_email_checking(raw, ok):
    if ok:
        assert accounts.normalise_email(raw) == raw.strip().lower()
    else:
        with pytest.raises(accounts.AccountError) as caught:
            accounts.normalise_email(raw)
        assert caught.value.code == "EMAIL_INVALID"


@pytest.mark.parametrize("password", ["short", "x" * 129, "", None, 12345678, "ana@example.com", " ANA@example.com "])
def test_password_rules(password):
    with pytest.raises(accounts.AccountError) as caught:
        accounts.check_password_rules(password, "ana@example.com")
    assert caught.value.code == "PASSWORD_INVALID"


# ---------------------------------------------------------------- sign-up

def test_a_patient_can_sign_up_and_use_the_token(api):
    reply = register(api, displayName="Ana")
    assert reply.status_code == 200
    body = reply.json()
    assert body["user"]["role"] == "patient" and body["user"]["displayName"] == "Ana" and body["tokenType"] == "Bearer"
    assert api.get("/auth/me", headers=bearer(reply)).json()["id"] == body["user"]["id"]


def test_the_password_is_never_stored_and_the_email_is_lower_case(api):
    register(api)
    with api.app.state.engine.connect() as c:
        row = c.execute(select(db.credentials)).mappings().one()
    assert row["email"] == "ana@example.com" and PASSWORD not in row["password_hash"]


@pytest.mark.parametrize("extra", [{"role": "doctor"}, {"role": "doctor", "userId": "doctor-1"}, {"isDoctor": True}])
def test_nobody_can_sign_up_as_a_doctor_through_the_api(api, extra):
    reply = register(api, **extra)
    assert reply.status_code == 200 and reply.json()["user"]["role"] == "patient"
    assert api.get("/doctor/threads", headers=bearer(reply)).status_code == 403


def test_the_same_email_cannot_register_twice_whatever_its_case(api):
    assert register(api).status_code == 200
    again = register(api, email="ANA@example.com")
    assert again.status_code == 409 and again.json()["detail"]["code"] == "EMAIL_TAKEN"


@pytest.mark.parametrize("body", [{}, {"email": "ana@example.com"}, {"password": PASSWORD},
                                  {"email": "nope", "password": PASSWORD}, {"email": "ana@example.com", "password": "short"}])
def test_a_bad_sign_up_is_rejected_and_creates_nothing(api, body):
    assert api.post("/auth/register", json=body).status_code == 422
    with api.app.state.engine.connect() as c:
        assert c.execute(text("SELECT COUNT(*) FROM credentials")).scalar() == 0
        assert c.execute(text("SELECT COUNT(*) FROM users")).scalar() == 0


# ---------------------------------------------------------------- sign-in

def test_sign_in_with_the_right_password_gives_a_working_token(api):
    register(api)
    reply = login(api, email="  ANA@example.com ")
    assert reply.status_code == 200 and api.get("/auth/me", headers=bearer(reply)).status_code == 200


def test_wrong_password_and_unknown_email_get_the_same_answer(api):
    register(api)
    wrong, unknown = login(api, password="not the password"), login(api, email="nobody@example.com")
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json() and wrong.json()["detail"]["code"] == "BAD_CREDENTIALS"
    assert wrong.headers["www-authenticate"] == "Bearer"


@pytest.mark.parametrize("body", [{}, {"email": "ana@example.com"}, {"email": 5, "password": 5},
                                  {"email": "ana@example.com", "password": ["x"]}, {"email": "ana@example.com", "password": "x" * 5000}])
def test_a_malformed_sign_in_is_just_a_failed_sign_in(api, body):
    register(api)
    assert api.post("/auth/login", json=body).status_code == 401


def test_an_unknown_email_still_costs_a_password_check(api, monkeypatch):
    calls = []
    real = accounts.verify_password
    monkeypatch.setattr(accounts, "verify_password", lambda p, s: calls.append(s) or real(p, s))
    login(api, email="nobody@example.com")
    assert calls == [accounts._DUMMY_HASH]


# ---------------------------------------------------------------- lockout

def test_five_wrong_passwords_lock_the_account_even_for_the_right_one(api):
    register(api)
    for _ in range(accounts.MAX_FAILS):
        assert login(api, password="wrong password").status_code == 401
    locked = login(api)  # the correct password
    assert locked.status_code == 429 and locked.json()["detail"]["code"] == "ACCOUNT_LOCKED"


def test_failed_attempts_are_counted_across_requests_not_rolled_back(api):
    register(api)
    for _ in range(3):
        login(api, password="wrong password")
    with api.app.state.engine.connect() as c:
        assert c.execute(select(db.credentials.c.failed_attempts)).scalar() == 3


def test_a_successful_sign_in_resets_the_count(api):
    register(api)
    for _ in range(accounts.MAX_FAILS - 1):
        login(api, password="wrong password")
    assert login(api).status_code == 200
    for _ in range(accounts.MAX_FAILS - 1):
        assert login(api, password="wrong password").status_code == 401  # not locked: the count started again
    assert login(api).status_code == 200


def test_the_lock_ends_after_the_lock_time(api):
    register(api)
    for _ in range(accounts.MAX_FAILS):
        login(api, password="wrong password")
    with api.app.state.engine.begin() as c:
        c.execute(update(db.credentials).values(locked_until=datetime.now(UTC) - timedelta(seconds=1)))
    assert login(api).status_code == 200


def test_a_locked_account_does_not_lock_other_accounts(api):
    register(api)
    register(api, email="bo@example.com")
    for _ in range(accounts.MAX_FAILS):
        login(api, password="wrong password")
    assert login(api, email="bo@example.com").status_code == 200


# ---------------------------------------------------------------- sign-out

def test_signing_out_ends_the_session(api):
    headers = bearer(register(api))
    assert api.get("/auth/me", headers=headers).status_code == 200
    assert api.post("/auth/logout", headers=headers).json() == {"status": "signed_out"}
    assert api.get("/auth/me", headers=headers).status_code == 401


def test_signing_out_one_session_leaves_the_others(api):
    first, second = bearer(register(api)), bearer(login(api))
    api.post("/auth/logout", headers=first)
    assert api.get("/auth/me", headers=second).status_code == 200


def test_sign_out_needs_a_token(api):
    assert api.post("/auth/logout").status_code == 401


# ---------------------------------------------------------------- doctors: command line only

def test_the_command_creates_a_doctor_who_can_sign_in_and_reach_doctor_routes(tmp_path, monkeypatch, capsys):
    url = f"sqlite:///{tmp_path / 'd.db'}"
    monkeypatch.setenv("DATABASE_URL", url)
    answers = iter(["doctor password 1", "doctor password 1"])
    monkeypatch.setattr("getpass.getpass", lambda prompt="": next(answers))
    assert accounts.main(["create-doctor", "Dr@Clinic.org", "Dr", "Khan"]) == 0
    assert "Doctor account created" in capsys.readouterr().out
    app = create_app(url, dev_login=False)
    with TestClient(app) as client:
        reply = client.post("/auth/login", json={"email": "dr@clinic.org", "password": "doctor password 1"})
        assert reply.status_code == 200 and reply.json()["user"]["role"] == "doctor"
        assert client.get("/doctor/threads", headers=bearer(reply)).status_code == 200
    app.state.engine.dispose()


def test_the_command_rejects_mismatched_passwords_and_bad_usage(tmp_path, monkeypatch, capsys):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'e.db'}")
    answers = iter(["first password", "second password"])
    monkeypatch.setattr("getpass.getpass", lambda prompt="": next(answers))
    assert accounts.main(["create-doctor", "dr@clinic.org"]) == 1
    assert accounts.main([]) == 2 and accounts.main(["create-patient", "a@b.co"]) == 2


def test_the_command_refuses_a_weak_password_and_a_taken_email(tmp_path, monkeypatch, capsys):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'f.db'}")
    for password, code in (("short", "PASSWORD_INVALID"), ("long enough one", None), ("long enough one", "EMAIL_TAKEN")):
        answers = iter([password, password])
        monkeypatch.setattr("getpass.getpass", lambda prompt="", answers=answers: next(answers))
        assert accounts.main(["create-doctor", "dr@clinic.org"]) == (0 if code is None else 1)
        if code:
            assert code in capsys.readouterr().out


def test_dev_login_is_still_off_unless_enabled(api):
    assert api.post("/auth/dev-login", json={"userId": "x", "role": "doctor"}).status_code == 404
