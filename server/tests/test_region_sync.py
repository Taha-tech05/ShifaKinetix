# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""The server judges an intake under the bank of ITS region (the optional `region` on a sync event).

Draft, awaiting clinician review. See docs/format-proposal-region-and-universal-block.md.
"""

import json
import uuid

import pytest
from sqlalchemy import create_engine, text
from test_api import api, doctor, patient, send_context  # noqa: F401 - fixtures are used by name

from app import db
from app.gate import BANKS, SHARED_DIR

REGIONS = [r for r in BANKS if r != "shoulder"]


def cases(region):
    name = "gate_test_cases.json" if region == "shoulder" else f"gate_test_cases_{region}.json"
    return json.loads((SHARED_DIR / name).read_text(encoding="utf-8"))["cases"]


def event(intake, answer, region=None, version=None, **extra):
    bank = BANKS[region or "shoulder"]
    body = {"idempotencyKey": str(uuid.uuid4()), "intakeId": intake, "contentVersion": version or bank.content_version, "answer": answer}
    if region is not None:
        body["region"] = region
    return {**body, **extra}


def post(api, who, body, path="/sync/answers"):
    return api.post(path, json=body, headers=who)


def sync_all(api, who, intake, answers, region):
    last = None
    for answer in answers:
        last = post(api, who, event(intake, answer, region))
        assert last.status_code == 200, last.text
    return last.json()


def stored(api, intake):
    with api.app.state.engine.connect() as c:
        return (c.execute(text("SELECT COUNT(*) FROM intakes WHERE id = :i"), {"i": intake}).scalar(),
                c.execute(text("SELECT COUNT(*) FROM answer_events WHERE intake_id = :i"), {"i": intake}).scalar())


def safe_answers(region):
    return next(c for c in cases(region) if c["expectedOutput"]["verdict"] == "SAFE")["answers"]


def danger_case(region):
    return next(c for c in cases(region) if c["expectedOutput"]["verdict"] == "RED_FLAG"
                and not any(r["ruleId"] == "INPUT_INVALID" for r in c["expectedOutput"]["firedRules"]))


# ---------------------------------------------------------------- a region's events are judged by its bank

def test_a_knee_intake_is_judged_by_the_knee_bank_and_the_region_is_stored(api, patient):
    ack = sync_all(api, patient, "k1", safe_answers("knee"), "knee")
    assert ack["gate"]["verdict"] == "SAFE" and ack["contentVersion"] == BANKS["knee"].content_version
    assert api.get("/intakes/k1/gate", headers=patient).json()["verdict"] == "SAFE"
    with api.app.state.engine.connect() as c:
        assert c.execute(text("SELECT region FROM intakes WHERE id = 'k1'")).scalar() == "knee"


def test_an_event_without_a_region_is_still_a_shoulder_event(api, patient):
    ack = post(api, patient, event("s1", safe_answers("shoulder")[0])).json()
    assert ack["status"] == "stored" and ack["contentVersion"] == BANKS["shoulder"].content_version
    with api.app.state.engine.connect() as c:
        assert c.execute(text("SELECT region FROM intakes WHERE id = 's1'")).scalar() == "shoulder"


def test_an_explicit_shoulder_region_is_the_same_as_none(api, patient):
    assert post(api, patient, event("s2", safe_answers("shoulder")[0], region="shoulder")).status_code == 200


@pytest.mark.parametrize("region", ["shoulder", *REGIONS])
def test_the_gate_output_through_the_api_equals_the_shared_expected_output_for_real_cases(api, patient, region):
    checked = 0
    for case in cases(region):
        if any(r["ruleId"] == "INPUT_INVALID" for r in case["expectedOutput"]["firedRules"]) or not case["answers"]:
            continue
        intake = f"{region}-{case['caseId']}"
        ack = sync_all(api, patient, intake, case["answers"], None if region == "shoulder" else region)
        assert ack["gate"] == case["expectedOutput"], (region, case["caseId"])
        assert api.get(f"/intakes/{intake}/gate", headers=patient).json() == case["expectedOutput"]
        checked += 1
        if checked == 5:
            break
    assert checked == 5


def test_a_danger_answer_in_a_region_gives_that_regions_rule(api, patient):
    case = danger_case("knee")
    ack = sync_all(api, patient, "kd", case["answers"], "knee")
    assert ack["gate"]["verdict"] == "RED_FLAG" and ack["gate"] == case["expectedOutput"]


def test_a_shoulder_answer_in_a_knee_intake_is_invalid_and_fails_closed(api, patient):
    sync_all(api, patient, "kx", safe_answers("knee"), "knee")
    reply = post(api, patient, event("kx", {"questionId": "unable", "type": "yesno", "value": False, "state": "answered"}, "knee")).json()
    assert reply["answerValid"] is False and reply["gate"]["verdict"] == "RED_FLAG"
    assert reply["gate"]["firedRules"][0]["ruleId"] == "INPUT_INVALID"


def test_the_answer_valid_flag_uses_the_events_own_bank(api, patient):
    knee_only = next(a for a in safe_answers("knee") if a["questionId"] not in BANKS["shoulder"].by_id)
    assert post(api, patient, event("v1", knee_only, "knee")).json()["answerValid"] is True
    assert post(api, patient, event("v2", knee_only)).json()["answerValid"] is False   # the same answer as a shoulder event


def test_a_retried_knee_event_is_stored_once(api, patient):
    body = event("kr", safe_answers("knee")[0], "knee")
    assert post(api, patient, body).json()["status"] == "stored"
    assert post(api, patient, body).json()["status"] == "duplicate"


# ---------------------------------------------------------------- what is refused, and that nothing is stored

@pytest.mark.parametrize("region", ["hand", "", " knee", "KNEE", "knee_left", "constructor", "__proto__", None, 5, True, ["knee"], {"a": 1}])
def test_a_region_with_no_bank_is_rejected_and_nothing_is_stored(api, patient, region):
    body = {"idempotencyKey": str(uuid.uuid4()), "intakeId": "bad", "contentVersion": BANKS["knee"].content_version,
            "answer": safe_answers("knee")[0], "region": region}
    reply = post(api, patient, body)
    assert reply.status_code == 422 and reply.json()["detail"]["code"] == "REGION_UNSUPPORTED"
    assert stored(api, "bad") == (0, 0)


def test_a_content_version_of_another_region_is_refused(api, patient):
    for region, version in (("knee", BANKS["shoulder"].content_version), ("shoulder", BANKS["knee"].content_version),
                            ("knee", BANKS["lumbar"].content_version), ("knee", "knee-0")):
        reply = post(api, patient, event("cv", safe_answers("knee")[0], region, version))
        assert reply.status_code == 409 and reply.json()["detail"]["code"] == "CONTENT_VERSION_MISMATCH", (region, version)
    assert stored(api, "cv") == (0, 0)


def test_the_region_is_fixed_when_the_intake_is_created(api, patient):
    sync_all(api, patient, "fx", safe_answers("knee")[:2], "knee")
    for body in (event("fx", safe_answers("shoulder")[0]), event("fx", safe_answers("shoulder")[0], "shoulder"),
                 event("fx", safe_answers("lumbar")[0], "lumbar")):
        reply = post(api, patient, body)
        assert reply.status_code == 409 and reply.json()["detail"]["code"] == "REGION_MISMATCH"
    assert stored(api, "fx") == (1, 2)                                   # nothing from the rejected events


def test_a_shoulder_intake_cannot_take_a_knee_event(api, patient):
    post(api, patient, event("sx", safe_answers("shoulder")[0]))
    reply = post(api, patient, event("sx", safe_answers("knee")[0], "knee"))
    assert reply.status_code == 409 and reply.json()["detail"]["code"] == "REGION_MISMATCH"


def test_a_context_event_follows_the_same_rules(api, patient):
    sync_all(api, patient, "kc", safe_answers("knee")[:1], "knee")
    ctx = {"regionId": "knee_left", "appAnswers": [], "movements": []}
    body = {"idempotencyKey": str(uuid.uuid4()), "intakeId": "kc", "contentVersion": BANKS["knee"].content_version, "context": ctx}
    shoulder_event = {**body, "contentVersion": BANKS["shoulder"].content_version}                       # no region: a shoulder event
    assert post(api, patient, shoulder_event, "/sync/context").json()["detail"]["code"] == "REGION_MISMATCH"
    assert post(api, patient, body, "/sync/context").json()["detail"]["code"] == "CONTENT_VERSION_MISMATCH"   # knee version, no region
    assert post(api, patient, {**body, "idempotencyKey": str(uuid.uuid4()), "region": "knee"}, "/sync/context").status_code == 200


def test_another_account_still_cannot_use_the_intake(api, patient):
    from test_api import login
    sync_all(api, patient, "own", safe_answers("knee")[:1], "knee")
    other = login(api, "patient-2", "patient")
    assert post(api, other, event("own", safe_answers("knee")[1], "knee")).status_code == 403


# ---------------------------------------------------------------- audit

def test_the_audit_rows_carry_the_version_of_the_bank_that_ran(api, patient, doctor):
    sync_all(api, patient, "ka", safe_answers("knee")[:3], "knee")
    sync_all(api, patient, "sa", safe_answers("shoulder")[:3], None)
    knee = api.get("/intakes/ka/audit", headers=doctor).json()
    shoulder = api.get("/intakes/sa/audit", headers=doctor).json()
    assert knee["region"] == "knee" and knee["ruleVersion"] == BANKS["knee"].content_version
    assert {r["ruleVersion"] for r in knee["gateRuns"]} == {BANKS["knee"].content_version}
    assert shoulder["region"] == "shoulder" and {r["ruleVersion"] for r in shoulder["gateRuns"]} == {BANKS["shoulder"].content_version}


# ---------------------------------------------------------------- reports

KNEE_MOVEMENT = next(iter(__import__("app.narrowing", fromlist=["SPECS"]).SPECS["knee"].movements))


def knee_movements(painful=True):
    from app.narrowing import SPECS
    return [{"movementId": m, "painful": painful, "weak": False, "unableToDo": False, "measuredAngle": None, "state": "done"}
            for m in SPECS["knee"].movements]


def knee_context(movements, key=None):
    return {"idempotencyKey": key or str(uuid.uuid4()), "intakeId": "kr1", "contentVersion": BANKS["knee"].content_version, "region": "knee",
            "context": {"regionId": "knee_left", "appAnswers": [], "movements": movements}}


def test_a_safe_knee_intake_gets_narrowing_and_a_differential_of_knee_conditions_only(api, patient, doctor):
    sync_all(api, patient, "kr1", safe_answers("knee"), "knee")
    assert post(api, patient, knee_context(knee_movements()), "/sync/context").status_code == 200
    report = api.get("/intakes/kr1/doctor-report", headers=doctor).json()
    assert report["region"] == "knee" and report["gate"]["verdict"] == "SAFE"
    from app.conditions import conditions_for
    knee_ids = {c["id"] for c in conditions_for("knee")}
    assert report["downstream"] == "ranked" and report["differential"]
    assert {d["conditionId"] for d in report["differential"]} <= knee_ids          # never a shoulder condition
    assert report["narrowing"]["candidates"], "movement narrowing for the knee should name muscles"
    from app.narrowing import SPECS
    assert {c["muscleId"] for c in report["narrowing"]["candidates"]} <= {m["id"] for m in SPECS["knee"].muscles}
    assert any(f["label"] == BANKS["knee"].questions[0]["wording"] for f in report["facts"])        # the knee's questions, not the shoulder's


def test_a_knee_pain_zone_is_accepted_and_shown(api, patient, doctor):
    sync_all(api, patient, "kr1", safe_answers("knee"), "knee")
    moves = knee_movements()
    moves[0].update(painZones=["knee.front_thigh"], painZonesState="answered")
    post(api, patient, knee_context(moves), "/sync/context")
    facts = api.get("/intakes/kr1/doctor-report", headers=doctor).json()["facts"]
    assert any("pain location: Front of the thigh" in f["value"] for f in facts)


def test_a_shoulder_zone_id_is_not_accepted_in_a_knee_intake(api, patient, doctor):
    sync_all(api, patient, "kr1", safe_answers("knee"), "knee")
    moves = knee_movements()
    moves[0].update(painZones=["front_shoulder"], painZonesState="answered")
    post(api, patient, knee_context(moves), "/sync/context")
    facts = api.get("/intakes/kr1/doctor-report", headers=doctor).json()["facts"]
    assert not any("pain location" in f["value"] for f in facts)


def test_a_shoulder_movement_id_is_left_out_of_a_knee_narrowing(api, patient, doctor):
    sync_all(api, patient, "kr1", safe_answers("knee"), "knee")
    moves = knee_movements() + [{"movementId": "sideways_raise", "painful": True, "weak": False, "unableToDo": False,
                                 "measuredAngle": None, "state": "done"}]
    post(api, patient, knee_context(moves), "/sync/context")
    report = api.get("/intakes/kr1/doctor-report", headers=doctor).json()
    assert report["movementsNotUsed"] == ["sideways_raise"]


def test_a_knee_red_flag_gets_the_neutral_referral_not_the_shoulder_one(api, patient):
    sync_all(api, patient, "kd", danger_case("knee")["answers"], "knee")
    body = api.get("/intakes/kd/report", headers=patient).json()
    assert body["status"] == "REFER" and "shoulder" not in body["message"].lower() and "doctor" in body["message"].lower()


def test_a_safe_knee_patient_report_never_has_a_differential(api, patient):
    sync_all(api, patient, "kr1", safe_answers("knee"), "knee")
    post(api, patient, knee_context(knee_movements()), "/sync/context")
    body = api.get("/intakes/kr1/report", headers=patient).json()
    assert body["status"] == "READY" and "differential" not in json.dumps(body).lower() and body["musclesThatMayBeInvolved"]


def test_a_red_flag_knee_doctor_report_has_no_narrowing(api, patient, doctor):
    sync_all(api, patient, "kd", danger_case("knee")["answers"], "knee")
    report = api.get("/intakes/kd/doctor-report", headers=doctor).json()
    assert report["gate"]["verdict"] == "RED_FLAG" and report["narrowing"] is None and report["downstream"] == "blocked_by_gate"


def test_the_shoulder_doctor_report_is_unchanged(api, patient, doctor):
    from test_api import safe_case
    safe_case(api, patient)
    report = api.get("/intakes/intake-1/doctor-report", headers=doctor).json()
    assert report["region"] == "shoulder" and report["downstream"] == "ranked" and report["differential"]


# ---------------------------------------------------------------- chat, check-in and write-in follow the phrase list of the intake's region

CHAT_CALLS = (("/intakes/kg/chat", {"text": "hello"}),
              ("/intakes/kg/check-in", {"checkInId": "c1", "status": "same", "answers": []}),
              ("/answers/match", {"intake_id": "kg", "question_id": "breathing", "text": "a heavy feeling", "lang": "en"}))


def test_chat_check_in_and_write_in_are_available_for_another_region(api, patient):
    """They used to answer 409 for every region but the shoulder (the agent, wording and phrases were the shoulder's). See tests/test_all_regions.py."""
    sync_all(api, patient, "kg", safe_answers("knee")[:2], "knee")
    for path, body in CHAT_CALLS:
        reply = api.post(path, json=body, headers=patient)
        assert reply.status_code == 200, (path, reply.text)


def test_a_region_with_no_phrase_list_keeps_chat_check_in_and_write_in_off(api, patient, monkeypatch):
    """The safety rail: without a phrase list nothing would catch a danger typed in free text, so these stay off for that region."""
    from app import phrase_detector, store
    sync_all(api, patient, "kg", safe_answers("knee")[:2], "knee")
    monkeypatch.setattr(phrase_detector, "supports", lambda region: False)
    for path, body in CHAT_CALLS:
        reply = api.post(path, json=body, headers=patient)
        assert reply.status_code == 409 and reply.json()["detail"]["code"] == "REGION_NOT_ENABLED", path
        assert store.NO_PHRASE_LIST_MESSAGE in reply.text


def test_chat_for_a_shoulder_intake_still_works(api, patient):
    assert api.post("/intakes/sc/chat", json={"text": "my shoulder hurts at night"}, headers=patient).status_code == 200


# ---------------------------------------------------------------- an old database

def test_a_database_made_before_intakes_had_a_region_is_upgraded_and_its_intakes_are_shoulder_intakes(tmp_path):
    url = f"sqlite:///{tmp_path / 'old.db'}"
    engine = create_engine(url)
    with engine.begin() as c:
        c.execute(text("CREATE TABLE users (id VARCHAR(100) PRIMARY KEY, role VARCHAR(20) NOT NULL, display_name VARCHAR(200) NOT NULL, "
                       "created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)"))
        c.execute(text("CREATE TABLE intakes (id VARCHAR(200) PRIMARY KEY, patient_id VARCHAR(100) NOT NULL, "
                       "content_version VARCHAR(100) NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)"))
        c.execute(text("INSERT INTO users (id, role, display_name) VALUES ('u', 'patient', '')"))
        c.execute(text("INSERT INTO intakes (id, patient_id, content_version) VALUES ('old', 'u', 'shoulder-3')"))
    engine.dispose()
    upgraded = db.make_engine(url)
    with upgraded.connect() as c:
        assert c.execute(text("SELECT region FROM intakes WHERE id = 'old'")).scalar() == "shoulder"
    upgraded.dispose()
    db.make_engine(url).dispose()                                       # running it twice is harmless
