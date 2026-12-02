# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""docs/pending.md SD-10: an AI-written suggestion for the doctor's draft, off by default, only when a doctor asks. Draft, awaiting
clinician review. Nothing here lets a model decide anything: the gate has already referred the case, and the result is only a draft."""

import json

import pytest
from test_api import api, doctor, login, patient  # noqa: F401 - fixtures are used by name
from test_region_sync import danger_case, safe_answers, sync_all

from app import ai_draft, threads
from app.gate import BANKS

ALL = list(BANKS)
GOOD = {"doctorNote": "The patient reported the answers listed above and the safety check referred them.",
        "replyText": "A doctor will look at your answers."}
SENTINEL = "zebra-pasta-4471"  # a word only the patient's own chat message contains


@pytest.fixture(autouse=True)
def switched_on(monkeypatch):
    monkeypatch.setenv(ai_draft.FLAG, "1")
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.delenv("SHIFA_LLM", raising=False)


def says(reply):
    return lambda system, user: reply if isinstance(reply, str) else json.dumps(reply)


class Spy:
    def __init__(self, reply):
        self.reply, self.calls = reply, []

    def __call__(self, system, user):
        self.calls.append((system, user))
        return self.reply if isinstance(self.reply, str) else json.dumps(self.reply)


def code(reply):
    return reply.json()["detail"]["code"]


def escalated(api, patient, intake="red", region="shoulder"):
    sync_all(api, patient, intake, danger_case(region)["answers"], region)
    return intake


def ask(api, who, intake="red"):
    return api.post(f"/doctor/threads/{intake}/suggestion", headers=who)


def drafts(api, who, intake="red"):
    return api.get(f"/doctor/threads/{intake}", headers=who).json()["draftHistory"]


# ---------------------------------------------------------------- off by default


def test_it_is_off_unless_switched_on_and_then_nothing_is_stored_or_asked(api, patient, doctor, monkeypatch):
    monkeypatch.delenv(ai_draft.FLAG)
    spy = Spy(GOOD)
    api.app.state.draft_llm = spy
    escalated(api, patient)
    before = len(drafts(api, doctor))
    refused = ask(api, doctor)
    assert refused.status_code == 409 and code(refused) == "AI_DRAFT_OFF"
    assert spy.calls == [] and len(drafts(api, doctor)) == before
    monkeypatch.setenv(ai_draft.FLAG, "0")
    assert code(ask(api, doctor)) == "AI_DRAFT_OFF"  # only "1" switches it on


# ---------------------------------------------------------------- what the model receives and what it may return


@pytest.mark.parametrize("region", ALL)
def test_a_good_suggestion_becomes_a_labelled_draft_in_every_region(api, patient, doctor, region):
    api.app.state.draft_llm = Spy(GOOD)
    escalated(api, patient, "red", region)
    reply = ask(api, doctor)
    assert reply.status_code == 200, reply.text
    body = reply.json()
    assert body["suggestion"] == {"by": "ai", "reason": None}
    draft = body["draft"]
    assert (draft["author"], draft["status"], draft["soap"]["generatedBy"], draft["soap"]["aiLabel"]) == ("ai", "draft", "ai", ai_draft.LABEL)
    assert draft["soap"]["plan"][0] == f"{ai_draft.LABEL}: {GOOD['doctorNote']}"
    assert draft["replyText"] == f"{GOOD['replyText']} {ai_draft.URGENT_ADVICE}"  # the fixed urgent advice is always last
    assert draft["soap"]["assessment"]["gateVerdict"] == "RED_FLAG"  # the safety result is the gate's, untouched
    assert len(drafts(api, doctor)) == 2  # the code-built draft stays as version 1


def test_the_model_sees_structured_facts_only_never_the_patients_words_name_or_email(api, patient, doctor):
    spy = Spy(GOOD)
    api.app.state.draft_llm = spy
    escalated(api, patient)
    api.post("/intakes/red/chat", headers=patient, json={"text": f"please tell the doctor {SENTINEL}"})
    assert ask(api, doctor).status_code == 200
    (system, prompt), = spy.calls
    sent = json.loads(prompt)
    assert set(sent) == {"region", "careLevel", "ruleReasons", "facts"}
    assert sent["region"] == "shoulder" and sent["careLevel"] in ("URGENT", "EMERGENCY") and sent["ruleReasons"] and sent["facts"]
    assert SENTINEL not in prompt and "patient-1" not in prompt and "@" not in prompt  # no words, id or email
    assert "never diagnose" in system and "never reassure" in system


@pytest.mark.parametrize("reply, reason", [
    (None, "invalid_output"), ("not json", "invalid_output"), ("[]", "invalid_output"), ('{"doctorNote": "x"}', "invalid_output"),
    ({**GOOD, "extra": 1}, "invalid_output"), ({"doctorNote": "", "replyText": "x"}, "invalid_output"),
    ({"doctorNote": 5, "replyText": "x"}, "invalid_output"), ({**GOOD, "replyText": "x" * 601}, "invalid_output"),
    ({**GOOD, "replyText": "Take ibuprofen 400 mg tonight."}, "blocked_by_text_filter"),
    ({**GOOD, "doctorNote": "You have a fracture."}, "blocked_by_text_filter"),
    ({**GOOD, "replyText": "Do not worry, it is nothing serious."}, "reassuring"),
    ({**GOOD, "replyText": "This is minor and can wait."}, "reassuring"),
    ({**GOOD, "doctorNote": "You are fine."}, "reassuring"),
])
def test_an_unusable_output_gives_the_code_built_draft_and_says_why(api, patient, doctor, reply, reason):
    api.app.state.draft_llm = lambda system, user: reply if not isinstance(reply, dict) else json.dumps(reply)
    escalated(api, patient)
    body = ask(api, doctor).json()
    assert body["suggestion"] == {"by": "code", "reason": reason}
    soap = body["draft"]["soap"]
    assert soap["generatedBy"] == "code" and "aiLabel" not in soap
    assert body["draft"]["replyText"] == drafts(api, doctor)[0]["replyText"]  # the same fixed reply as the first draft


def test_a_failing_or_missing_model_gives_the_code_built_draft(api, patient, doctor):
    def broken(system, user):
        raise TimeoutError("slow")

    escalated(api, patient)
    api.app.state.draft_llm = broken
    assert ask(api, doctor).json()["suggestion"] == {"by": "code", "reason": "model_error:TimeoutError"}
    api.app.state.draft_llm = None  # no key and no mock
    assert ask(api, doctor).json()["suggestion"] == {"by": "code", "reason": "model_unavailable"}


def test_the_mock_model_works_without_a_key(api, patient, doctor, monkeypatch):
    monkeypatch.setenv("SHIFA_LLM", "mock")
    escalated(api, patient)
    body = ask(api, doctor).json()
    assert body["suggestion"] == {"by": "ai", "reason": None} and body["draft"]["soap"]["aiModel"] == "mock"


# ---------------------------------------------------------------- only a draft, only for a referred case, only a doctor


def test_the_suggestion_is_only_a_draft_the_doctor_can_edit_and_approve(api, patient, doctor):
    api.app.state.draft_llm = Spy(GOOD)
    escalated(api, patient)
    draft = ask(api, doctor).json()["draft"]
    version = draft["version"]
    assert threads.reply_warnings(draft["replyText"]) == []  # it passes the same filter that blocks approval of flagged text
    assert api.get("/doctor/threads/red", headers=doctor).json()["thread"]["status"] == "escalated"  # nothing was sent to the patient
    done = api.post("/doctor/threads/red/approve", headers=doctor, json={"version": version})
    assert done.status_code == 200 and done.json()["threadStatus"] == "doctor_replied"


def test_a_case_that_was_not_escalated_gets_no_suggestion(api, patient, doctor):
    spy = Spy(GOOD)
    api.app.state.draft_llm = spy
    sync_all(api, patient, "calm", safe_answers("shoulder"), "shoulder")
    refused = ask(api, doctor, "calm")
    assert refused.status_code in (404, 409) and spy.calls == []


def test_only_a_doctor_asks_and_it_is_recorded_and_audited(api, patient, doctor):
    api.app.state.draft_llm = Spy(GOOD)
    escalated(api, patient)
    assert api.post("/doctor/threads/red/suggestion", headers=patient).status_code == 403
    assert api.post("/doctor/threads/red/suggestion").status_code == 401
    assert ask(api, doctor).status_code == 200
    audit = api.get("/intakes/red/audit", headers=doctor).json()
    assert "requested_ai_draft" in [a["action"] for a in audit["doctorActions"]]
    assert "ai_draft" in [r["cause"] for r in audit["gateRuns"]]  # the gate ran first, and is on the record


def test_the_normal_draft_route_is_unchanged_and_never_calls_a_model(api, patient, doctor):
    spy = Spy(GOOD)
    api.app.state.draft_llm = spy
    escalated(api, patient)
    body = api.post("/doctor/threads/red/draft", headers=doctor).json()
    assert body["draft"]["soap"]["generatedBy"] == "code" and "suggestion" not in body and spy.calls == []
