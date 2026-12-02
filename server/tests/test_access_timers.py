# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""Section 3 of docs/review/zd-r8-doctor-list.md: when a red-flag case is shown to every doctor, and what restarts the rules.
The times are demo placeholders. Draft, awaiting clinician review."""

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import text
from test_all_regions import safe_intake
from test_api import api, doctor, login, patient  # noqa: F401 - fixtures are used by name
from test_assignment import (  # noqa: F401
    ALL,
    CHOSEN,
    OTHER,
    choose,
    code,
    demo_settings,
    go_red,
    other,
    take,
)
from test_region_sync import danger_case, event, post, safe_answers, sync_all

from app import visibility
from app.report import referral_for

NUMB = "my arm has gone numb"


@pytest.fixture
def clock(monkeypatch):
    """The server's clock for the access rules, moved by hand."""

    class Clock:
        passed = timedelta()

        def after(self, minutes):
            self.passed += timedelta(minutes=minutes)

    moved = Clock()
    monkeypatch.setattr(visibility, "now", lambda: datetime.now(UTC) + moved.passed)
    return moved


def sees(api, who, intake):
    """The same answer from the case itself and from both lists, or the test fails."""
    opened = api.get(f"/intakes/{intake}/gate", headers=who).status_code
    assert opened in (200, 403), opened
    for path, key in (("/intakes", "intakes"), ("/doctor/threads", "threads")):
        listed = intake in [row["intakeId"] for row in api.get(path, headers=who).json()[key]]
        assert listed is (opened == 200), (path, opened)
    return opened == 200


def red_assigned(api, patient, intake, region="shoulder"):
    go_red(api, patient, region, intake)
    reply = choose(api, patient, intake)
    assert reply.status_code == 200, reply.text


def acknowledge(api, who, intake):
    return api.post(f"/doctor/cases/{intake}/acknowledge", headers=who)


def approve(api, who, intake):
    version = api.get(f"/doctor/threads/{intake}", headers=who).json()["latestDraft"]["version"]
    reply = api.post(f"/doctor/threads/{intake}/approve", headers=who, json={"version": version})
    assert reply.status_code == 200, reply.text


def thread_of(api, who, intake):
    return api.get(f"/doctor/threads/{intake}", headers=who).json()


def row(api, intake):
    with api.app.state.engine.connect() as c:
        return c.execute(text("SELECT * FROM case_assignments WHERE intake_id = :i"), {"i": intake}).mappings().one()


def counts(api, intake):
    with api.app.state.engine.connect() as c:
        return {t: c.execute(text(f"SELECT count(*) FROM {t} WHERE intake_id = :i"), {"i": intake}).scalar_one()
                for t in ("audit_log", "chat_messages", "reply_drafts", "case_sends", "case_assignments", "case_flags")}


def status_of(api, who, intake):
    return thread_of(api, who, intake)["thread"]["status"]


# ---------------------------------------------------------------- not acknowledged, no reply


@pytest.mark.parametrize("region", ALL)
def test_not_acknowledged_in_time_shows_the_case_to_every_doctor(api, patient, doctor, other, clock, region):
    red_assigned(api, patient, "late", region)
    clock.after(4)
    assert not sees(api, other, "late")
    clock.after(1)
    assert sees(api, other, "late") and sees(api, doctor, "late")
    assert row(api, "late")["opened_reason"] == "not_acknowledged"


def test_opening_and_listing_a_case_is_not_an_acknowledgement(api, patient, doctor, other, clock):
    red_assigned(api, patient, "looked")
    assert sees(api, doctor, "looked")
    for path in ("/doctor/threads/looked", "/intakes/looked/chat", "/intakes/looked/doctor-report", "/intakes/looked/assignment"):
        assert api.get(path, headers=doctor).status_code == 200, path
    assert api.get("/intakes/looked/assignment", headers=doctor).json()["acknowledgedAt"] is None
    clock.after(5)
    assert sees(api, other, "looked")


