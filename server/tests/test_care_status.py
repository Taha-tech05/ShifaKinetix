# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""careStatus on the patient's GET /intakes: one plain status per My Care card (Taha, 2026-12-05). Presentation only."""

from test_all_regions import safe_intake
from test_api import api, doctor, patient  # noqa: F401 - fixtures are used by name
from test_followup import low_risk, reply, schedule, send
from test_region_sync import danger_case, sync_all


def status(api, who, intake):
    rows = api.get("/intakes", headers=who).json()["intakes"]
    return next(r["careStatus"] for r in rows if r["intakeId"] == intake)


def check_in(api, who, intake, how, client_id):
    body = {"checkInId": client_id, "status": how, "answers": low_risk("knee")}
    assert api.post(f"/intakes/{intake}/check-in", json=body, headers=who).status_code == 200


def test_an_assessment_that_never_went_to_a_doctor_is_not_sent(api, patient):
    assert status(api, patient, safe_intake(api, patient, "knee", "cs-none")) == "not_sent"


def test_sent_waits_then_the_reply_shows(api, patient, doctor):
    intake = safe_intake(api, patient, "knee", "cs-sent")
    send(api, patient, intake)
    assert status(api, patient, intake) == "waiting_doctor"
    reply(api, doctor, intake)
    assert status(api, patient, intake) == "doctor_replied"


def test_a_later_check_in_is_due_then_better_closes_and_worse_waits(api, patient, doctor):
    intake = safe_intake(api, patient, "knee", "cs-fu")
    send(api, patient, intake)
    reply(api, doctor, intake)
    check_in(api, patient, intake, "same", "c1")
    assert status(api, patient, intake) == "waiting_doctor"  # the doctor reviews it
    assert schedule(api, doctor, intake, 24).status_code == 200
    with api.app.state.engine.begin() as c:  # move the due time into the past instead of waiting a day
        from sqlalchemy import text
        c.execute(text("UPDATE follow_ups SET due_at = '2000-01-01 00:00:00' WHERE intake_id = :i"), {"i": intake})
    assert status(api, patient, intake) == "follow_up_due"
    check_in(api, patient, intake, "better", "c2")
    assert status(api, patient, intake) == "closed"


def test_a_danger_sign_waits_for_a_doctor_and_is_never_closed(api, patient):
    sync_all(api, patient, "cs-red", danger_case("neck")["answers"], "neck")
    assert status(api, patient, "cs-red") == "waiting_doctor"


def test_a_doctor_list_has_no_care_status(api, patient, doctor):
    safe_intake(api, patient, "knee", "cs-doc")
    assert all("careStatus" not in r for r in api.get("/intakes", headers=doctor).json()["intakes"])


def test_the_doctor_who_replied_is_named_on_the_patient_card_only_after_a_reply(api, patient, doctor):
    intake = safe_intake(api, patient, "knee", "cs-name")
    send(api, patient, intake)
    row = next(r for r in api.get("/intakes", headers=patient).json()["intakes"] if r["intakeId"] == intake)
    assert "doctorName" not in row  # nobody has replied yet
    reply(api, doctor, intake)
    row = next(r for r in api.get("/intakes", headers=patient).json()["intakes"] if r["intakeId"] == intake)
    me = api.get("/auth/me", headers=doctor).json()["id"]
    with api.app.state.engine.begin() as c:
        from sqlalchemy import text
        c.execute(text("UPDATE users SET display_name = 'Dr Test' WHERE id = :i"), {"i": me})
    row = next(r for r in api.get("/intakes", headers=patient).json()["intakes"] if r["intakeId"] == intake)
    assert row["doctorName"] == "Dr Test"
