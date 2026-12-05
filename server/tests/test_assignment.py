# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""docs/pending.md SD-4: the chosen doctor only, and a red flag visible to every doctor until assigned. Draft, awaiting clinician review."""

import pytest
from sqlalchemy import text
from test_all_regions import safe_intake
from test_api import api, doctor, login, patient  # noqa: F401 - fixtures are used by name
from test_region_sync import danger_case, safe_answers, sync_all

from app import assignment, visibility
from app.gate import BANKS
from app.report import referral_for

ALL = list(BANKS)
CHOSEN, OTHER = "doctor-1", "doctor-2"


@pytest.fixture(autouse=True)
def demo_settings(monkeypatch):
    """Both test doctors are listed demo doctors, with the demo placeholder times."""
    monkeypatch.setenv("SHIFA_DEMO_DOCTORS", f"A={CHOSEN},B={OTHER}")
    monkeypatch.setenv("SHIFA_UNAVAILABLE_DOCTORS", "")
    monkeypatch.setenv("SHIFA_ACK_MINUTES", "5")
    monkeypatch.setenv("SHIFA_REPLY_MINUTES", "30")


@pytest.fixture
def other(api):
    return login(api, OTHER, "doctor")


def choose(api, who, intake, doctor_id=CHOSEN):
    return api.post(f"/intakes/{intake}/assignment", headers=who, json={"doctorId": doctor_id})


def take(api, who, intake):
    return api.post(f"/doctor/cases/{intake}/take", headers=who)


def go_red(api, patient, region, intake):
    sync_all(api, patient, intake, danger_case(region)["answers"], region)


def code(reply):
    return reply.json()["detail"]["code"]


def listed(api, who, path, key):
    page = api.get(path, headers=who).json()
    assert page["total"] == len(page[key]), page  # the count follows the same rule as the rows
    return [row["intakeId"] for row in page[key]]


def seen_in_lists(api, who, intake):
    return {name: intake in listed(api, who, path, key) for name, path, key in (
        ("assessments", "/intakes", "intakes"), ("threads", "/doctor/threads", "threads"), ("sent", "/doctor/sent", "cases"))}


def intake_routes(api):
    """Every route of the running app whose path names an intake, so a route added later is checked too."""
    return sorted((method, route.path) for route in api.app.routes if "{intake_id}" in getattr(route, "path", "")
                  for method in route.methods)


def call(api, who, method, path, intake):
    bodies = {"PUT": {"baseVersion": 1, "replyText": "Please come in."}, "POST": {
        "version": 1, "replyText": "Please come in.", "text": "hello", "doctorId": OTHER, "feeling": "same"}}
    url = path.replace("{intake_id}", intake)
    body = {"doctorId": OTHER} if path.endswith("/assignment") and method == "POST" else bodies.get(method)
    return api.request(method, url, headers=who, json=body)


def test_no_route_that_names_an_intake_lets_another_doctor_in(api, patient, doctor, other):
    go_red(api, patient, "shoulder", "held")
    assert choose(api, patient, "held").status_code == 200
    routes = intake_routes(api)
    assert len(routes) >= 17, routes
    doctor_checked = []
    for method, path in routes:
        refused = call(api, other, method, path, "held")
        assert refused.status_code == 403, (method, path, refused.status_code, refused.text)
        assert code(refused) in ("ASSIGNED_TO_ANOTHER_DOCTOR", "PATIENT_ONLY"), (method, path, refused.text)
        if code(refused) == "ASSIGNED_TO_ANOTHER_DOCTOR":
            doctor_checked.append((method, path))
            assert "doctor-1" not in refused.text  # the refusal does not say who has it
    for expected in ("/intakes/{intake_id}/gate", "/intakes/{intake_id}/report", "/intakes/{intake_id}/doctor-report",
                     "/intakes/{intake_id}/audit", "/intakes/{intake_id}/chat", "/intakes/{intake_id}/check-ins",
                     "/intakes/{intake_id}/send", "/intakes/{intake_id}/assignment", "/doctor/threads/{intake_id}",
                     "/doctor/threads/{intake_id}/draft", "/doctor/threads/{intake_id}/approve",
                     "/doctor/sent/{intake_id}/reply", "/doctor/cases/{intake_id}/take"):
        assert expected in [p for _, p in doctor_checked], expected


