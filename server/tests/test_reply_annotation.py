# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""A doctor's 3D annotation on a reply to a sent case (Taha's decision, 2026-12-05).

The note is the reply text, so the reply filter still applies; the pinned structures are stored as `meta.annotation`.
The shape checks mirror isValidAnnotation in mobile/src/chat/annotation.ts."""

import pytest
from test_api import api, doctor, login, patient  # noqa: F401 - fixtures are used by name
from test_doctor_messages import code, doctor_messages, first_reply, sent_case

PINS = {"structureIds": ["Deltoid_L", "Supraspinatus (L)"], "layer": "muscle"}
NOTE = "These are the muscles we talked about."


def reply(api, doctor, intake, body):
    return api.post(f"/doctor/sent/{intake}/reply", headers=doctor, json=body)


def follow_up(api, doctor, intake, body, seen=None):
    seen = api.get(f"/intakes/{intake}/chat", headers=doctor).json()["lastId"] if seen is None else seen
    return api.post(f"/doctor/sent/{intake}/followups", headers=doctor, json={"lastSeenMessageId": seen, **body})


BAD = [
    None, [], "Deltoid_L", {}, {"structureIds": ["a"]}, {"layer": "muscle"},
    {"structureIds": ["a"], "layer": "skin"}, {"structureIds": [], "layer": "bone"},
    {"structureIds": [f"m{i}" for i in range(9)], "layer": "bone"}, {"structureIds": ["a", "a"], "layer": "bone"},
    {"structureIds": ["a/b"], "layer": "bone"}, {"structureIds": ["a\n"], "layer": "bone"}, {"structureIds": [""], "layer": "bone"},
    {"structureIds": ["a" * 81], "layer": "bone"}, {"structureIds": [3], "layer": "bone"}, {"structureIds": "a", "layer": "bone"},
    {"structureIds": ["a"], "layer": "bone", "extra": 1},
]


def test_an_annotated_first_reply_is_stored_and_the_patient_reads_it(api, patient, doctor):
    sent_case(api, patient)
    done = reply(api, doctor, "case", {"replyText": NOTE, "annotation": PINS})
    assert done.status_code == 200, done.text
    for who in (patient, doctor):
        [message] = doctor_messages(api, who, "case")
        assert message["text"] == NOTE and message["meta"]["annotation"] == PINS
        assert message["meta"]["sentCase"] is True
    detail = api.get("/doctor/threads/case", headers=doctor).json()["messages"]
    assert [m["meta"].get("annotation") for m in detail if m["role"] == "doctor"] == [PINS]
    actions = api.get("/intakes/case/audit", headers=doctor).json()["doctorActions"]
    assert [a["action"] for a in actions].count("replied_to_sent_case") == 1


def test_a_reply_without_annotation_stores_no_annotation(api, patient, doctor):
    sent_case(api, patient)
    first_reply(api, doctor, "case")
    [message] = doctor_messages(api, patient, "case")
    assert "annotation" not in message["meta"]


def test_an_annotated_follow_up_is_stored_once_and_another_annotation_is_a_new_message(api, patient, doctor):
    sent_case(api, patient)
    first_reply(api, doctor, "case")
    seen = api.get("/intakes/case/chat", headers=doctor).json()["lastId"]
    body = {"replyText": NOTE, "annotation": {"structureIds": ["Femur"], "layer": "bone"}}
    assert follow_up(api, doctor, "case", body, seen).status_code == 200
    assert follow_up(api, doctor, "case", body, seen).status_code == 200  # the same request again, as a retry sends it
    messages = doctor_messages(api, patient, "case")
    assert len(messages) == 2 and messages[-1]["meta"]["annotation"] == {"structureIds": ["Femur"], "layer": "bone"}
    assert messages[-1]["meta"]["followUp"] is True
    other = {"replyText": NOTE, "annotation": {"structureIds": ["Tibia"], "layer": "bone"}}
    assert follow_up(api, doctor, "case", other, seen).status_code == 200  # same words and lastSeen, other pins: new
    assert follow_up(api, doctor, "case", {"replyText": NOTE}, seen).status_code == 200  # no annotation: also new
    messages = doctor_messages(api, patient, "case")
    assert [m["meta"].get("annotation") for m in messages[1:]] == [
        {"structureIds": ["Femur"], "layer": "bone"}, {"structureIds": ["Tibia"], "layer": "bone"}, None]


@pytest.mark.parametrize("annotation", BAD)
def test_a_malformed_annotation_on_the_first_reply_is_refused(api, patient, doctor, annotation):
    sent_case(api, patient)
    refused = reply(api, doctor, "case", {"replyText": NOTE, "annotation": annotation})
    assert refused.status_code == 422 and code(refused) == "ANNOTATION_MALFORMED"
    assert doctor_messages(api, doctor, "case") == []
    assert reply(api, doctor, "case", {"replyText": NOTE, "annotation": PINS}).status_code == 200


@pytest.mark.parametrize("annotation", BAD)
def test_a_malformed_annotation_on_a_follow_up_is_refused(api, patient, doctor, annotation):
    sent_case(api, patient)
    first_reply(api, doctor, "case")
    refused = follow_up(api, doctor, "case", {"replyText": NOTE, "annotation": annotation})
    assert refused.status_code == 422 and code(refused) == "ANNOTATION_MALFORMED"
    assert len(doctor_messages(api, doctor, "case")) == 1


def test_an_annotated_note_is_at_most_280_characters(api, patient, doctor):
    sent_case(api, patient)
    refused = reply(api, doctor, "case", {"replyText": "a" * 281, "annotation": PINS})
    assert refused.status_code == 422 and code(refused) == "ANNOTATION_MALFORMED"
    assert reply(api, doctor, "case", {"replyText": "a" * 280, "annotation": PINS}).status_code == 200
    refused = follow_up(api, doctor, "case", {"replyText": "b" * 281, "annotation": PINS})
    assert refused.status_code == 422 and code(refused) == "ANNOTATION_MALFORMED"
    assert follow_up(api, doctor, "case", {"replyText": "b" * 281}).status_code == 200  # the plain limit is unchanged


def test_the_reply_filter_still_blocks_an_annotated_note(api, patient, doctor):
    sent_case(api, patient)
    bad = {"replyText": "Take ibuprofen 400 mg tonight.", "annotation": PINS}
    refused = reply(api, doctor, "case", bad)
    assert refused.status_code == 422 and code(refused) == "REPLY_BLOCKED"
    assert doctor_messages(api, doctor, "case") == []
    first_reply(api, doctor, "case")
    refused = follow_up(api, doctor, "case", bad)
    assert refused.status_code == 422 and code(refused) == "REPLY_BLOCKED"
    assert len(doctor_messages(api, doctor, "case")) == 1


@pytest.mark.parametrize("extra", [{"extra": 1}, {"annotations": PINS}])
def test_unknown_keys_on_a_follow_up_are_still_refused(api, patient, doctor, extra):
    sent_case(api, patient)
    first_reply(api, doctor, "case")
    refused = follow_up(api, doctor, "case", {"replyText": NOTE, "annotation": PINS, **extra})
    assert refused.status_code == 422 and code(refused) == "FOLLOWUP_MALFORMED"
    assert len(doctor_messages(api, doctor, "case")) == 1


def test_role_checks_come_before_the_annotation(api, patient, doctor):
    sent_case(api, patient)
    body = {"replyText": NOTE, "annotation": None}
    assert reply(api, patient, "case", body).status_code == 403
    assert api.post("/doctor/sent/case/reply", json=body).status_code == 401
    assert reply(api, doctor, "nothing", body).status_code == 404