def test_an_acknowledgement_in_time_starts_the_reply_clock(api, patient, doctor, other, clock):
    red_assigned(api, patient, "acked")
    before = api.get("/intakes/acked/assignment", headers=doctor).json()
    assert (before["canAcknowledge"], before["openToAll"]) == (True, False)
    clock.after(4)
    after = acknowledge(api, doctor, "acked").json()
    assert after["acknowledgedAt"] and (after["canAcknowledge"], after["openToAll"]) == (False, False)
    clock.after(29)
    assert not sees(api, other, "acked")
    clock.after(1)
    assert sees(api, other, "acked")
    assert row(api, "acked")["opened_reason"] == "no_reply"


def test_a_late_acknowledgement_does_not_hide_the_case_again(api, patient, doctor, other, clock):
    red_assigned(api, patient, "slow")
    clock.after(6)
    assert acknowledge(api, doctor, "slow").json()["openToAll"] is True  # nobody else asked before this tap
    assert sees(api, other, "slow")


def test_a_second_tap_changes_nothing(api, patient, doctor, clock):
    red_assigned(api, patient, "twice")
    first = acknowledge(api, doctor, "twice").json()
    clock.after(10)
    assert acknowledge(api, doctor, "twice").json()["acknowledgedAt"] == first["acknowledgedAt"]
    actions = api.get("/intakes/twice/audit", headers=doctor).json()["doctorActions"]
    assert [a["action"] for a in actions].count("acknowledged_case") == 1


def test_only_the_assigned_doctor_acknowledges(api, patient, doctor, other, clock):
    red_assigned(api, patient, "mine")
    assert acknowledge(api, other, "mine").status_code == 403
    clock.after(5)
    refused = acknowledge(api, other, "mine")  # they can see it now, but it is still not theirs
    assert refused.status_code == 409 and code(refused) == "NOT_ASSIGNED_TO_YOU"
    assert acknowledge(api, patient, "mine").status_code == 403
    assert row(api, "mine")["acknowledged_at"] is None


def test_there_is_nothing_to_acknowledge_without_a_danger_sign(api, patient, doctor):
    safe_intake(api, patient, "shoulder", "calm")
    choose(api, patient, "calm")
    refused = acknowledge(api, doctor, "calm")
    assert refused.status_code == 409 and code(refused) == "NOTHING_TO_ACKNOWLEDGE"


@pytest.mark.parametrize("region", ALL)
def test_a_case_without_a_danger_sign_is_never_opened_by_time_or_availability(api, patient, doctor, other, clock,
                                                                              monkeypatch, region):
    safe_intake(api, patient, region, "calm")
    choose(api, patient, "calm")
    monkeypatch.setenv("SHIFA_UNAVAILABLE_DOCTORS", "A")
    monkeypatch.setenv("SHIFA_ACK_MINUTES", "")
    clock.after(100000)
    assert api.get("/intakes/calm/gate", headers=other).status_code == 403
    assert row(api, "calm")["opened_to_all_at"] is None


def test_the_first_clock_starts_at_the_assignment_when_that_is_later(api, patient, doctor, other, clock):
    go_red(api, patient, "shoulder", "waited")
    clock.after(60)
    choose(api, patient, "waited")
    clock.after(4)
    assert not sees(api, other, "waited")
    clock.after(1)
    assert sees(api, other, "waited")


def test_the_first_clock_starts_at_the_danger_sign_when_that_is_later(api, patient, doctor, other, clock):
    safe_intake(api, patient, "shoulder", "later")
    choose(api, patient, "later")
    clock.after(60)
    go_red(api, patient, "shoulder", "later")
    clock.after(4)
    assert not sees(api, other, "later")
    clock.after(1)
    assert sees(api, other, "later")


