# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""Chat polling and the doctor thread list: a `since` cursor, paging, a doctor-replied signal and the patient name. Draft, awaiting clinician review.

The three extras of task S3. None of them changes what a message says or who may read it: they change how much comes back and
add small fields. The patient never receives a draft or a working note; the doctor-replied signal is built only from approved
doctor messages.
"""

import pytest
from sqlalchemy import text as sql
from test_api import answer, api, complete_screen, doctor, login, patient, send  # noqa: F401

INTAKE = "page-1"


def say(api, who, text, intake=INTAKE):
    reply = api.post(f"/intakes/{intake}/chat", json={"text": text}, headers=who)
    assert reply.status_code == 200, reply.text
    return reply.json()


def chat(api, who, intake=INTAKE, **query):
    return api.get(f"/intakes/{intake}/chat", params=query, headers=who)


def named_patient(api, email="ana@example.org", name="Ana"):
    """A patient made through the real sign-up, so the account has a display name."""
    reply = api.post("/auth/register", json={"email": email, "password": "correct horse 42", "displayName": name})
    assert reply.status_code == 200, reply.text
    return {"Authorization": f"Bearer {reply.json()['token']}"}


@pytest.fixture
def talked(api, patient):
    """A patient who sent four messages, so the thread holds eight (each message and its reply)."""
    complete_screen(api, patient, INTAKE)
    for text in ("it hurts at night", "it is worse on the left", "it started a week ago", "it hurts when I lift"):
        say(api, patient, text)
    return patient


@pytest.fixture
def replied(api, patient, doctor):
    """An escalated thread whose doctor reply was approved."""
    complete_screen(api, patient, INTAKE)
    say(api, patient, "my shoulder hurts")
    send(api, patient, INTAKE, answer("chest", True))
    say(api, patient, "it is getting worse")  # escalates
    draft = api.get(f"/doctor/threads/{INTAKE}", headers=doctor).json()["latestDraft"]
    api.put(f"/doctor/threads/{INTAKE}/draft", headers=doctor,
            json={"baseVersion": draft["version"], "replyText": "Please come to the clinic today. If you feel worse, call 1122 now."})
    latest = api.get(f"/doctor/threads/{INTAKE}", headers=doctor).json()["latestDraft"]["version"]
    assert api.post(f"/doctor/threads/{INTAKE}/approve", json={"version": latest}, headers=doctor).status_code == 200
    return patient


# ---------------------------------------------------------------- the since cursor

def test_without_a_cursor_the_whole_conversation_comes_back_as_before(api, talked):
    body = chat(api, talked).json()
    assert len(body["messages"]) == 8 and body["lastId"] == body["messages"][-1]["id"] and body["moreAvailable"] is False


def test_since_returns_only_newer_messages(api, talked):
    everything = chat(api, talked).json()["messages"]
    cursor = everything[3]["id"]
    body = chat(api, talked, since=cursor).json()
    assert [m["id"] for m in body["messages"]] == [m["id"] for m in everything[4:]]
    assert chat(api, talked, since=body["lastId"]).json()["messages"] == []  # nothing new: an empty page, not an error


def test_polling_picks_up_exactly_the_new_messages(api, talked):
    cursor = chat(api, talked).json()["lastId"]
    say(api, talked, "it also aches in the morning")
    news = chat(api, talked, since=cursor).json()
    assert [m["role"] for m in news["messages"]] == ["patient", "assistant"]
    assert news["messages"][0]["text"] == "it also aches in the morning"
    assert news["lastId"] == news["messages"][-1]["id"] > cursor


def test_limit_pages_through_the_thread_with_no_gaps_and_no_repeats(api, talked):
    seen, cursor = [], 0
    for _ in range(10):
        page = chat(api, talked, since=cursor, limit=3).json()
        seen += [m["id"] for m in page["messages"]]
        if not page["moreAvailable"]:
            break
        cursor = page["messages"][-1]["id"]
    assert seen == [m["id"] for m in chat(api, talked).json()["messages"]]


def test_more_available_is_false_exactly_when_the_page_ends_the_thread(api, talked):
    assert chat(api, talked, limit=3).json()["moreAvailable"] is True
    assert chat(api, talked, limit=8).json()["moreAvailable"] is False
    assert chat(api, talked, limit=500).json()["moreAvailable"] is False


@pytest.mark.parametrize("query", [{"since": "abc"}, {"since": "-1"}, {"since": "1.5"}, {"since": " 2x"}, {"limit": "0"},
                                   {"limit": "501"}, {"limit": "ten"}, {"since": ""}, {"limit": "-3"}])
def test_a_bad_cursor_or_limit_is_a_422_not_a_guess(api, talked, query):
    reply = chat(api, talked, **query)
    assert reply.status_code == 422 and reply.json()["detail"]["code"] == "PAGING_MALFORMED", query


def test_the_cursor_does_not_cross_intakes_or_accounts(api, talked, patient):
    say(api, patient, "another intake", intake="page-2")
    assert all(m["text"] != "another intake" for m in chat(api, patient, since=0).json()["messages"])
    stranger = login(api, "patient-2", "patient")
    assert chat(api, stranger, since=0).status_code == 403  # a cursor is not a way into someone else's thread


def test_an_unknown_thread_is_empty_with_cursor_zero(api, patient):
    complete_screen(api, patient, "silent")
    body = api.get("/intakes/silent/chat", params={"since": 0}, headers=patient).json()
    assert body["messages"] == [] and body["lastId"] == 0 and body["moreAvailable"] is False and body["doctorReplied"] is False


def test_a_doctor_reading_with_a_cursor_is_still_recorded(api, talked, doctor):
    chat(api, doctor, since=0)
    with api.app.state.engine.connect() as c:
        actions = c.execute(sql("SELECT action FROM doctor_actions")).scalars().all()
    assert "viewed_thread" in actions


# ---------------------------------------------------------------- the doctor-replied signal

def test_before_any_doctor_reply_the_patient_sees_none(api, talked):
    body = chat(api, talked).json()
    assert (body["doctorReplied"], body["lastDoctorMessageId"], body["lastDoctorMessageAt"]) == (False, None, None)


def test_after_the_doctor_approves_the_patient_can_tell(api, replied):
    body = chat(api, replied).json()
    doctor_messages = [m for m in body["messages"] if m["role"] == "doctor"]
    assert len(doctor_messages) == 1 and body["status"] == "doctor_replied"
    assert body["doctorReplied"] is True and body["lastDoctorMessageId"] == doctor_messages[0]["id"] and body["lastDoctorMessageAt"]


def test_the_signal_works_with_the_cursor_so_the_phone_can_poll_for_it(api, patient, doctor):
    complete_screen(api, patient, INTAKE)
    say(api, patient, "my shoulder hurts")
    cursor = chat(api, patient).json()["lastId"]
    assert chat(api, patient, since=cursor).json()["doctorReplied"] is False
    send(api, patient, INTAKE, answer("chest", True))
    say(api, patient, "worse now")
    draft = api.get(f"/doctor/threads/{INTAKE}", headers=doctor).json()["latestDraft"]
    api.post(f"/doctor/threads/{INTAKE}/approve", json={"version": draft["version"]}, headers=doctor)
    news = chat(api, patient, since=cursor).json()
    assert news["doctorReplied"] is True and any(m["role"] == "doctor" for m in news["messages"])


def test_the_signal_never_shows_a_draft_or_a_working_note(api, patient, doctor):
    complete_screen(api, patient, INTAKE)
    say(api, patient, "my shoulder hurts")
    send(api, patient, INTAKE, answer("chest", True))
    say(api, patient, "worse now")  # escalated: an AI draft exists, but nobody approved it
    body = chat(api, patient).json()
    assert body["doctorReplied"] is False  # an unapproved draft is not a reply
    assert "draft" not in str(body).lower().replace("awaiting", "") and "soap" not in str(body).lower()


# ---------------------------------------------------------------- the doctor thread list

@pytest.fixture
def many(api):
    who = named_patient(api)
    for number in range(5):
        complete_screen(api, who, f"many-{number}")
        say(api, who, "my shoulder hurts", intake=f"many-{number}")
    return who


def test_the_list_shows_the_patient_display_name_and_never_the_email(api, many, doctor):
    listed = api.get("/doctor/threads", headers=doctor).json()
    assert listed["total"] == 5 and {t["patientName"] for t in listed["threads"]} == {"Ana"}
    assert "@" not in str(listed) and "example.org" not in str(listed)  # no email anywhere in the list


def test_a_patient_with_no_display_name_has_none(api, patient, doctor):
    complete_screen(api, patient, "nameless-1")
    say(api, patient, "my shoulder hurts", intake="nameless-1")  # the development sign-in has no display name
    names = {t["intakeId"]: t["patientName"] for t in api.get("/doctor/threads", headers=doctor).json()["threads"]}
    assert names["nameless-1"] is None


def test_the_thread_detail_has_the_name_too(api, many, doctor):
    assert api.get("/doctor/threads/many-0", headers=doctor).json()["thread"]["patientName"] == "Ana"


def test_paging_the_list_has_no_gaps_and_no_repeats(api, many, doctor):
    everything = [t["intakeId"] for t in api.get("/doctor/threads", headers=doctor).json()["threads"]]
    paged = []
    for offset in (0, 2, 4):
        page = api.get("/doctor/threads", params={"limit": 2, "offset": offset}, headers=doctor).json()
        assert page["total"] == 5 and len(page["threads"]) <= 2
        paged += [t["intakeId"] for t in page["threads"]]
    assert paged == everything and len(set(paged)) == 5


def test_threads_created_at_the_same_moment_page_in_a_fixed_order(api, patient, doctor):
    """Equal timestamps must not shuffle between pages: ties break on the intake id."""
    for name in ("tie-c", "tie-a", "tie-b"):
        complete_screen(api, patient, name)
        say(api, patient, "my shoulder hurts", intake=name)
    with api.app.state.engine.begin() as c:
        c.execute(sql("UPDATE threads SET created_at = '2026-01-01 00:00:00'"))
    order = []
    for offset in range(3):
        page = api.get("/doctor/threads", params={"limit": 1, "offset": offset}, headers=doctor).json()
        order += [t["intakeId"] for t in page["threads"]]
    assert order == ["tie-a", "tie-b", "tie-c"]


def test_paging_past_the_end_is_an_empty_page_and_the_status_filter_still_counts(api, many, doctor):
    page = api.get("/doctor/threads", params={"limit": 2, "offset": 50}, headers=doctor).json()
    assert page["threads"] == [] and page["total"] == 5
    escalated = api.get("/doctor/threads", params={"status": "escalated", "limit": 2}, headers=doctor).json()
    assert escalated["threads"] == [] and escalated["total"] == 0


@pytest.mark.parametrize("query", [{"limit": "0"}, {"limit": "201"}, {"limit": "x"}, {"offset": "-1"}, {"offset": "1.2"}])
def test_a_bad_page_is_a_422(api, many, doctor, query):
    reply = api.get("/doctor/threads", params=query, headers=doctor)
    assert reply.status_code == 422 and reply.json()["detail"]["code"] == "PAGING_MALFORMED", query


def test_a_patient_still_cannot_list_threads(api, many, patient):
    assert api.get("/doctor/threads", params={"limit": 1}, headers=patient).status_code == 403