def test_a_refused_doctor_leaves_no_trace_in_the_case(api, patient, doctor, other):
    go_red(api, patient, "knee", "quiet")
    choose(api, patient, "quiet")
    with api.app.state.engine.connect() as c:
        before = [c.execute(text(f"SELECT count(*) FROM {t}")).scalar_one()
                  for t in ("audit_log", "doctor_actions", "chat_messages", "reply_drafts")]
    for method, path in intake_routes(api):
        call(api, other, method, path, "quiet")
    with api.app.state.engine.connect() as c:
        after = [c.execute(text(f"SELECT count(*) FROM {t}")).scalar_one()
                 for t in ("audit_log", "doctor_actions", "chat_messages", "reply_drafts")]
    assert after == before


@pytest.mark.parametrize("region", ALL)
def test_a_chosen_case_is_for_that_doctor_only(api, patient, doctor, other, region):
    intake = safe_intake(api, patient, region, f"one-{region}")
    reply = choose(api, patient, intake)
    assert reply.status_code == 200, reply.text
    data = reply.json()
    assert (data["choice"], data["doctorId"], data["state"], data["gate"]["verdict"], data["message"]) == (
        "doctor", CHOSEN, "sent", "SAFE", None)
    assert seen_in_lists(api, doctor, intake) == {"assessments": True, "threads": False, "sent": True}
    assert seen_in_lists(api, other, intake) == {"assessments": False, "threads": False, "sent": False}
    assert api.get(f"/intakes/{intake}/doctor-report", headers=doctor).status_code == 200
    assert api.get(f"/intakes/{intake}/doctor-report", headers=other).status_code == 403
    assert api.get(f"/intakes/{intake}/report", headers=patient).status_code == 200  # the patient is never shut out


@pytest.mark.parametrize("region", ALL)
def test_a_red_flag_nobody_chose_a_doctor_for_is_visible_to_every_doctor(api, patient, doctor, other, region):
    intake = f"open-{region}"
    go_red(api, patient, region, intake)
    for who in (doctor, other):
        assert seen_in_lists(api, who, intake) == {"assessments": True, "threads": True, "sent": False}
        assert api.get(f"/doctor/threads/{intake}", headers=who).status_code == 200
        refused = take(api, who, intake)  # nobody can take it, and so hide it, before the patient asks
        assert refused.status_code == 409 and code(refused) == "NOT_OFFERED"
    assert seen_in_lists(api, other, intake)["threads"] is True


@pytest.mark.parametrize("region", ALL)
def test_choosing_a_doctor_for_a_red_flag_escalates_and_never_says_sent(api, patient, doctor, other, region):
    intake = f"redpick-{region}"
    go_red(api, patient, region, intake)
    data = choose(api, patient, intake).json()
    assert (data["state"], data["sentAt"], data["message"]) == ("escalated", None, referral_for(region))
    assert seen_in_lists(api, doctor, intake)["threads"] is True
    assert seen_in_lists(api, other, intake) == {"assessments": False, "threads": False, "sent": False}


def test_a_red_flag_after_the_choice_reaches_the_chosen_doctor_as_escalated(api, patient, doctor, other):
    """Docs rule: a red flag is visible to every doctor until it is assigned. This one was assigned first."""
    intake = safe_intake(api, patient, "hip", "later")
    choose(api, patient, intake)
    go_red(api, patient, "hip", intake)
    assert listed(api, doctor, "/doctor/threads?status=escalated", "threads") == [intake]
    assert listed(api, other, "/doctor/threads?status=escalated", "threads") == []