def test_taking_a_red_flag_starts_its_clock(api, patient, doctor, other, clock):
    go_red(api, patient, "shoulder", "grab")
    choose(api, patient, "grab", None)
    clock.after(60)
    assert sees(api, other, "grab")  # unassigned: every doctor
    assert take(api, doctor, "grab").status_code == 200
    assert not sees(api, other, "grab")
    clock.after(5)
    assert sees(api, other, "grab")


# ---------------------------------------------------------------- what stops the clocks


def test_only_an_approved_reply_stops_the_clocks(api, patient, doctor, other, clock):
    red_assigned(api, patient, "answered")
    acknowledge(api, doctor, "answered")
    approve(api, doctor, "answered")
    clock.after(1000)
    assert not sees(api, other, "answered")


def test_a_saved_draft_and_an_automatic_message_do_not_stop_the_clocks(api, patient, doctor, other, clock):
    red_assigned(api, patient, "drafted")
    acknowledge(api, doctor, "drafted")
    version = thread_of(api, doctor, "drafted")["latestDraft"]["version"]
    saved = api.put("/doctor/threads/drafted/draft", headers=doctor,
                    json={"baseVersion": version, "replyText": "Please come in today."})
    assert saved.status_code == 200, saved.text
    assert api.post("/intakes/drafted/chat", headers=patient, json={"text": "hello"}).status_code == 200
    clock.after(30)
    assert sees(api, other, "drafted")


def test_once_every_doctor_sees_it_any_doctor_can_reply(api, patient, doctor, other, clock):
    red_assigned(api, patient, "rescued")
    clock.after(5)
    approve(api, other, "rescued")
    assert status_of(api, other, "rescued") == "doctor_replied"
    clock.after(1000)
    assert sees(api, other, "rescued")  # who sees it after that reply is not decided: nothing is hidden again


# ---------------------------------------------------------------- unavailable, broken settings, broken times


def test_an_unavailable_assigned_doctor_opens_the_case_at_once_also_after_acknowledge(api, patient, doctor, other,
                                                                                      clock, monkeypatch):
    red_assigned(api, patient, "away")
    acknowledge(api, doctor, "away")
    assert not sees(api, other, "away")
    monkeypatch.setenv("SHIFA_UNAVAILABLE_DOCTORS", "A")
    assert sees(api, other, "away")
    assert row(api, "away")["opened_reason"] == "doctor_unavailable"
    monkeypatch.setenv("SHIFA_UNAVAILABLE_DOCTORS", "")
    assert sees(api, other, "away")  # coming back does not hide it


def test_a_doctor_taken_off_the_list_counts_as_unavailable(api, patient, doctor, other, monkeypatch):
    red_assigned(api, patient, "gone")
    monkeypatch.setenv("SHIFA_DEMO_DOCTORS", f"B={OTHER}")
    assert sees(api, other, "gone")


@pytest.mark.parametrize("name", ["SHIFA_ACK_MINUTES", "SHIFA_REPLY_MINUTES"])
@pytest.mark.parametrize("value", [None, "", "0", "-5", "1.5", "five", "10081", "٥"])
def test_a_missing_or_invalid_time_setting_opens_the_case_at_once(api, patient, doctor, other, monkeypatch, name, value):
    red_assigned(api, patient, "broken")
    assert not sees(api, other, "broken")
    if value is None:
        monkeypatch.delenv(name)
    else:
        monkeypatch.setenv(name, value)
    assert sees(api, other, "broken")
    assert row(api, "broken")["opened_reason"] == "time_setting_invalid"


def test_the_times_are_read_from_the_settings(api, patient, doctor, other, clock, monkeypatch):
    monkeypatch.setenv("SHIFA_ACK_MINUTES", "12")
    red_assigned(api, patient, "custom")
    clock.after(11)
    assert not sees(api, other, "custom")
    clock.after(1)
    assert sees(api, other, "custom")


