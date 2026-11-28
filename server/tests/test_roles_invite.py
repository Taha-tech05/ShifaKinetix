# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""Roles and invite-code sign-up (task S9). Draft, awaiting clinician review. Demo only.

Three things are pinned here:
  1. who may read an intake is an ALLOW-LIST (patient: own; doctor: any; everyone else: refused), so a new role sees nothing by accident;
  2. the physiotherapist role can sign in but is refused on EVERY other route, checked by walking all the routes of the app;
  3. a secret invite code, never the request, decides a doctor or a physiotherapist; wrong codes are refused the same way, counted and
     locked, and the code never appears in a response, a log, the audit log or any table.
"""

import json
import logging

import pytest
from fastapi.routing import APIRoute
from sqlalchemy import insert, inspect
from sqlalchemy import text as sql
from test_api import answer, api, complete_screen, doctor, login, patient, send  # noqa: F401

from app import accounts, db, store

DOCTOR_CODE = "doctor-code-for-tests-7QX2"
PHYSIO_CODE = "physio-code-for-tests-9ZK4"
INTAKE = "role-1"
PASSWORD = "correct horse 42"


@pytest.fixture
def codes(monkeypatch):
    monkeypatch.setenv(accounts.DOCTOR_CODE_ENV, DOCTOR_CODE)
    monkeypatch.setenv(accounts.PHYSIO_CODE_ENV, PHYSIO_CODE)


def bearer(reply):
    return {"Authorization": f"Bearer {reply.json()['token']}"}


def register(api, email="new@example.org", **extra):
    return api.post("/auth/register", json={"email": email, "password": PASSWORD, "displayName": "N", **extra})


@pytest.fixture
def physio(api):
    return login(api, "physio-1", "physiotherapist")


def credentials_count(api):
    with api.app.state.engine.connect() as c:
        return c.execute(sql("SELECT COUNT(*) FROM credentials")).scalar_one()


# ---------------------------------------------------------------- 1. the allow-list

def test_the_roles_are_patient_doctor_and_physiotherapist():
    assert store.ROLES == ("patient", "doctor", "physiotherapist")


def test_a_physiotherapist_can_sign_in_and_see_only_themselves(api, physio):
    me = api.get("/auth/me", headers=physio).json()
    assert me["role"] == "physiotherapist" and me["id"] == "physio-1"


def test_patients_and_doctors_still_read_what_they_always_could(api, patient, doctor):
    complete_screen(api, patient, INTAKE)
    assert api.get(f"/intakes/{INTAKE}/gate", headers=patient).status_code == 200
    assert api.get(f"/intakes/{INTAKE}/gate", headers=doctor).status_code == 200
    other = login(api, "patient-2", "patient")
    assert api.get(f"/intakes/{INTAKE}/gate", headers=other).status_code == 403  # not their intake
    assert api.get("/intakes/missing/gate", headers=doctor).status_code == 404


def make_user_with_role(api, role):
    """A user whose role the server does not know, made straight in the database (the API refuses to make one)."""
    with api.app.state.engine.begin() as c:
        c.execute(insert(db.users).values(id=f"odd-{role}", role=role, display_name=""))
        token, _ = store.create_session(c, f"odd-{role}")
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.parametrize("role", ["nurse", "admin", "Doctor", "DOCTOR", "doctor ", "", "patient2", "root"])
def test_an_unknown_role_is_never_treated_as_a_doctor(api, patient, role):
    complete_screen(api, patient, INTAKE)
    odd = make_user_with_role(api, role)
    for path in (f"/intakes/{INTAKE}/gate", f"/intakes/{INTAKE}/report", f"/intakes/{INTAKE}/chat", f"/intakes/{INTAKE}/check-ins"):
        reply = api.get(path, headers=odd)
        assert reply.status_code == 403 and reply.json()["detail"]["code"] in ("ROLE_NOT_ALLOWED",), (role, path, reply.text)
    assert api.get(f"/intakes/{INTAKE}/doctor-report", headers=odd).status_code == 403
    assert api.get("/doctor/threads", headers=odd).status_code == 403


def test_the_refusal_comes_before_any_lookup_so_intake_ids_cannot_be_probed(api, patient, physio):
    complete_screen(api, patient, INTAKE)
    real = api.get(f"/intakes/{INTAKE}/gate", headers=physio)
    missing = api.get("/intakes/no-such-intake/gate", headers=physio)
    assert real.status_code == missing.status_code == 403 and real.json() == missing.json()


# ---------------------------------------------------------------- 2. the physiotherapist is refused everywhere else

OPEN_ROUTES = {"/health", "/auth/register", "/auth/login", "/auth/logout", "/auth/me", "/auth/dev-login",
               "/openapi.json", "/docs", "/docs/oauth2-redirect", "/redoc"}


def concrete(path):
    for name in ("intake_id", "match_id"):
        path = path.replace("{" + name + "}", "1" if name == "match_id" else INTAKE)
    return path


def test_a_physiotherapist_is_refused_on_every_route_that_needs_a_role(api, patient, doctor, physio):
    """Every route of the app is walked, so a route added later is covered without anyone remembering to add it here."""
    complete_screen(api, patient, INTAKE)
    api.post(f"/intakes/{INTAKE}/chat", json={"text": "my shoulder hurts"}, headers=patient)
    checked = []
    for route in api.app.routes:
        if not isinstance(route, APIRoute) or route.path in OPEN_ROUTES:
            continue
        for method in sorted(route.methods - {"HEAD", "OPTIONS"}):
            reply = api.request(method, concrete(route.path), json={}, headers=physio)
            assert reply.status_code == 403, f"{method} {route.path} gave {reply.status_code}: a physiotherapist must be refused"
            checked.append((method, route.path))
    assert len(checked) >= 17, checked  # all 17 route+method pairs that need a role today (sync, reads, chat, doctor, matcher, check-in)
    paths = {p for _, p in checked}
    assert {"/sync/answers", "/intakes/{intake_id}/doctor-report", "/doctor/threads", "/answers/match", "/intakes/{intake_id}/chat"} <= paths


def test_the_same_walk_with_no_token_is_401_so_the_walk_is_not_passing_for_a_wrong_reason(api):
    for route in api.app.routes:
        if isinstance(route, APIRoute) and route.path not in OPEN_ROUTES:
            for method in sorted(route.methods - {"HEAD", "OPTIONS"}):
                assert api.request(method, concrete(route.path), json={}).status_code == 401, (method, route.path)


def test_the_physiotherapist_is_refused_even_on_their_own_made_up_intake(api, physio):
    reply = api.post(f"/intakes/mine/chat", json={"text": "hello"}, headers=physio)  # noqa: F541
    assert reply.status_code == 403


# ---------------------------------------------------------------- 3. sign-up with a code

def test_without_a_code_a_patient_is_made_as_before(api, codes):
    reply = register(api)
    assert reply.status_code == 200 and reply.json()["user"]["role"] == "patient"
    assert register(api, "two@example.org", inviteCode=None).json()["user"]["role"] == "patient"  # null is "no code"


def test_the_doctor_code_makes_a_doctor_who_can_reach_doctor_routes(api, codes):
    reply = register(api, "dr@example.org", inviteCode=DOCTOR_CODE)
    assert reply.status_code == 200 and reply.json()["user"]["role"] == "doctor"
    assert api.get("/doctor/threads", headers=bearer(reply)).status_code == 200
    signed_in = api.post("/auth/login", json={"email": "dr@example.org", "password": PASSWORD})
    assert signed_in.json()["user"]["role"] == "doctor"


def test_the_physio_code_makes_a_physiotherapist_who_gets_nothing(api, codes):
    reply = register(api, "pt@example.org", inviteCode=PHYSIO_CODE)
    assert reply.status_code == 200 and reply.json()["user"]["role"] == "physiotherapist"
    assert api.get("/doctor/threads", headers=bearer(reply)).status_code == 403
    assert api.get("/intakes/x/gate", headers=bearer(reply)).status_code == 403
    assert api.get("/auth/me", headers=bearer(reply)).json()["role"] == "physiotherapist"


def test_a_leaked_physio_code_cannot_make_a_doctor_and_the_other_way_round(api, codes):
    assert register(api, "a@example.org", inviteCode=PHYSIO_CODE).json()["user"]["role"] == "physiotherapist"
    assert register(api, "b@example.org", inviteCode=DOCTOR_CODE).json()["user"]["role"] == "doctor"


@pytest.mark.parametrize("extra", [{"role": "doctor"}, {"role": "physiotherapist"}, {"isDoctor": True}, {"userId": "x", "role": "doctor"}])
def test_a_role_in_the_request_is_ignored(api, codes, extra):
    assert register(api, **extra).json()["user"]["role"] == "patient"
    assert register(api, "c@example.org", inviteCode=PHYSIO_CODE, **extra).json()["user"]["role"] == "physiotherapist"  # the code decides


@pytest.mark.parametrize("bad", ["wrong-code-entirely-1", DOCTOR_CODE + "x", DOCTOR_CODE[:-1], DOCTOR_CODE.upper(), " " + DOCTOR_CODE,
                                 "", "   ", 0, 1, True, False, [DOCTOR_CODE], {"code": DOCTOR_CODE}, 3.5])
def test_a_wrong_code_is_a_plain_403_and_nothing_is_created(api, codes, bad):
    before = credentials_count(api)
    reply = register(api, "bad@example.org", inviteCode=bad)
    assert reply.status_code == 403 and reply.json()["detail"]["code"] == "INVITE_CODE_INVALID"
    assert credentials_count(api) == before
    assert api.post("/auth/login", json={"email": "bad@example.org", "password": PASSWORD}).status_code == 401  # no account, not even a patient


def test_every_wrong_code_gets_exactly_the_same_answer(api, codes):
    answers = {json.dumps(register(api, f"w{i}@example.org", inviteCode=code).json(), sort_keys=True)
               for i, code in enumerate(["nope-nope-nope-1", DOCTOR_CODE + "!", PHYSIO_CODE[:-2], ""])}
    assert len(answers) == 1  # the answer never says which code was close or which role it was for


def test_a_code_that_is_not_set_unlocks_nothing_even_for_an_empty_or_matching_guess(api, monkeypatch):
    for name in (accounts.DOCTOR_CODE_ENV, accounts.PHYSIO_CODE_ENV):
        monkeypatch.delenv(name, raising=False)
    for number, guess in enumerate(("", "None", "null", "unset")):  # four guesses: one under the lock limit
        assert register(api, f"u{number}@example.org", inviteCode=guess).status_code == 403
    assert register(api, "plain@example.org").json()["user"]["role"] == "patient"  # patients are never affected


def test_a_code_that_is_set_but_empty_unlocks_nothing(api, monkeypatch):
    monkeypatch.setenv(accounts.DOCTOR_CODE_ENV, "")
    monkeypatch.setenv(accounts.PHYSIO_CODE_ENV, "")
    for number, guess in enumerate(("", "0", "undefined")):
        assert register(api, f"e{number}@example.org", inviteCode=guess).status_code == 403


def test_one_role_can_be_configured_without_the_other(api, monkeypatch):
    monkeypatch.setenv(accounts.DOCTOR_CODE_ENV, DOCTOR_CODE)
    monkeypatch.delenv(accounts.PHYSIO_CODE_ENV, raising=False)
    assert register(api, "d@example.org", inviteCode=DOCTOR_CODE).json()["user"]["role"] == "doctor"
    assert register(api, "p@example.org", inviteCode=PHYSIO_CODE).status_code == 403


def test_a_code_shorter_than_the_minimum_counts_as_not_set(api, monkeypatch):
    weak = "short-code"
    assert len(weak) < accounts.MIN_INVITE_CODE
    monkeypatch.setenv(accounts.DOCTOR_CODE_ENV, weak)
    assert register(api, "weak@example.org", inviteCode=weak).status_code == 403


def test_if_both_codes_are_the_same_neither_works(api, monkeypatch):
    """A leaked physiotherapist code must never be able to make a doctor: an ambiguous setting fails closed."""
    monkeypatch.setenv(accounts.DOCTOR_CODE_ENV, DOCTOR_CODE)
    monkeypatch.setenv(accounts.PHYSIO_CODE_ENV, DOCTOR_CODE)
    assert register(api, "same@example.org", inviteCode=DOCTOR_CODE).status_code == 403


def test_the_password_rules_still_apply_with_a_correct_code_and_nothing_is_made(api, codes):
    before = credentials_count(api)
    reply = api.post("/auth/register", json={"email": "weakpw@example.org", "password": "short", "inviteCode": DOCTOR_CODE})
    assert reply.status_code == 422 and credentials_count(api) == before
    taken = register(api, "taken@example.org")
    assert taken.status_code == 200
    assert register(api, "taken@example.org", inviteCode=DOCTOR_CODE).status_code == 409  # a code cannot take over an existing account


def test_both_codes_are_always_compared_in_constant_time(api, codes, monkeypatch):
    seen = []
    real = accounts.hmac.compare_digest
    monkeypatch.setattr(accounts.hmac, "compare_digest", lambda a, b: seen.append((len(a), len(b))) or real(a, b))
    # a match on the FIRST code, a match on the SECOND code and a match on neither: all three compare BOTH codes, with no early exit
    for number, code in enumerate((DOCTOR_CODE, PHYSIO_CODE, "matches-neither-code-99")):
        seen.clear()
        register(api, f"t{number}@example.org", inviteCode=code)
        assert len(seen) == 2 and all(a == b == 32 for a, b in seen), (code, seen)  # both compared, two equal-length digests
    seen.clear()
    monkeypatch.delenv(accounts.PHYSIO_CODE_ENV)
    register(api, "t2@example.org", inviteCode="anything-at-all-123")
    assert len(seen) >= 2  # an unset code is still compared (against random bytes), so the time does not say what is configured


# ---------------------------------------------------------------- the lock

class Clock:
    def __init__(self):
        self.now = 1000.0


@pytest.fixture
def clock(monkeypatch):
    c = Clock()
    monkeypatch.setattr(accounts.InviteGuard, "_now", staticmethod(lambda: c.now))
    return c


def test_five_wrong_codes_lock_code_sign_up_and_a_correct_code_does_not_unlock_early(api, codes, clock):
    for i in range(accounts.MAX_FAILS):
        assert register(api, f"l{i}@example.org", inviteCode=f"wrong-guess-number-{i}").status_code == 403
    locked = register(api, "after@example.org", inviteCode=DOCTOR_CODE)
    assert locked.status_code == 429 and locked.json()["detail"]["code"] == "INVITE_LOCKED"
    assert DOCTOR_CODE not in locked.text
    clock.now += accounts.LOCK_MINUTES * 60 - 1
    assert register(api, "still@example.org", inviteCode=DOCTOR_CODE).status_code == 429
    clock.now += 2
    assert register(api, "ok@example.org", inviteCode=DOCTOR_CODE).json()["user"]["role"] == "doctor"


def test_a_lock_never_stops_a_patient_who_sends_no_code(api, codes, clock):
    for i in range(accounts.MAX_FAILS):
        register(api, f"x{i}@example.org", inviteCode="wrong-guess-x")
    assert register(api, "patient@example.org").status_code == 200
    assert api.post("/auth/login", json={"email": "patient@example.org", "password": PASSWORD}).status_code == 200


def test_a_right_code_resets_the_count_so_slow_mistakes_do_not_add_up(api, codes, clock):
    for round_ in range(3):
        for i in range(accounts.MAX_FAILS - 1):
            assert register(api, f"r{round_}{i}@example.org", inviteCode="wrong-guess-y").status_code == 403
        assert register(api, f"good{round_}@example.org", inviteCode=DOCTOR_CODE).status_code == 200


# ---------------------------------------------------------------- the code is a secret

def every_stored_value(api):
    out = []
    with api.app.state.engine.connect() as c:
        for table in inspect(api.app.state.engine).get_table_names():
            for row in c.execute(sql(f'SELECT * FROM "{table}"')).fetchall():
                out.extend(str(v) for v in row)
    return out


def test_no_code_appears_in_any_response_log_or_table(api, codes, caplog):
    caplog.set_level(logging.DEBUG)
    replies = [register(api, "s1@example.org", inviteCode=DOCTOR_CODE), register(api, "s2@example.org", inviteCode=PHYSIO_CODE),
               register(api, "s3@example.org", inviteCode="wrong-secret-guess-77"), register(api, "s4@example.org")]
    replies.append(api.post("/auth/login", json={"email": "s1@example.org", "password": PASSWORD}))
    replies.append(api.get("/auth/me", headers=bearer(replies[0])))
    everything = " ".join(r.text for r in replies) + caplog.text + " ".join(every_stored_value(api))
    for secret in (DOCTOR_CODE, PHYSIO_CODE, "wrong-secret-guess-77"):
        assert secret not in everything, "an invite code leaked"
    assert PASSWORD not in everything  # the password is only ever a hash


def test_the_audit_log_never_holds_a_code(api, codes, patient):
    complete_screen(api, patient, INTAKE)
    api.get(f"/intakes/{INTAKE}/gate", headers=patient)
    register(api, "aud@example.org", inviteCode=DOCTOR_CODE)
    with api.app.state.engine.connect() as c:
        rows = " ".join(str(v) for r in c.execute(sql("SELECT * FROM audit_log")).fetchall() for v in r)
    assert DOCTOR_CODE not in rows and PHYSIO_CODE not in rows


# ---------------------------------------------------------------- the command line

def test_the_command_creates_a_physiotherapist_who_can_sign_in_and_gets_nothing(tmp_path, monkeypatch, capsys):
    from fastapi.testclient import TestClient

    from app.api import create_app
    url = f"sqlite:///{tmp_path / 'cli.db'}"
    monkeypatch.setenv("DATABASE_URL", url)
    answers = iter([PASSWORD, PASSWORD])
    monkeypatch.setattr("getpass.getpass", lambda prompt="": next(answers))
    assert accounts.main(["create-physio", "Pt@Clinic.org", "Pat", "Physio"]) == 0
    assert "Physiotherapist account created" in capsys.readouterr().out
    with TestClient(create_app(url, dev_login=False)) as client:
        reply = client.post("/auth/login", json={"email": "pt@clinic.org", "password": PASSWORD})
        assert reply.status_code == 200 and reply.json()["user"]["role"] == "physiotherapist"
        assert client.get("/doctor/threads", headers=bearer(reply)).status_code == 403


def test_the_command_still_refuses_an_unknown_action(capsys):
    assert accounts.main(["create-admin", "a@b.org"]) == 2
