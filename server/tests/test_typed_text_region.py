# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""Chat and the write-in matcher must not make another region's assessment a shoulder one (docs/pending.md SA-6, first fix).

Draft, awaiting clinician review. They take an optional `region`; without it the old default (the shoulder) stays, so a phone that
does not send it yet behaves as before. Every region is on (T17); a test removes one from READY_REGIONS to prove the stored region
and content version follow the request and that an off region creates nothing.
"""

import json

import pytest
from sqlalchemy import text
from test_api import api, patient  # noqa: F401 - fixtures are used by name
from test_region_sync import safe_answers, sync_all

from app import phrase_detector, report
from app.gate import BANKS, SHARED_DIR


def intake_row(api, intake):
    with api.app.state.engine.connect() as c:
        row = c.execute(text("SELECT region, content_version FROM intakes WHERE id = :i"), {"i": intake}).first()
    return None if row is None else tuple(row)


@pytest.fixture
def knee_on(monkeypatch):
    """The knee switched on for one test with one made-up phrase (the real lists for other regions are not loaded)."""
    entry = {"id": "test_knee", "region": "knee", "questionId": "weight_bearing", "value": True, "lang": "en", "phrases": ["zzz cannot walk"]}
    live = json.loads((SHARED_DIR / "red_flag_phrases.json").read_text(encoding="utf-8"))["entries"]
    monkeypatch.setattr(phrase_detector, "_PATTERNS", phrase_detector._compile([*live, entry]))
    monkeypatch.setattr(phrase_detector, "READY_REGIONS", frozenset({"shoulder", "knee"}))
    phrase_detector._patterns_for.cache_clear()
    yield
    phrase_detector._patterns_for.cache_clear()


def chat(api, who, intake, **extra):
    return api.post(f"/intakes/{intake}/chat", json={"text": "hello", **extra}, headers=who)


def match(api, who, intake, question="unable", words="yes", **extra):
    return api.post("/answers/match", json={"intake_id": intake, "question_id": question, "text": words, **extra}, headers=who)


@pytest.mark.parametrize("send", [chat, match])
def test_without_a_region_a_new_intake_is_a_shoulder_one_as_before(api, patient, send):
    assert send(api, patient, "old").status_code == 200
    assert intake_row(api, "old") == ("shoulder", BANKS["shoulder"].content_version)


@pytest.mark.parametrize("send", [chat, match])
@pytest.mark.parametrize("region", sorted(set(BANKS) - {"shoulder"}))
def test_a_named_region_that_is_off_is_refused_and_creates_nothing(api, patient, send, region, monkeypatch):
    monkeypatch.setattr(phrase_detector, "READY_REGIONS", frozenset(BANKS) - {region})
    reply = send(api, patient, f"off-{region}", region=region)
    assert reply.status_code == 409 and reply.json()["detail"]["code"] == "REGION_NOT_ENABLED"
    assert intake_row(api, f"off-{region}") is None
    # so the region's own assessment can still be uploaded: nothing took the id as a shoulder one
    assert sync_all(api, patient, f"off-{region}", safe_answers(region), region)["gate"]["verdict"] == "SAFE"


@pytest.mark.parametrize("send", [chat, match])
@pytest.mark.parametrize("region", ["nose", "", 7, ["knee"]])
def test_a_region_that_does_not_exist_is_refused_and_creates_nothing(api, patient, send, region):
    reply = send(api, patient, "bad", region=region)
    assert reply.status_code == 422 and reply.json()["detail"]["code"] == "REGION_UNSUPPORTED"
    assert intake_row(api, "bad") is None


@pytest.mark.parametrize("send", [chat, match])
def test_a_region_that_is_not_the_intakes_own_is_refused(api, patient, send, knee_on):
    sync_all(api, patient, "sh", safe_answers("shoulder"), "shoulder")
    reply = send(api, patient, "sh", region="knee")
    assert reply.status_code == 409 and reply.json()["detail"]["code"] == "REGION_MISMATCH"


def test_chat_creates_the_intake_for_the_named_region(api, patient, knee_on):
    assert chat(api, patient, "kc", region="knee").status_code == 200
    assert intake_row(api, "kc") == ("knee", BANKS["knee"].content_version)
    assert sync_all(api, patient, "kc", safe_answers("knee"), "knee")["gate"]["verdict"] == "SAFE"


def test_a_confirmed_match_uses_the_intakes_own_content_version(api, patient, knee_on):
    reply = match(api, patient, "km", question="weight_bearing", words="zzz cannot walk", region="knee")
    assert reply.status_code == 200, reply.text
    assert intake_row(api, "km") == ("knee", BANKS["knee"].content_version)
    done = api.post(f"/answers/match/{reply.json()['match_id']}/confirm", json={"confirmed": True, "final_option_id": "yes"},
                    headers=patient)
    assert done.status_code == 200, done.text
    with api.app.state.engine.connect() as c:
        versions = c.execute(text("SELECT content_version FROM answer_events WHERE intake_id = 'km'")).scalars().all()
    assert versions == [BANKS["knee"].content_version]


def test_a_matcher_escalation_message_names_no_other_body_part(api, patient, knee_on):
    from test_region_sync import danger_case
    sync_all(api, patient, "kr", danger_case("knee")["answers"], "knee")  # already stopped, so the thread is escalated
    reply = match(api, patient, "kr", question="weight_bearing", words="zzz cannot walk")
    assert reply.status_code == 200, reply.text
    assert reply.json()["escalated"] is True and reply.json()["red_flag_hit"] is True
    assert reply.json()["message"] == report.referral_for("knee")
    thread = api.get("/intakes/kr/chat", headers=patient).json()
    assert all("shoulder" not in m["text"] for m in thread["messages"])