@pytest.mark.parametrize("sql, reason", [
    ("clock_from = NULL", "time_missing"),
    ("acknowledged_at = clock_from, first_acknowledged_at = NULL", "time_missing"),
    ("clock_from = '2999-01-01 00:00:00'", "time_invalid"),
])
def test_a_missing_or_impossible_stored_time_opens_the_case_at_once(api, patient, doctor, other, sql, reason):
    red_assigned(api, patient, "odd")
    with api.app.state.engine.begin() as c:
        c.execute(text(f"UPDATE case_assignments SET {sql} WHERE intake_id = 'odd'"))
    assert sees(api, other, "odd")
    assert row(api, "odd")["opened_reason"] == reason


# ---------------------------------------------------------------- a new danger sign while waiting


def resend_danger(api, patient, intake, region="shoulder"):
    """The same answers again as NEW events: entered again, so a new sign."""
    sync_all(api, patient, intake, danger_case(region)["answers"], region)


def test_an_earlier_acknowledgement_does_not_count_for_a_new_danger_sign(api, patient, doctor, other, clock):
    red_assigned(api, patient, "again")
    acknowledge(api, doctor, "again")
    clock.after(10)
    resend_danger(api, patient, "again")
    assert api.get("/intakes/again/assignment", headers=doctor).json()["canAcknowledge"] is True
    clock.after(4)
    assert not sees(api, other, "again")
    clock.after(1)
    assert sees(api, other, "again")


def test_repeated_signs_never_push_back_the_reply_clock(api, patient, doctor, other, clock):
    red_assigned(api, patient, "pushed")
    acknowledge(api, doctor, "pushed")
    for _ in range(2):
        clock.after(14)
        resend_danger(api, patient, "pushed")
        acknowledge(api, doctor, "pushed")
    assert not sees(api, other, "pushed")
    clock.after(2)  # 30 minutes after the FIRST Acknowledge
    assert sees(api, other, "pushed")


def test_a_second_sign_before_any_acknowledgement_does_not_push_back_the_first_clock(api, patient, doctor, other, clock):
    red_assigned(api, patient, "held-clock")
    clock.after(4)
    resend_danger(api, patient, "held-clock")
    clock.after(1)
    assert sees(api, other, "held-clock")


# ---------------------------------------------------------------- a new danger sign after a reply


def replied(api, patient, doctor, intake, region="shoulder"):
    red_assigned(api, patient, intake, region)
    approve(api, doctor, intake)
    assert status_of(api, doctor, intake) == "doctor_replied"


def assert_reopened(api, doctor, other, clock, intake, region="shoulder"):
    view = thread_of(api, doctor, intake)
    assert view["thread"]["status"] == "escalated"
    assert view["latestDraft"]["author"] == "ai" and view["latestDraft"]["status"] == "draft"
    assert view["messages"][-1]["kind"] == "escalation" and view["messages"][-1]["text"] == referral_for(region)
    assert [m["role"] for m in view["messages"]].count("doctor") == 1  # the first reply is kept
    assert not sees(api, other, intake)  # the rules start again: the assigned doctor first
    clock.after(5)
    assert sees(api, other, intake)


@pytest.mark.parametrize("region", ALL)
def test_a_repeated_danger_answer_after_a_reply_starts_again(api, patient, doctor, other, clock, region):
    replied(api, patient, doctor, "back", region)
    clock.after(100)
    resend_danger(api, patient, "back", region)
    assert_reopened(api, doctor, other, clock, "back", region)


def test_a_danger_phrase_in_chat_after_a_reply_starts_again(api, patient, doctor, other, clock):
    replied(api, patient, doctor, "typed")
    reply = api.post("/intakes/typed/chat", headers=patient, json={"text": NUMB}).json()
    assert (reply["threadStatus"], reply["reply"]["kind"], reply["reply"]["text"]) == (
        "escalated", "escalation", referral_for("shoulder"))
    assert [m["kind"] for m in thread_of(api, doctor, "typed")["messages"]].count("escalation") == 2
    assert_reopened(api, doctor, other, clock, "typed")