def test_any_available_doctor_stays_visible_to_all_until_one_takes_it(api, patient, doctor, other):
    intake = safe_intake(api, patient, "ankle", "any")
    data = choose(api, patient, intake, None).json()
    assert (data["choice"], data["doctorId"], data["state"]) == ("any", None, "sent")
    for who in (doctor, other):
        assert seen_in_lists(api, who, intake)["sent"] is True
        seen = api.get(f"/intakes/{intake}/assignment", headers=who).json()
        assert (seen["canTake"], seen["assignedToYou"]) == (True, False)
    taken = take(api, other, intake)
    assert taken.status_code == 200 and (taken.json()["assignedToYou"], taken.json()["canTake"]) == (True, False)
    assert take(api, other, intake).status_code == 200  # a retry changes nothing
    assert seen_in_lists(api, other, intake)["sent"] is True
    assert seen_in_lists(api, doctor, intake) == {"assessments": False, "threads": False, "sent": False}
    late = take(api, doctor, intake)
    assert late.status_code == 403 and code(late) == "ASSIGNED_TO_ANOTHER_DOCTOR"
    mine = api.get(f"/intakes/{intake}/assignment", headers=patient).json()
    assert mine == {"intakeId": intake, "choice": "any", "doctorId": None}  # the patient is not told who took it
    again = choose(api, patient, intake, None)
    assert again.status_code == 200 and OTHER not in again.text
    changed = choose(api, patient, intake, CHOSEN)
    assert changed.status_code == 409 and code(changed) == "ALREADY_ASSIGNED"


def test_unavailable_doctor_is_not_offered_take_action(api, patient, doctor, other, monkeypatch):
    intake = safe_intake(api, patient, "ankle", "unavailable-take")
    assert choose(api, patient, intake, None).status_code == 200
    monkeypatch.setenv("SHIFA_UNAVAILABLE_DOCTORS", "B")
    unavailable = api.get(f"/intakes/{intake}/assignment", headers=other).json()
    assert unavailable["canTake"] is False
    refused = take(api, other, intake)
    assert refused.status_code == 409 and code(refused) == "DOCTOR_UNAVAILABLE"


def test_a_red_flag_offered_to_any_doctor_stays_visible_to_all_until_taken(api, patient, doctor, other):
    go_red(api, patient, "neck", "red-any")
    assert choose(api, patient, "red-any", None).json()["state"] == "escalated"
    assert seen_in_lists(api, doctor, "red-any")["threads"] and seen_in_lists(api, other, "red-any")["threads"]
    assert take(api, doctor, "red-any").status_code == 200
    assert seen_in_lists(api, other, "red-any")["threads"] is False


def test_only_one_of_two_doctors_can_take_a_case(api, patient, doctor, other, monkeypatch):
    """The second doctor passed the checks on an old row. The database update still lets only one through."""
    intake = safe_intake(api, patient, "wrist", "race")
    choose(api, patient, intake, None)
    real = assignment.get_assignment
    with api.app.state.engine.connect() as c:
        stale = dict(real(c, intake))
    assert take(api, doctor, intake).status_code == 200
    monkeypatch.setattr(assignment, "get_assignment", lambda c, i: stale)
    monkeypatch.setattr(visibility, "assigned_elsewhere", lambda *a: False)
    refused = take(api, other, intake)
    assert refused.status_code == 409 and code(refused) == "ALREADY_TAKEN", refused.text
    with api.app.state.engine.connect() as c:
        assert real(c, intake)["doctor_id"] == CHOSEN


def test_a_chosen_doctor_cannot_be_changed_and_any_can_be_narrowed_before_it_is_taken(api, patient, doctor, other):
    first = safe_intake(api, patient, "elbow", "fixed-choice")
    assert choose(api, patient, first).status_code == 200
    assert choose(api, patient, first).status_code == 200  # a retry
    for changed in (OTHER, None):
        refused = choose(api, patient, first, changed)
        assert refused.status_code == 409 and code(refused) == "ALREADY_ASSIGNED"
    assert api.get(f"/intakes/{first}/assignment", headers=patient).json()["doctorId"] == CHOSEN
    second = safe_intake(api, patient, "elbow", "narrowed")
    choose(api, patient, second, None)
    assert choose(api, patient, second, OTHER).json()["doctorId"] == OTHER
    assert api.get(f"/intakes/{second}/gate", headers=doctor).status_code == 403


