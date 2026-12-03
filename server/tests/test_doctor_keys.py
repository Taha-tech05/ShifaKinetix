# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""docs/pending.md SD-8, the parts that need no new data format: the current draft's warnings in the thread detail, and whether an
assessment is finished in the doctor report. Both are doctor-only and optional keys. Draft, awaiting clinician review."""

import pytest
from test_api import api, doctor, login, patient  # noqa: F401 - fixtures are used by name
from test_early_upload import begun, finalize, start
from test_region_sync import danger_case, safe_answers, sync_all

from app.gate import BANKS

ALL = list(BANKS)


def code(reply):
    return reply.json()["detail"]["code"]


def detail(api, who, intake):
    return api.get(f"/doctor/threads/{intake}", headers=who).json()


def save(api, who, intake, text):
    draft = detail(api, who, intake)["latestDraft"]
    reply = api.put(f"/doctor/threads/{intake}/draft", headers=who, json={"baseVersion": draft["version"], "replyText": text})
    assert reply.status_code == 200, reply.text
    return reply.json()


def report(api, who, intake, query=""):
    return api.get(f"/intakes/{intake}/doctor-report{query}", headers=who)


# ---------------------------------------------------------------- the current draft's warnings


def test_the_warnings_follow_the_current_draft(api, patient, doctor):
    sync_all(api, patient, "red", danger_case("shoulder")["answers"], "shoulder")
    first = detail(api, doctor, "red")
    assert first["latestDraftWarnings"] == []  # the fixed draft written by code passes the filter
    saved = save(api, doctor, "red", "Take ibuprofen 400 mg tonight.")
    flagged = detail(api, doctor, "red")["latestDraftWarnings"]
    assert flagged and flagged == saved["warnings"]  # the same names the save reported
    assert "ibuprofen" not in str(flagged) and "400" not in str(flagged)  # reason names only, never the text
    save(api, doctor, "red", "Please come in today.")
    assert detail(api, doctor, "red")["latestDraftWarnings"] == []


@pytest.mark.parametrize("region", ALL)
def test_the_fixed_draft_of_every_region_has_no_warning(api, patient, doctor, region):
    sync_all(api, patient, f"r-{region}", danger_case(region)["answers"], region)
    assert detail(api, doctor, f"r-{region}")["latestDraftWarnings"] == []


def test_every_old_key_of_the_thread_detail_is_still_there(api, patient, doctor):
    sync_all(api, patient, "red", danger_case("shoulder")["answers"], "shoulder")
    assert {"thread", "messages", "latestDraft", "draftHistory"} <= set(detail(api, doctor, "red"))


def test_a_flagged_draft_still_cannot_be_approved(api, patient, doctor):
    sync_all(api, patient, "red", danger_case("shoulder")["answers"], "shoulder")
    version = save(api, doctor, "red", "You have a fracture.")["draft"]["version"]
    assert detail(api, doctor, "red")["latestDraftWarnings"]
    refused = api.post("/doctor/threads/red/approve", headers=doctor, json={"version": version})
    assert refused.status_code == 422 and code(refused) == "REPLY_BLOCKED"


# ---------------------------------------------------------------- completion in the doctor report


def test_the_report_is_exactly_as_before_unless_completion_is_asked_for(api, patient, doctor):
    sync_all(api, patient, "plain", safe_answers("shoulder"), "shoulder")
    default = report(api, doctor, "plain").json()
    assert "completion" not in default  # the phone's report check refuses keys it does not know
    asked = report(api, doctor, "plain", "?include=completion").json()
    assert asked["completion"] == "not_recorded"
    assert {k: v for k, v in asked.items() if k != "completion"} == default


@pytest.mark.parametrize("region", ALL)
def test_completion_follows_start_and_finalize_in_every_region(api, patient, doctor, region):
    answers = safe_answers(region)
    begun(api, patient, "e", answers, region)
    unfinished = report(api, doctor, "e", "?include=completion").json()
    assert unfinished["completion"] == "in_progress" and unfinished["gate"]["verdict"] == "CLARIFY"
    assert unfinished["differential"] == [] and unfinished["downstream"] == "blocked_by_gate"
    assert finalize(api, patient, "e", answers).status_code == 200
    assert report(api, doctor, "e", "?include=completion").json()["completion"] == "complete"


def test_a_started_assessment_that_was_never_uploaded_further_is_unfinished(api, patient, doctor):
    assert start(api, patient, "empty").status_code == 200
    asked = report(api, doctor, "empty", "?include=completion").json()
    assert asked["completion"] == "in_progress" and asked["gate"]["verdict"] != "SAFE"


@pytest.mark.parametrize("query", ["?include=everything", "?include=", "?include=Completion"])
def test_an_unknown_include_is_refused(api, patient, doctor, query):
    sync_all(api, patient, "plain", safe_answers("shoulder"), "shoulder")
    refused = report(api, doctor, "plain", query)
    assert refused.status_code == 422 and code(refused) == "INCLUDE_UNKNOWN"


def test_only_a_doctor_who_may_open_the_case_reads_it(api, patient, doctor):
    sync_all(api, patient, "plain", safe_answers("shoulder"), "shoulder")
    assert report(api, patient, "plain", "?include=completion").status_code == 403
    assert report(api, login(api, "physio-1", "physiotherapist"), "plain", "?include=completion").status_code == 403
    assert api.get("/intakes/plain/doctor-report?include=completion").status_code == 401
