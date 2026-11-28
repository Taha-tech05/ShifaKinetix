# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""A phrase hit is not an answer (shared/formats.md, version 3). Draft, awaiting clinician review.

The detector finds a danger in typed text. It records the hit (append-only, no text), the chat asks the fixed question, and until
the patient answers it AFTER the hit, the gate sees "not sure". A hit can only move a question towards CLARIFY or RED_FLAG: it
never lowers a danger answer and never creates an answer.
"""

import json

import pytest
from sqlalchemy import text as sql
from test_api import answer, api, complete_screen, patient, send  # noqa: F401

from app import gate as gate_module
from app import phrase_detector, store

INTAKE = "hit-1"


@pytest.fixture
def safe(api, patient):
    complete_screen(api, patient, INTAKE)
    return patient


def chat(api, who, text):
    reply = api.post(f"/intakes/{INTAKE}/chat", json={"text": text}, headers=who)
    assert reply.status_code == 200, reply.text
    return reply.json()


def gate_of(api, who):
    return api.get(f"/intakes/{INTAKE}/gate", headers=who).json()["verdict"]


def hits(api):
    with api.app.state.engine.connect() as c:
        return c.execute(sql("SELECT question_id, source, entry_id, lang FROM detector_hits ORDER BY id")).all()


# ---------------------------------------------------------------- the overlay raises, never lowers

CHEST = {"questionId": "chest", "type": "yesno", "value": False, "state": "answered"}


def test_a_low_risk_answer_to_an_opened_question_counts_as_not_sure():
    out = store._with_open_hits([CHEST], {"chest"}, gate_module.SHOULDER)
    assert out == [{"questionId": "chest", "type": "yesno", "value": None, "state": "unknown"}]


def test_a_danger_answer_is_never_lowered_by_a_hit():
    yes = {**CHEST, "value": True}
    assert store._with_open_hits([yes], {"chest"}, gate_module.SHOULDER) == [yes]


def test_a_not_sure_answer_keeps_its_clarification_mark():
    unsure = {"questionId": "chest", "type": "yesno", "value": None, "state": "unknown", "clarificationAttempted": True}
    assert store._with_open_hits([unsure], {"chest"}, gate_module.SHOULDER) == [unsure]


def test_other_questions_and_the_input_are_untouched():
    other = {"questionId": "breathing", "type": "yesno", "value": False, "state": "answered"}
    original = [dict(CHEST), dict(other)]
    out = store._with_open_hits(original, {"chest"}, gate_module.SHOULDER)
    assert out[1] == other and original == [CHEST, other]  # nothing is changed in place


def test_nothing_changes_when_no_question_is_open():
    assert store._with_open_hits([CHEST], set(), gate_module.SHOULDER) == [CHEST]


# ---------------------------------------------------------------- the hold: never SAFE while a hit is unanswered

SAFE_GATE = {"verdict": "SAFE", "level": "ROUTINE", "score": 0, "firedRules": []}


def test_safe_becomes_clarify_while_a_question_is_open_and_says_why():
    held = store.hold_for_open_hits(SAFE_GATE, {"numb", "chest"})
    assert held["verdict"] == "CLARIFY" and held["level"] is None
    assert [r["ruleId"] for r in held["firedRules"]] == ["H_chest", "H_numb"]
    assert all(r["source"] and r["reason"] for r in held["firedRules"])
    assert SAFE_GATE["verdict"] == "SAFE" and SAFE_GATE["firedRules"] == []  # the input is not changed


@pytest.mark.parametrize("verdict", ["RED_FLAG", "CLARIFY"])
def test_red_flag_and_clarify_are_never_changed_by_the_hold(verdict):
    gate = {"verdict": verdict, "level": None, "score": 0, "firedRules": []}
    assert store.hold_for_open_hits(gate, {"chest"}) is gate


def test_no_open_question_no_hold():
    assert store.hold_for_open_hits(SAFE_GATE, set()) is SAFE_GATE


# ---------------------------------------------------------------- end to end

def test_a_hit_on_a_question_that_is_not_asked_still_holds_the_verdict(api, safe):
    """numb is a linked question: the gate asks it only when another answer opens it, so an unknown answer alone changes nothing."""
    assert gate_of(api, safe) == "SAFE"
    reply = chat(api, safe, "my hand went numb")
    assert reply["detected"] == ["numb"] and reply["gate"]["verdict"] == "CLARIFY"
    assert reply["next"]["action"] == "ask_question" and reply["next"]["questionId"] == "numb"
    assert gate_of(api, safe) == "CLARIFY"  # every read agrees, not only the chat
    send(api, safe, INTAKE, answer("numb", "no"))  # the patient's own answer, after the hit
    assert gate_of(api, safe) == "SAFE"


def test_an_answer_given_before_the_hit_does_not_lift_it(api, safe):
    send(api, safe, INTAKE, answer("chest", "no"))
    chat(api, safe, "I have chest pain")
    assert gate_of(api, safe) == "CLARIFY"
    send(api, safe, INTAKE, answer("chest", "no"))  # again, but now after the hit
    assert gate_of(api, safe) == "SAFE"


def test_a_second_hit_reopens_a_question_the_patient_already_answered(api, safe):
    chat(api, safe, "I have chest pain")
    send(api, safe, INTAKE, answer("chest", "no"))
    assert gate_of(api, safe) == "SAFE"
    chat(api, safe, "the chest pain is back")
    assert gate_of(api, safe) == "CLARIFY"


def test_the_hit_is_recorded_append_only_with_no_text(api, safe):
    marker = "zq-chest-marker-0712"
    chat(api, safe, f"I have chest pain {marker}")
    assert hits(api) == [("chest", "chat", "chest_en", "en")]
    with api.app.state.engine.connect() as c:
        values = [str(v) for row in c.execute(sql("SELECT * FROM detector_hits")).all() for v in row]
    assert not [v for v in values if marker in v or "chest pain" in v]
    for statement in ("UPDATE detector_hits SET question_id = 'x'", "DELETE FROM detector_hits"):
        with pytest.raises(Exception, match="append-only"), api.app.state.engine.begin() as c:
            c.execute(sql(statement))


def test_a_message_with_no_danger_records_nothing_and_opens_nothing(api, safe):
    reply = chat(api, safe, "my shoulder hurts when I lift my arm")
    assert reply["detected"] == [] and hits(api) == [] and reply["gate"]["verdict"] == "SAFE"


def test_the_gate_run_is_audited_with_the_hold(api, safe):
    gate_of(api, safe)
    chat(api, safe, "my hand went numb")
    gate_of(api, safe)  # a read runs the gate and writes the audit row
    with api.app.state.engine.connect() as c:
        rows = c.execute(sql("SELECT verdict, fired_rules_json FROM audit_log ORDER BY id")).all()
    assert [r for r in rows if r[0] == "CLARIFY" and "H_numb" in r[1]], "the audit log never shows the hold"


# ---------------------------------------------------------------- the detector reads each region's own list

def test_every_region_has_a_phrase_list_through_the_universal_questions_and_nothing_else_does():
    assert all(phrase_detector.supports(region) for region in gate_module.BANKS)
    assert not any(phrase_detector.supports(r) for r in ("nonsense", "", "Knee", "KNEE", "knee "))  # a region name is exact
    assert phrase_detector.supports(None) is False and phrase_detector.supports(["shoulder"]) is False and phrase_detector.supports(3) is False
    shape = next(e for e in phrase_detector.ENTRIES if e["questionId"] == "shape")  # a region-specific entry stays with its own region
    assert phrase_detector._serves(shape, "shoulder") and not any(phrase_detector._serves(shape, r) for r in gate_module.BANKS if r != "shoulder")


def test_a_universal_phrase_serves_every_region_but_a_region_specific_one_never_leaves_its_region():
    assert [h.question_id for h in phrase_detector.detect("I have chest pain", "shoulder")] == ["chest"]
    assert [h.question_id for h in phrase_detector.detect("I have chest pain", "knee")] == ["chest"]  # chest pain means the same in every bank
    assert phrase_detector.detect("my shoulder is dislocated", "knee") == []  # but a shoulder phrase is not a knee phrase
    assert phrase_detector.detect("I have chest pain", "not-a-region") == []  # and an unregistered region is never read as another one


def entry(region, question_id, value=True, entry_id="t1"):
    return {"id": entry_id, "questionId": question_id, "value": value, "lang": "en", "phrases": ["some words"], "region": region}


def test_an_entry_is_checked_against_its_own_regions_bank():
    knee = gate_module.bank_for("knee")
    question = next(q for q in knee.questions if q.get("dangerAnswers") and q["type"] == "yesno")
    assert phrase_detector._compile([entry("knee", question["questionId"], question["dangerAnswers"][0])])
    with pytest.raises(ValueError, match="no question bank"):
        phrase_detector._compile([entry("no-such-region", "chest")])
    with pytest.raises(ValueError, match="unknown question"):
        phrase_detector._compile([entry("knee", "a-shoulder-only-question")])
    with pytest.raises(ValueError, match="not a danger answer"):
        phrase_detector._compile([entry("knee", question["questionId"], "not-a-danger-value")])


def test_entries_without_a_region_are_shoulder_entries():
    data = json.loads((gate_module.SHARED_DIR / "red_flag_phrases.json").read_text(encoding="utf-8"))
    assert all(e.get("region", "shoulder") == "shoulder" for e in data["entries"])


def test_the_write_in_works_for_another_region_and_stays_off_only_when_that_region_has_no_phrases(api, patient, monkeypatch):
    first = gate_module.bank_for("knee").questions[0]
    event = {"idempotencyKey": "k1", "intakeId": "knee-intake", "contentVersion": gate_module.BANKS["knee"].content_version, "region": "knee",
             "answer": {"questionId": first["questionId"], "type": first["type"], "value": None, "state": "unknown"}}
    assert api.post("/sync/answers", json=event, headers=patient).status_code == 200
    body = {"intake_id": "knee-intake", "question_id": first["questionId"], "text": "no", "lang": "en"}
    assert api.post("/answers/match", json=body, headers=patient).status_code == 200  # the knee has phrases (the universal ones)
    monkeypatch.setattr(phrase_detector, "supports", lambda region: False)  # a region that would have none
    reply = api.post("/answers/match", json=body, headers=patient)
    assert reply.status_code == 409 and reply.json()["detail"]["code"] == "REGION_NOT_ENABLED"
    assert store.NO_PHRASE_LIST_MESSAGE in reply.text