def test_a_danger_phrase_in_a_check_in_after_a_reply_starts_again(api, patient, doctor, other, clock):
    replied(api, patient, doctor, "checked")
    reply = api.post("/intakes/checked/check-in", headers=patient,
                     json={"checkInId": "c1", "status": "worse", "answers": [], "note": NUMB})
    assert reply.status_code == 200, reply.text
    assert (reply.json()["threadStatus"], reply.json()["escalated"]) == ("escalated", True)
    assert_reopened(api, doctor, other, clock, "checked")


def test_a_danger_phrase_in_a_typed_answer_after_a_reply_starts_again(api, patient, doctor, other, clock):
    replied(api, patient, doctor, "matched")
    question = danger_case("shoulder")["answers"][0]["questionId"]
    reply = api.post("/answers/match", headers=patient,
                     json={"intake_id": "matched", "question_id": question, "text": NUMB, "lang": "en"})
    assert reply.status_code == 200, reply.text
    assert reply.json()["escalated"] is True
    assert_reopened(api, doctor, other, clock, "matched")


def test_the_doctor_can_answer_the_reopened_case(api, patient, doctor, other, clock):
    replied(api, patient, doctor, "second")
    resend_danger(api, patient, "second")
    approve(api, doctor, "second")
    view = thread_of(api, doctor, "second")
    assert view["thread"]["status"] == "doctor_replied"
    assert [m["role"] for m in view["messages"]].count("doctor") == 2
    clock.after(1000)
    assert not sees(api, other, "second")


def test_an_unassigned_case_is_reopened_too(api, patient, doctor, clock):
    go_red(api, patient, "shoulder", "nobody")
    approve(api, doctor, "nobody")
    resend_danger(api, patient, "nobody")
    assert status_of(api, doctor, "nobody") == "escalated"


def test_a_case_already_shown_to_all_goes_back_to_the_assigned_doctor_after_a_new_sign(api, patient, doctor, other, clock):
    red_assigned(api, patient, "round-two")
    clock.after(5)
    approve(api, other, "round-two")
    assert sees(api, other, "round-two")
    resend_danger(api, patient, "round-two")
    assert not sees(api, other, "round-two")
    clock.after(5)
    assert sees(api, other, "round-two")


# ---------------------------------------------------------------- rechecking unchanged data is not a new sign


def test_rechecking_unchanged_data_after_a_reply_changes_nothing(api, patient, doctor, other, clock):
    answers = danger_case("shoulder")["answers"]
    sent = [event("same", a, "shoulder") for a in answers]
    for body in sent:
        assert post(api, patient, body).status_code == 200
    choose(api, patient, "same")
    approve(api, doctor, "same")
    flags = counts(api, "same")["case_flags"]
    for body in sent:
        assert post(api, patient, body).json()["status"] == "duplicate"  # an upload retry
    assert choose(api, patient, "same").status_code == 200  # sending and choosing again
    assert api.post("/intakes/same/send", headers=patient).status_code == 200
    assert api.get("/intakes/same/gate", headers=patient).json()["verdict"] == "RED_FLAG"
    assert api.post("/intakes/same/chat", headers=patient, json={"text": "thank you"}).json()["reply"]["kind"] == "notice"
    assert status_of(api, doctor, "same") == "doctor_replied"
    assert counts(api, "same")["case_flags"] == flags
    clock.after(1000)
    assert not sees(api, other, "same")


def test_a_new_calm_answer_after_a_reply_is_not_a_new_sign(api, patient, doctor):
    replied(api, patient, doctor, "calm-after")
    in_a_rule = {m for r in danger_case("shoulder")["expectedOutput"]["firedRules"] for m in r["matchedAnswers"]}
    spare = next(a for a in safe_answers("shoulder") if a["questionId"] not in in_a_rule)
    assert post(api, patient, event("calm-after", spare, "shoulder")).status_code == 200
    assert status_of(api, doctor, "calm-after") == "doctor_replied"


