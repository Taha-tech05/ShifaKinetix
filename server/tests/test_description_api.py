# ruff: noqa: F811
"""Typed descriptions are consented, separately erasable data, visible only to their patient and authorized doctors."""

import pytest
from test_api import api, doctor, login, patient  # noqa: F401 - shared fixtures
from test_early_upload import finalize, start
from test_region_sync import safe_answers, sync_all

from app import db
from app.phrase_detector import ENTRIES

CONSENT = "description-server-1"


def completed_safe(api, who, intake="typed-desc"):
    answers = safe_answers("shoulder")
    assert start(api, who, intake).status_code == 200
    sync_all(api, who, intake, answers, "shoulder")
    result = finalize(api, who, intake, answers)
    assert result.status_code == 200 and result.json()["gate"]["verdict"] == "SAFE", result.text


def payload(text="my shoulder feels sore"):
    return {"text": text, "language": "en", "consentVersion": CONSENT,
            "agreedAt": "2026-12-03T12:00:00+00:00"}


def test_patient_can_upload_retrieve_delete_and_replace_description(api, patient, doctor):
    completed_safe(api, patient)
    route = "/intakes/typed-desc/description"
    first = payload()
    assert api.post(route, json=first, headers=patient).json() == {"status": "stored", "intakeId": "typed-desc"}
    assert api.get(route, headers=patient).json() == {"stored": True, "text": first["text"], "language": "en",
                                                    "consentVersion": CONSENT, "agreedAt": first["agreedAt"]}
    report = api.get("/intakes/typed-desc/doctor-report", headers=doctor).json()
    assert report["description"]["rawText"] == first["text"]
    assert report["description"]["consent"]["version"] == CONSENT
    assert report["description"]["serverOriginalCheck"] == {
        "status": "run", "hitQuestionIds": [], "unmappedTopicIds": []}
    assert api.post(route, json=payload("it aches after lifting"), headers=patient).status_code == 200
    assert api.get(route, headers=patient).json()["text"] == "it aches after lifting"
    assert api.delete(route, headers=patient).json() == {"status": "deleted", "intakeId": "typed-desc"}
    assert api.get(route, headers=patient).json() == {"stored": False}
    assert api.get("/intakes/typed-desc/doctor-report", headers=doctor).json()["description"] is None
    with api.app.state.engine.connect() as c:
        assert c.execute(db.typed_descriptions.select()).first() is None


def test_only_the_owner_can_upload_read_or_delete_and_only_doctors_get_report_text(api, patient, doctor):
    completed_safe(api, patient)
    route = "/intakes/typed-desc/description"
    assert api.post(route, json=payload(), headers=doctor).status_code == 403
    assert api.get(route, headers=doctor).status_code == 403
    assert api.delete(route, headers=doctor).status_code == 403
    outsider = login(api, "other-patient", "patient")
    assert api.post(route, json=payload(), headers=outsider).status_code == 403
    assert api.get(route, headers=outsider).status_code == 403
    assert api.delete(route, headers=outsider).status_code == 403
    assert api.get("/intakes/typed-desc/doctor-report", headers=patient).status_code == 403


@pytest.mark.parametrize("change", [
    {"language": "ur"}, {"consentVersion": "old"}, {"agreedAt": "not-a-date"},
    {"text": "   "}, {"extra": True},
])
def test_malformed_description_is_rejected_without_storage(api, patient, change):
    completed_safe(api, patient)
    body = payload()
    body.update(change)
    reply = api.post("/intakes/typed-desc/description", json=body, headers=patient)
    assert reply.status_code == 422
    assert api.get("/intakes/typed-desc/description", headers=patient).json() == {"stored": False}


def test_description_requires_complete_safe_assessment(api, patient):
    incomplete = api.post("/intakes/new/description", json=payload(), headers=patient)
    assert incomplete.status_code == 403  # no intake to attach it to
    answers = safe_answers("shoulder")
    assert start(api, patient, "unfinished").status_code == 200
    sync_all(api, patient, "unfinished", answers, "shoulder")
    reply = api.post("/intakes/unfinished/description", json=payload(), headers=patient)
    assert reply.status_code == 409 and reply.json()["detail"]["code"] == "DESCRIPTION_INCOMPLETE"


def test_server_detected_danger_is_not_stored_or_returned_in_error(api, patient, doctor):
    completed_safe(api, patient)
    entry = next(e for e in ENTRIES if e.get("region", "shoulder") == "shoulder" and e["lang"] == "en")
    danger_text = entry["phrases"][0]
    reply = api.post("/intakes/typed-desc/description", json=payload(danger_text), headers=patient)
    assert reply.status_code == 409 and reply.json()["detail"]["code"] == "DESCRIPTION_SAFETY_HOLD"
    assert danger_text not in reply.text
    assert api.get("/intakes/typed-desc/description", headers=patient).json() == {"stored": False}
    assert api.get("/intakes/typed-desc/doctor-report", headers=doctor).json()["description"] is None
