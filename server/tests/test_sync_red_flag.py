# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""A red flag in an uploaded assessment reaches the doctor's messages, in every region (docs/pending.md SA-3).

Draft, awaiting clinician review. The thread is raised by the sync routes from the server's own gate. No typed words and no AI text
reach the patient: the patient message is the fixed referral sentence. How an UNFINISHED record is treated waits for D11: the server
has no "finished" state today, so any uploaded red flag is raised.
"""

import pytest
from sqlalchemy import text
from test_api import api, doctor, patient  # noqa: F401 - fixtures are used by name
from test_region_sync import danger_case, event, post, safe_answers, sync_all

from app import report, threads
from app.gate import BANKS


def listed(api, doctor):
    return api.get("/doctor/threads", headers=doctor).json()


def thread_of(api, doctor, intake):
    reply = api.get(f"/doctor/threads/{intake}", headers=doctor)
    assert reply.status_code == 200, reply.text
    return reply.json()


def counts(api, intake):
    with api.app.state.engine.connect() as c:
        return tuple(c.execute(text(f"SELECT COUNT(*) FROM {table} WHERE intake_id = :i"), {"i": intake}).scalar()
                     for table in ("threads", "chat_messages", "reply_drafts"))


@pytest.mark.parametrize("region", sorted(BANKS))
def test_an_uploaded_red_flag_raises_one_escalated_thread_with_the_regions_own_wording(api, patient, doctor, region):
    intake = f"red-{region}"
    ack = sync_all(api, patient, intake, danger_case(region)["answers"], region)
    assert ack["gate"]["verdict"] == "RED_FLAG"
    assert [t["intakeId"] for t in listed(api, doctor)["threads"]] == [intake]
    detail = thread_of(api, doctor, intake)
    assert detail["thread"]["status"] == threads.ESCALATED
    escalation = detail["thread"]["escalation"]
    assert escalation["verdict"] == "RED_FLAG" and isinstance(escalation["level"], str) and escalation["firedRules"]
    assert escalation["trigger"] == {"source": "sync", "detected": []}
    # the patient sees one fixed referral sentence for THIS region, and nothing else
    assert [(m["role"], m["kind"], m["text"]) for m in detail["messages"]] == [("assistant", "escalation", report.referral_for(region))]
    assert ("shoulder" in detail["messages"][0]["text"]) == (region == "shoulder")
    assert counts(api, intake) == (1, 1, 1)
    # the doctor's draft names this region's own questions, never another bank's
    wordings = [q["wording"] for q in BANKS[region].questions]
    asked = [line for line in detail["latestDraft"]["soap"]["objective"] if line.split(": ", 1)[0].endswith("?")]
    assert asked and all(any(line.startswith(f"{w}: ") for w in wordings) for line in asked), asked
    assert not any(line.startswith("App answer ") for line in detail["latestDraft"]["soap"]["objective"])
    assert detail["latestDraft"]["soap"]["subjective"]["patientWords"] == []


@pytest.mark.parametrize("region", sorted(BANKS))
def test_a_safe_upload_raises_no_thread(api, patient, doctor, region):
    # earlier events of the same upload are CLARIFY (required answers still missing): that raises nothing either
    assert sync_all(api, patient, f"safe-{region}", safe_answers(region), region)["gate"]["verdict"] == "SAFE"
    assert listed(api, doctor)["total"] == 0 and counts(api, f"safe-{region}") == (0, 0, 0)


@pytest.mark.parametrize("region", ["shoulder", "knee", "chest"])
def test_retries_and_later_events_never_add_a_second_thread_message_or_draft(api, patient, doctor, region):
    intake, answers = f"again-{region}", danger_case(region)["answers"]
    bodies = [event(intake, a, region) for a in answers]
    for body in bodies:
        assert post(api, patient, body).status_code == 200
    before = counts(api, intake)
    for body in bodies:  # the phone retries its whole queue
        assert post(api, patient, body).json()["status"] == "duplicate"
    for body in [event(intake, a, region) for a in answers]:  # and sends the same answers again as new events
        assert post(api, patient, body).status_code == 200
    assert before == (1, 1, 1) and counts(api, intake) == before and listed(api, doctor)["total"] == 1


def test_a_retry_raises_the_thread_if_the_first_upload_did_not(api, patient, doctor, monkeypatch):
    """An event stored before this change (no thread) gets its thread when the phone sends it again."""
    real = threads.escalate_open_thread
    monkeypatch.setattr(threads, "escalate_open_thread", lambda *a, **k: threads.OPEN)
    bodies = [event("old", a, "knee") for a in danger_case("knee")["answers"]]
    for body in bodies:
        assert post(api, patient, body).status_code == 200
    assert listed(api, doctor)["total"] == 0
    monkeypatch.setattr(threads, "escalate_open_thread", real)
    assert post(api, patient, bodies[-1]).json()["status"] == "duplicate"
    assert thread_of(api, doctor, "old")["thread"]["status"] == threads.ESCALATED


def test_a_later_safe_answer_never_closes_the_thread(api, patient, doctor):
    sync_all(api, patient, "back", danger_case("knee")["answers"], "knee")
    sync_all(api, patient, "back", safe_answers("knee"), "knee")
    assert thread_of(api, doctor, "back")["thread"]["status"] == threads.ESCALATED


def test_a_context_upload_that_ends_in_a_red_flag_raises_the_thread_too(api, patient, doctor, monkeypatch):
    sync_all(api, patient, "ctx", safe_answers("shoulder"), "shoulder")
    from app import store
    red = {"verdict": "RED_FLAG", "level": "URGENT", "score": 0, "firedRules": []}
    monkeypatch.setattr(store, "run_gate", lambda *a, **k: red)
    body = event("ctx", {}, "shoulder")
    body = {**{k: v for k, v in body.items() if k != "answer"}, "context": {"regionId": None, "appAnswers": [], "movements": []}}
    assert post(api, patient, body, "/sync/context").status_code == 200
    monkeypatch.undo()
    assert counts(api, "ctx")[0] == 1


def test_the_doctor_can_reply_and_a_patient_of_another_region_reads_it(api, patient, doctor):
    sync_all(api, patient, "reply", danger_case("neck")["answers"], "neck")
    version = thread_of(api, doctor, "reply")["latestDraft"]["version"]
    assert api.post("/doctor/threads/reply/approve", json={"version": version}, headers=doctor).status_code == 200
    page = api.get("/intakes/reply/chat", headers=patient).json()
    assert page["doctorReplied"] is True and [m["role"] for m in page["messages"]] == ["assistant", "doctor"]


def test_the_first_chat_message_after_an_upload_escalation_gets_the_referral_then_the_notice(api, patient):
    """The phone's "Send my answers to the doctor" sends one chat message after the upload: it needs `next` and `escalated`."""
    from app import chat
    sync_all(api, patient, "send", danger_case("shoulder")["answers"], "shoulder")
    first = api.post("/intakes/send/chat", json={"text": "please look"}, headers=patient).json()
    assert first["escalated"] is True and first["reply"] == {"text": report.referral_for("shoulder"), "kind": "escalation"}
    assert first["next"] == {"action": "escalate", "message": report.referral_for("shoulder")}
    second = api.post("/intakes/send/chat", json={"text": "hello again"}, headers=patient).json()
    assert second["reply"] == {"text": chat.NOTICE, "kind": "notice"} and second["next"] is None