# ---------------------------------------------------------------- the demo doctor list (SD-5) and who can be chosen


def test_the_list_has_only_the_agreed_fields_in_letter_order(api, patient, doctor, other, monkeypatch):
    monkeypatch.setenv("SHIFA_DEMO_DOCTORS", f"B={OTHER}, A={CHOSEN},C=nobody,D=patient-1")
    monkeypatch.setenv("SHIFA_UNAVAILABLE_DOCTORS", "B")
    expected = {"doctors": [{"id": CHOSEN, "letter": "A", "demo": True, "available": True},
                            {"id": OTHER, "letter": "B", "demo": True, "available": False}]}
    for who in (patient, doctor, other):  # the same list in the same order for everyone
        assert api.get("/doctors", headers=who).json() == expected


def test_the_list_needs_a_patient_or_doctor_account(api, patient, doctor):
    assert api.get("/doctors").status_code == 401
    refused = api.get("/doctors", headers=login(api, "physio-1", "physiotherapist"))
    assert refused.status_code == 403 and code(refused) == "ROLE_NOT_ALLOWED"


@pytest.mark.parametrize("setting", ["", "A", "a=doctor-1", "A=doctor-1,A=doctor-2", "A=doctor-1,B=doctor-1",
                                     "A=doctor-1,oops", "AB=doctor-1"])
def test_a_directory_that_cannot_be_read_lists_nobody(api, patient, doctor, other, monkeypatch, setting):
    monkeypatch.setenv("SHIFA_DEMO_DOCTORS", setting)
    assert api.get("/doctors", headers=patient).json() == {"doctors": []}


def test_an_unreadable_unavailable_list_makes_every_doctor_unavailable(api, patient, doctor, other, monkeypatch):
    monkeypatch.setenv("SHIFA_UNAVAILABLE_DOCTORS", "doctor-1")  # an id where a letter belongs
    listed = api.get("/doctors", headers=patient).json()["doctors"]
    assert [d["available"] for d in listed] == [False, False]


@pytest.mark.parametrize("setting, doctor_id, status, error_code", [
    (("SHIFA_UNAVAILABLE_DOCTORS", "A"), CHOSEN, 409, "DOCTOR_UNAVAILABLE"),
    (("SHIFA_DEMO_DOCTORS", f"B={OTHER}"), CHOSEN, 422, "DOCTOR_UNKNOWN"),
])
def test_a_doctor_who_cannot_be_chosen_is_refused_and_nothing_is_written_or_rolled_back(
        api, patient, doctor, other, monkeypatch, setting, doctor_id, status, error_code):
    go_red(api, patient, "shoulder", "refused")
    before = counts(api, "refused")
    monkeypatch.setenv(*setting)
    reply = choose(api, patient, "refused", doctor_id)
    assert reply.status_code == status and code(reply) == error_code
    assert counts(api, "refused") == before


def test_a_retry_still_succeeds_after_the_doctor_becomes_unavailable(api, patient, doctor, monkeypatch):
    red_assigned(api, patient, "retry")
    monkeypatch.setenv("SHIFA_UNAVAILABLE_DOCTORS", "A")
    assert choose(api, patient, "retry").status_code == 200


def test_any_available_doctor_can_still_be_chosen_when_nobody_is_available(api, patient, doctor, other, monkeypatch):
    monkeypatch.setenv("SHIFA_UNAVAILABLE_DOCTORS", "A,B")
    go_red(api, patient, "shoulder", "anyone")
    assert choose(api, patient, "anyone", None).status_code == 200
    refused = take(api, doctor, "anyone")
    assert refused.status_code == 409 and code(refused) == "DOCTOR_UNAVAILABLE"
    assert sees(api, other, "anyone")
