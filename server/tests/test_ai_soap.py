# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""Taha, 2026-12-07: a grounded S/O/A/P wording for ANY case a doctor opens. Off by default, doctor-only, facts + verified excerpts in,
filtered wording out, nothing stored, and a failure falls back to the phone's own text."""

import json

import pytest
from test_ai_draft import Spy, code, escalated
from test_api import api, doctor, patient, safe_case  # noqa: F401 - fixtures are used by name
from test_evidence import index  # noqa: F401

from app import ai_draft

GOOD = {"s": "The patient reported pain on lifting the arm.", "o": "Movement checks were recorded as listed.",
        "a": "The care level is routine; the reference text describes pain on overhead lifting in general.",
        "p": "Relative rest and an in-person exam are suggested for the doctor to confirm."}
SENTINEL = "zebra-pasta-4471"


@pytest.fixture(autouse=True)
def switched_on(monkeypatch):
    monkeypatch.setenv(ai_draft.FLAG, "1")
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.delenv("SHIFA_LLM", raising=False)


def ask(api, who, intake="intake-1"):
    return api.post(f"/intakes/{intake}/ai-soap", headers=who)


def test_off_unless_switched_on_and_the_model_is_not_asked(api, patient, doctor, monkeypatch):
    monkeypatch.setenv(ai_draft.FLAG, "0")
    spy = Spy(GOOD)
    api.app.state.draft_llm = spy
    safe_case(api, patient)
    refused = ask(api, doctor)
    assert refused.status_code == 409 and code(refused) == "AI_DRAFT_OFF" and spy.calls == []


def test_a_patient_cannot_ask(api, patient, doctor):
    api.app.state.draft_llm = Spy(GOOD)
    safe_case(api, patient)
    assert ask(api, patient).status_code == 403


def test_a_safe_case_gets_a_grounded_draft_with_its_sources_and_nothing_is_stored(api, patient, doctor, index):
    spy = Spy(GOOD)
    api.app.state.draft_llm = spy
    api.app.state.rag_index = index
    safe_case(api, patient)
    body = ask(api, doctor).json()
    assert body["by"] == "ai" and body["soap"] == GOOD and body["label"] == ai_draft.GROUNDED_LABEL
    assert body["sources"] and all(s["source"] == "statpearls" and s["quote"] for s in body["sources"])
    sent = json.loads(spy.calls[0][1])
    assert set(sent) == {"region", "careLevel", "ruleReasons", "facts", "referenceExcerpts"}
    assert sent["referenceExcerpts"] and sent["referenceExcerpts"][0]["text"] in {s["quote"] for s in body["sources"]}
    assert "never reorder" in spy.calls[0][0].lower() and "never reassure" in spy.calls[0][0].lower()


def test_without_a_corpus_the_draft_is_labelled_plain_and_has_no_excerpts(api, patient, doctor):
    spy = Spy(GOOD)
    api.app.state.draft_llm = spy
    api.app.state.rag_index = None
    safe_case(api, patient)
    body = ask(api, doctor).json()
    assert body["by"] == "ai" and body["sources"] == [] and body["label"] == ai_draft.PLAIN_LABEL
    assert json.loads(spy.calls[0][1])["referenceExcerpts"] == []


def test_the_model_never_sees_the_patients_words_name_or_email(api, patient, doctor, index):
    spy = Spy(GOOD)
    api.app.state.draft_llm = spy
    api.app.state.rag_index = index
    safe_case(api, patient)
    api.post("/intakes/intake-1/chat", headers=patient, json={"text": f"tell the doctor {SENTINEL}"})
    ask(api, doctor)
    prompt = spy.calls[0][1]
    assert SENTINEL not in prompt and "patient-1" not in prompt and "@" not in prompt


@pytest.mark.parametrize("reply, reason", [
    (None, "invalid_output"), ("not json", "invalid_output"), ({**GOOD, "extra": 1}, "invalid_output"),
    ({**GOOD, "p": ""}, "invalid_output"), ({**GOOD, "p": "x" * 701}, "invalid_output"),
    ({**GOOD, "p": "Take ibuprofen 400 mg tonight."}, "blocked_by_text_filter"),
    ({**GOOD, "a": "You have a fracture."}, "blocked_by_text_filter"),
])
def test_an_unusable_output_falls_back_to_the_phones_own_text(api, patient, doctor, reply, reason):
    api.app.state.draft_llm = lambda system, user: reply if not isinstance(reply, dict) else json.dumps(reply)
    safe_case(api, patient)
    assert ask(api, doctor).json() == {"by": "code", "reason": reason, "soap": None, "sources": [], "label": None}


def test_a_failing_or_missing_model_falls_back(api, patient, doctor):
    def broken(system, user):
        raise TimeoutError("slow")

    safe_case(api, patient)
    api.app.state.draft_llm = broken
    assert ask(api, doctor).json()["reason"] == "model_error:TimeoutError"
    api.app.state.draft_llm = None
    assert ask(api, doctor).json()["reason"] == "model_unavailable"


def test_a_referred_case_still_works_and_the_fixed_urgent_advice_is_last_and_reassurance_is_refused(api, patient, doctor):
    api.app.state.draft_llm = Spy(GOOD)
    escalated(api, patient)
    body = ask(api, doctor, "red").json()
    assert body["by"] == "ai" and body["soap"]["p"].endswith(ai_draft.URGENT_ADVICE) and body["sources"] == []
    api.app.state.draft_llm = Spy({**GOOD, "a": "Do not worry, it is nothing serious."})
    assert ask(api, doctor, "red").json()["reason"] == "reassuring"