@pytest.mark.parametrize("doctor_id", ["nobody", "patient-1", "physio-1"])
def test_only_a_doctor_account_can_be_chosen_and_nothing_happens_otherwise(api, patient, doctor, doctor_id):
    login(api, "physio-1", "physiotherapist")
    intake = safe_intake(api, patient, "calf", "wrong-id")
    refused = choose(api, patient, intake, doctor_id)
    assert refused.status_code == 422 and code(refused) == "DOCTOR_UNKNOWN"
    assert api.get(f"/intakes/{intake}/send", headers=patient).json()["state"] == "not_sent"
    assert api.get(f"/intakes/{intake}/assignment", headers=patient).json()["choice"] is None


@pytest.mark.parametrize("body", [{}, {"doctorId": ""}, {"doctorId": 4}, {"doctorId": "x" * 101},
                                  {"doctorId": None, "role": "doctor"}, {"doctor_id": CHOSEN}])
def test_a_malformed_choice_is_refused(api, patient, doctor, body):
    intake = safe_intake(api, patient, "knee", "bad-choice")
    refused = api.post(f"/intakes/{intake}/assignment", headers=patient, json=body)
    assert refused.status_code == 422 and code(refused) == "ASSIGNMENT_MALFORMED", refused.text
    assert api.get(f"/intakes/{intake}/assignment", headers=patient).json()["choice"] is None


def test_an_empty_assessment_cannot_be_assigned(api, patient, doctor):
    with api.app.state.engine.begin() as c:
        c.execute(text("INSERT INTO intakes (id, patient_id, content_version, region) VALUES ('bare', 'patient-1', 'v', 'knee')"))
    refused = choose(api, patient, "bare")
    assert refused.status_code == 409 and code(refused) == "NOTHING_TO_SEND"
    assert api.get("/intakes/bare/assignment", headers=patient).json()["choice"] is None


def test_only_the_owner_chooses_and_only_a_doctor_takes(api, patient, doctor):
    intake = safe_intake(api, patient, "chest", "owner")
    stranger, physio = login(api, "patient-2", "patient"), login(api, "physio-1", "physiotherapist")
    for who in (stranger, doctor, physio):
        assert choose(api, who, intake).status_code == 403
    for who in (patient, stranger, physio):
        assert take(api, who, intake).status_code == 403
    assert api.get(f"/intakes/{intake}/assignment", headers=stranger).status_code == 403
    assert api.get(f"/intakes/{intake}/assignment", headers=physio).status_code == 403


def test_an_unclear_assessment_can_be_given_to_a_doctor(api, patient, doctor, other):
    sync_all(api, patient, "unsure", safe_answers("abdomen")[:1], "abdomen")
    data = choose(api, patient, "unsure").json()
    assert (data["state"], data["gate"]["verdict"]) == ("sent", "CLARIFY")
    assert seen_in_lists(api, other, "unsure")["sent"] is False


def test_the_patients_own_list_is_not_changed_by_a_choice(api, patient, doctor):
    intake = safe_intake(api, patient, "head", "mine")
    before = api.get("/intakes", headers=patient).json()
    choose(api, patient, intake)
    after = api.get("/intakes", headers=patient).json()
    assert after["total"] == before["total"] and [r["intakeId"] for r in after["intakes"]] == [intake]


def test_taking_a_case_is_recorded(api, patient, doctor):
    intake = safe_intake(api, patient, "lumbar", "recorded")
    choose(api, patient, intake, None)
    take(api, doctor, intake)
    with api.app.state.engine.connect() as c:
        actions = [r[0] for r in c.execute(text("SELECT action FROM doctor_actions WHERE intake_id = :i"), {"i": intake})]
    assert actions.count("took_case") == 1
