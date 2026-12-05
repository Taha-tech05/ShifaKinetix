# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""docs/pending.md SD-11 (text part), as designed in docs/review/sd11-messages.md. Draft, awaiting clinician review.

A patient's words reach the doctor only through the chat route (CLAUDE.md), with no agent and no model, after the phrase check and
the gate. A doctor can send further replies. Nothing here changes a gate rule."""

import pytest
from test_api import api, doctor, login, patient  # noqa: F401 - fixtures are used by name
from test_region_sync import cases, danger_case, safe_answers, sync_all

from app import chat, phrase_detector
from app.gate import BANKS
from app.report import referral_for

NUMB = "my arm has gone numb"
OFF = "ankle"  # a region removed from READY_REGIONS by the tests below, to prove the guard still holds


def code(reply):
    return reply.json()["detail"]["code"]


def say(api, who, intake, text="hello", **extra):
    if "to" in extra and "lang" not in extra:  # a message to a doctor must name its language (DEC-9)
        extra["lang"] = "en"
    return api.post(f"/intakes/{intake}/chat", headers=who, json={"text": text, **extra})


def sent_case(api, patient, intake="case", region="shoulder"):
    sync_all(api, patient, intake, safe_answers(region), region)
    assert api.post(f"/intakes/{intake}/send", headers=patient).json()["state"] == "sent"
    return intake


def first_reply(api, doctor, intake):
    reply = api.post(f"/doctor/sent/{intake}/reply", headers=doctor, json={"replyText": "Please book a visit."})
    assert reply.status_code == 200, reply.text


def follow_up(api, doctor, intake, text="One more thing: bring your reports.", seen=None):
    seen = api.get(f"/intakes/{intake}/chat", headers=doctor).json()["lastId"] if seen is None else seen
    return api.post(f"/doctor/sent/{intake}/followups", headers=doctor, json={"replyText": text, "lastSeenMessageId": seen})


def patient_messages(api, who, intake):
    return [m for m in api.get(f"/intakes/{intake}/chat", headers=who).json()["messages"] if m["role"] == "patient"]


def doctor_messages(api, who, intake):
    return [m for m in api.get(f"/intakes/{intake}/chat", headers=who).json()["messages"] if m["role"] == "doctor"]


def waiting(api, doctor, intake):
    listed = next(t for t in api.get("/doctor/threads", headers=doctor).json()["threads"] if t["intakeId"] == intake)
    detail = api.get(f"/doctor/threads/{intake}", headers=doctor).json()["thread"]
    assert (listed["awaitingDoctor"], listed["lastPatientMessageAt"]) == (detail["awaitingDoctor"], detail["lastPatientMessageAt"])
    return listed["awaitingDoctor"]


def never(*args, **kwargs):
    raise AssertionError("no agent and no model for a message to a doctor")


# ---------------------------------------------------------------- the doctor can see that a message is waiting


def test_a_waiting_message_is_flagged_until_an_approved_reply(api, patient, doctor):
    sync_all(api, patient, "red", danger_case("shoulder")["answers"], "shoulder")
    say(api, patient, "red", "I am waiting")
    assert waiting(api, doctor, "red") is True
    for _ in range(2):  # reading, opening and listing never clear it
        api.get("/doctor/threads/red", headers=doctor)
        api.get("/intakes/red/chat", headers=doctor)
    assert waiting(api, doctor, "red") is True
    draft = api.get("/doctor/threads/red", headers=doctor).json()["latestDraft"]
    saved = api.put("/doctor/threads/red/draft", headers=doctor, json={"baseVersion": draft["version"], "replyText": "Come in today."})
    assert waiting(api, doctor, "red") is True  # a saved draft is not a reply
    api.post("/doctor/threads/red/approve", headers=doctor, json={"version": saved.json()["draft"]["version"]})
    assert waiting(api, doctor, "red") is False
    say(api, patient, "red", "thank you, one more question")
    assert waiting(api, doctor, "red") is True


def test_the_old_keys_of_the_doctor_lists_are_all_still_there(api, patient, doctor):
    sync_all(api, patient, "red", danger_case("shoulder")["answers"], "shoulder")
    row = api.get("/doctor/threads", headers=doctor).json()["threads"][0]
    assert {"intakeId", "patientId", "patientName", "status", "escalatedAt", "messageCount"} <= set(row)
    sent_case(api, patient, "calm")
    case = api.get("/doctor/sent", headers=doctor).json()["cases"][0]
    assert {"intakeId", "state", "sentAt", "repliedAt", "patientId", "patientName", "region", "lastGateVerdict"} <= set(case)
    assert (case["awaitingDoctor"], case["lastPatientMessageAt"]) == (False, None)


# ---------------------------------------------------------------- a retry stores nothing twice


def test_a_retry_with_the_same_id_stores_nothing_twice(api, patient, doctor):
    sync_all(api, patient, "red", danger_case("shoulder")["answers"], "shoulder")
    first = say(api, patient, "red", "I am waiting", clientMessageId="m-1")
    again = say(api, patient, "red", "I am waiting", clientMessageId="m-1")
    assert first.status_code == again.status_code == 200
    assert again.json()["reply"]["text"] == first.json()["reply"]["text"] and again.json()["threadStatus"] == first.json()["threadStatus"]
    assert [m["text"] for m in patient_messages(api, patient, "red")].count("I am waiting") == 1
    say(api, patient, "red", "I am waiting")  # without an id it is a new message, as before
    assert [m["text"] for m in patient_messages(api, patient, "red")].count("I am waiting") == 2


def test_the_same_id_with_other_words_is_refused(api, patient):
    sync_all(api, patient, "red", danger_case("shoulder")["answers"], "shoulder")
    say(api, patient, "red", "first words", clientMessageId="m-1")
    refused = say(api, patient, "red", "zebra pasta", clientMessageId="m-1")
    assert refused.status_code == 409 and code(refused) == "MESSAGE_ID_REUSED"
    assert "zebra pasta" not in refused.text and [m["text"] for m in patient_messages(api, patient, "red")] == ["first words"]


@pytest.mark.parametrize("bad", ["has space", "a%b", "x" * 101, "", 5, ["m"], "ü"])
def test_a_bad_client_id_is_refused_and_nothing_is_stored(api, patient, bad):
    sync_all(api, patient, "red", danger_case("shoulder")["answers"], "shoulder")
    assert code(say(api, patient, "red", "words", clientMessageId=bad)) == "MESSAGE_MALFORMED"
    assert patient_messages(api, patient, "red") == []


# ---------------------------------------------------------------- a patient's message to the doctor on a sent case


def test_a_message_on_a_case_that_was_not_sent_is_refused(api, patient):
    sync_all(api, patient, "plain", safe_answers("shoulder"), "shoulder")
    refused = say(api, patient, "plain", "for the doctor", to="doctor")
    assert refused.status_code == 409 and code(refused) == "NOT_SENT"
    assert patient_messages(api, patient, "plain") == []


def test_a_message_to_the_doctor_runs_no_agent_and_no_model(api, patient, doctor, monkeypatch):
    monkeypatch.setattr(chat, "build_agent", never)
    monkeypatch.setattr(chat, "run_turn", never)
    sent_case(api, patient)
    reply = say(api, patient, "case", "my knee is fine now", to="doctor", clientMessageId="d-1").json()
    assert reply["reply"] == {"text": chat.DOCTOR_MESSAGE_NOTICE, "kind": "notice"}
    assert (reply["threadStatus"], reply["escalated"], reply["gate"]["verdict"]) == ("open", False, "SAFE")
    assert patient_messages(api, patient, "case")[0]["meta"]["to"] == "doctor"
    assert waiting(api, doctor, "case") is True
    again = say(api, patient, "case", "my knee is fine now", to="doctor", clientMessageId="d-1")
    assert again.status_code == 200 and len(patient_messages(api, patient, "case")) == 1


def test_without_to_a_sent_case_still_talks_to_the_ai_chat(api, patient):
    sent_case(api, patient)
    reply = say(api, patient, "case", "hello").json()
    assert reply["reply"]["kind"] != "notice" or reply["reply"]["text"] != chat.DOCTOR_MESSAGE_NOTICE
    assert patient_messages(api, patient, "case")[0]["meta"].get("to") is None


@pytest.mark.parametrize("to", ["patient", "", 1, ["doctor"]])
def test_only_doctor_is_a_valid_to(api, patient, to):
    sent_case(api, patient)
    assert code(say(api, patient, "case", "hello", to=to)) == "MESSAGE_MALFORMED"


def test_a_danger_phrase_in_a_message_to_the_doctor_is_recorded_and_never_safe(api, patient, doctor, monkeypatch):
    monkeypatch.setattr(chat, "build_agent", never)
    sent_case(api, patient)
    reply = say(api, patient, "case", NUMB, to="doctor").json()
    assert reply["detected"] and reply["gate"]["verdict"] != "SAFE"
    assert reply["escalated"] or reply["next"]["action"] == "ask_question", reply
    assert reply["reply"]["text"] != chat.DOCTOR_MESSAGE_NOTICE  # a fixed question or the referral comes first


def test_on_an_escalated_thread_every_message_goes_to_the_doctor_with_or_without_to(api, patient, doctor):
    sync_all(api, patient, "red", red_flag_at("URGENT"), "shoulder")  # below the Emergency level, where the box is allowed
    for extra in ({}, {"to": "doctor"}):
        reply = say(api, patient, "red", "still waiting", **extra)
        assert reply.status_code == 200 and reply.json()["threadStatus"] == "escalated"
    assert [m["text"] for m in patient_messages(api, patient, "red")].count("still waiting") == 2


def test_the_hourly_limit_refuses_the_next_message_but_never_a_danger_phrase(api, patient, doctor, monkeypatch):
    monkeypatch.setattr(chat, "MESSAGES_PER_HOUR", 3)
    sent_case(api, patient)
    for n in range(3):
        assert say(api, patient, "case", f"note {n}", to="doctor").status_code == 200
    limited = say(api, patient, "case", "one more note", to="doctor")
    assert limited.status_code == 429 and code(limited) == "RATE_LIMITED"
    assert "one more note" not in [m["text"] for m in patient_messages(api, patient, "case")]
    danger = say(api, patient, "case", NUMB, to="doctor")
    assert danger.status_code == 200 and danger.json()["detected"]


def test_where_danger_phrases_cannot_be_checked_nothing_is_stored(api, patient, monkeypatch):
    monkeypatch.setattr(phrase_detector, "READY_REGIONS", frozenset(BANKS) - {OFF})
    sync_all(api, patient, "off-case", safe_answers(OFF), OFF)
    assert api.post("/intakes/off-case/send", headers=patient).status_code == 200
    refused = say(api, patient, "off-case", "for the doctor", to="doctor", region=OFF)
    assert refused.status_code == 409 and code(refused) == "REGION_NOT_ENABLED"
    assert patient_messages(api, patient, "off-case") == []


# ---------------------------------------------------------------- the phone is told whether the box may be shown, only on request


def test_messaging_state_appears_only_when_asked_for(api, patient, monkeypatch):
    monkeypatch.setattr(phrase_detector, "READY_REGIONS", frozenset(BANKS) - {OFF})
    sync_all(api, patient, "plain", safe_answers("shoulder"), "shoulder")
    default = api.get("/intakes/plain/chat", headers=patient).json()
    assert "doctorMessaging" not in default  # the phone's parser refuses keys it does not know
    def asked(intake):
        return api.get(f"/intakes/{intake}/chat?include=messaging", headers=patient).json()["doctorMessaging"]

    assert asked("plain") == {"canSend": False, "reason": "case_not_sent"}
    sent_case(api, patient)
    assert asked("case") == {"canSend": True, "reason": None}
    sync_all(api, patient, "red", red_flag_at("URGENT"), "shoulder")
    assert asked("red") == {"canSend": True, "reason": None}
    sync_all(api, patient, "off-case", safe_answers(OFF), OFF)
    assert asked("off-case") == {"canSend": False, "reason": "region_not_enabled"}
    assert code(api.get("/intakes/plain/chat?include=everything", headers=patient)) == "INCLUDE_UNKNOWN"


# ---------------------------------------------------------------- the doctor's further replies to a sent case


def test_a_follow_up_needs_the_first_reply(api, patient, doctor):
    sent_case(api, patient)
    refused = follow_up(api, doctor, "case", seen=0)
    assert refused.status_code == 409 and code(refused) == "NO_FIRST_REPLY"
    assert doctor_messages(api, doctor, "case") == []


def test_a_follow_up_reaches_the_patient_and_a_repeat_stores_once(api, patient, doctor):
    sent_case(api, patient)
    first_reply(api, doctor, "case")
    seen = api.get("/intakes/case/chat", headers=doctor).json()["lastId"]
    done = follow_up(api, doctor, "case", seen=seen)
    assert done.status_code == 200 and done.json()["state"] == "replied"
    assert len(doctor_messages(api, patient, "case")) == 2  # the patient reads both
    assert follow_up(api, doctor, "case", seen=seen).status_code == 200  # the same request again, as a retry sends it
    assert len(doctor_messages(api, patient, "case")) == 2
    actions = api.get("/intakes/case/audit", headers=doctor).json()["doctorActions"]
    assert [a["action"] for a in actions].count("followed_up_sent_case") == 1


def test_a_follow_up_is_refused_when_the_patient_wrote_since(api, patient, doctor):
    sent_case(api, patient)
    first_reply(api, doctor, "case")
    seen = api.get("/intakes/case/chat", headers=doctor).json()["lastId"]
    say(api, patient, "case", "one more question", to="doctor")
    refused = follow_up(api, doctor, "case", seen=seen)
    assert refused.status_code == 409 and code(refused) == "STALE_THREAD"
    assert len(doctor_messages(api, patient, "case")) == 1
    assert follow_up(api, doctor, "case").status_code == 200  # after reading it


def test_a_flagged_follow_up_is_never_delivered(api, patient, doctor):
    sent_case(api, patient)
    first_reply(api, doctor, "case")
    refused = follow_up(api, doctor, "case", text="Take 500 mg of ibuprofen twice a day.")
    assert refused.status_code == 422 and code(refused) == "REPLY_BLOCKED"
    assert len(doctor_messages(api, patient, "case")) == 1


def test_a_follow_up_after_a_danger_sign_is_refused_and_the_escalation_is_kept(api, patient, doctor):
    sent_case(api, patient)
    first_reply(api, doctor, "case")
    sync_all(api, patient, "case", danger_case("shoulder")["answers"], "shoulder")
    refused = follow_up(api, doctor, "case")
    assert refused.status_code == 409 and code(refused) == "CASE_ESCALATED"
    assert len(doctor_messages(api, patient, "case")) == 1
    assert api.get("/doctor/threads/case", headers=doctor).json()["thread"]["status"] == "escalated"
    assert api.get("/doctor/threads/case", headers=doctor).json()["messages"][-1]["text"] == referral_for("shoulder")


@pytest.mark.parametrize("body", [
    {}, {"replyText": "x"}, {"lastSeenMessageId": 0}, {"replyText": "", "lastSeenMessageId": 0},
    {"replyText": "x", "lastSeenMessageId": -1}, {"replyText": "x", "lastSeenMessageId": True},
    {"replyText": "x", "lastSeenMessageId": "0"}, {"replyText": "x", "lastSeenMessageId": 0, "extra": 1},
    {"replyText": "x" * 2001, "lastSeenMessageId": 0},
])
def test_a_malformed_follow_up_is_refused(api, patient, doctor, body):
    sent_case(api, patient)
    first_reply(api, doctor, "case")
    reply = api.post("/doctor/sent/case/followups", headers=doctor, json=body)
    assert reply.status_code == 422 and code(reply) == "FOLLOWUP_MALFORMED"


def test_only_a_doctor_follows_up_and_only_on_a_sent_case(api, patient, doctor):
    sent_case(api, patient)
    first_reply(api, doctor, "case")
    body = {"replyText": "x", "lastSeenMessageId": 0}
    assert api.post("/doctor/sent/case/followups", headers=patient, json=body).status_code == 403
    assert api.post("/doctor/sent/case/followups", json=body).status_code == 401
    sync_all(api, patient, "plain", safe_answers("shoulder"), "shoulder")
    assert code(api.post("/doctor/sent/plain/followups", headers=doctor, json=body)) == "CASE_NOT_SENT"
    assert api.post("/doctor/sent/nothing/followups", headers=doctor, json=body).status_code == 404


# ---------------------------------------------------------------- Taha's conditions (DEC-9): language, Emergency level, a missing intake, length


def red_flag_at(level):
    """A shoulder case whose gate result is RED_FLAG at this care level."""
    return next(c for c in cases("shoulder") if c["expectedOutput"]["verdict"] == "RED_FLAG"
                and c["expectedOutput"].get("level") == level
                and not any(r["ruleId"] == "INPUT_INVALID" for r in c["expectedOutput"]["firedRules"]))["answers"]


def raw_post(api, who, intake, **body):
    return api.post(f"/intakes/{intake}/chat", headers=who, json={"text": "for the doctor", **body})


def test_a_message_to_the_doctor_must_name_its_language(api, patient):
    sent_case(api, patient)
    refused = raw_post(api, patient, "case", to="doctor")
    assert refused.status_code == 422 and code(refused) == "MESSAGE_MALFORMED"
    assert patient_messages(api, patient, "case") == []


@pytest.mark.parametrize("lang", ["ur", "roman"])
def test_a_language_that_is_not_ready_is_refused_and_nothing_is_stored(api, patient, lang):
    assert phrase_detector.READY_LANGUAGES == frozenset({"en"})  # Urdu and Roman Urdu wait for a native review
    sent_case(api, patient)
    refused = raw_post(api, patient, "case", to="doctor", lang=lang)
    assert refused.status_code == 409 and code(refused) == "LANGUAGE_NOT_ENABLED"
    assert patient_messages(api, patient, "case") == []
    sync_all(api, patient, "red", danger_case("shoulder")["answers"], "shoulder")
    assert code(raw_post(api, patient, "red", to="doctor", lang=lang)) == "LANGUAGE_NOT_ENABLED"
    # Since #169 typed chat is limited to ready languages too (button answers are not); nothing is stored either way.
    before = patient_messages(api, patient, "red")
    ordinary = say(api, patient, "red", "ordinary chat in this language", lang=lang)
    assert ordinary.status_code == 409 and code(ordinary) == "LANGUAGE_NOT_ENABLED"
    assert patient_messages(api, patient, "red") == before


def test_a_language_becomes_available_when_it_is_made_ready(api, patient, monkeypatch):
    monkeypatch.setattr(phrase_detector, "READY_LANGUAGES", frozenset({"en", "ur"}))
    sent_case(api, patient)
    assert raw_post(api, patient, "case", to="doctor", lang="ur").status_code == 200


def test_a_retry_is_answered_even_if_the_language_was_switched_off_since(api, patient, monkeypatch):
    monkeypatch.setattr(phrase_detector, "READY_LANGUAGES", frozenset({"en", "ur"}))
    sent_case(api, patient)
    assert raw_post(api, patient, "case", to="doctor", lang="ur", clientMessageId="u-1").status_code == 200
    monkeypatch.setattr(phrase_detector, "READY_LANGUAGES", frozenset({"en"}))
    again = raw_post(api, patient, "case", to="doctor", lang="ur", clientMessageId="u-1")
    assert again.status_code == 200 and len(patient_messages(api, patient, "case")) == 1


def test_there_is_no_box_at_the_emergency_care_level(api, patient, doctor):
    sync_all(api, patient, "emergency", red_flag_at("EMERGENCY"), "shoulder")
    assert api.get("/doctor/threads/emergency", headers=doctor).json()["thread"]["escalation"]["level"] == "EMERGENCY"
    refused = raw_post(api, patient, "emergency", to="doctor", lang="en")
    assert refused.status_code == 409 and code(refused) == "EMERGENCY_CARE" and "1122" in refused.text
    assert patient_messages(api, patient, "emergency") == []
    state = api.get("/intakes/emergency/chat?include=messaging", headers=patient).json()["doctorMessaging"]
    assert state == {"canSend": False, "reason": "emergency_care"}
    # a message without `to` is the existing route: it is still stored and screened
    assert say(api, patient, "emergency", "I am waiting").status_code == 200


def test_below_the_emergency_level_the_box_is_allowed_inside_the_doctor_thread(api, patient, doctor):
    sync_all(api, patient, "urgent", red_flag_at("URGENT"), "shoulder")
    assert api.get("/doctor/threads/urgent", headers=doctor).json()["thread"]["escalation"]["level"] == "URGENT"
    assert raw_post(api, patient, "urgent", to="doctor", lang="en").status_code == 200
    state = api.get("/intakes/urgent/chat?include=messaging", headers=patient).json()["doctorMessaging"]
    assert state == {"canSend": True, "reason": None}


def test_a_message_to_a_missing_or_foreign_intake_gets_the_same_403_and_creates_nothing(api, patient):
    sent_case(api, patient)
    stranger = login(api, "patient-2", "patient")
    missing = raw_post(api, patient, "no-such-intake", to="doctor", lang="en")
    foreign = raw_post(api, stranger, "case", to="doctor", lang="en")
    assert (missing.status_code, foreign.status_code) == (403, 403)
    assert missing.json() == foreign.json() and code(missing) == "NOT_YOUR_INTAKE"
    assert api.get("/intakes", headers=patient).json()["total"] == 1  # only the sent case; nothing was created for the missing id
    assert raw_post(api, patient, "created-as-before", lang="en").status_code == 200  # without `to`, the existing behaviour


def test_the_length_cap_for_a_message_to_the_doctor(api, patient):
    sent_case(api, patient)
    assert say(api, patient, "case", "a" * chat.DOCTOR_MESSAGE_MAX, to="doctor").status_code == 200
    refused = say(api, patient, "case", "a" * (chat.DOCTOR_MESSAGE_MAX + 1), to="doctor")
    assert refused.status_code == 422 and code(refused) == "MESSAGE_MALFORMED"
    assert len(patient_messages(api, patient, "case")) == 1
    assert say(api, patient, "case", "a" * (chat.DOCTOR_MESSAGE_MAX + 1)).status_code == 200  # the AI chat keeps its own limit


def test_the_messaging_state_names_the_language(api, patient):
    sent_case(api, patient)
    def ask(query):
        return api.get(f"/intakes/case/chat?include=messaging{query}", headers=patient)

    assert ask("").json()["doctorMessaging"] == {"canSend": True, "reason": None}
    assert ask("&lang=en").json()["doctorMessaging"] == {"canSend": True, "reason": None}
    assert ask("&lang=ur").json()["doctorMessaging"] == {"canSend": False, "reason": "language_not_enabled"}
    assert ask("&lang=roman").json()["doctorMessaging"]["reason"] == "language_not_enabled"
    assert code(ask("&lang=fr")) == "LANG_UNKNOWN"


def test_every_message_to_the_doctor_runs_the_gate_and_leaves_an_audit_row(api, patient, doctor):
    sent_case(api, patient)
    before = len(api.get("/intakes/case/audit", headers=doctor).json()["gateRuns"])
    assert say(api, patient, "case", "a note for the doctor", to="doctor").status_code == 200
    rows = api.get("/intakes/case/audit", headers=doctor).json()["gateRuns"]
    assert len(rows) == before + 1 and rows[-1]["cause"] == "doctor_message"
