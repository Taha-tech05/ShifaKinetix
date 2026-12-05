# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""GET /intakes: all assessments for a doctor, only their own for a patient, nobody else (docs/pending.md SA-9). Draft."""

import pytest
from sqlalchemy import text
from test_api import api, doctor, login, patient  # noqa: F401 - fixtures are used by name
from test_region_sync import danger_case, safe_answers, sync_all

# careStatus: the My Care card status, patient list only (Taha, 2026-12-05)
PATIENT_KEYS = {"intakeId", "region", "createdAt", "lastGateVerdict", "threadStatus", "careStatus"}


def listing(api, who, query=""):
    reply = api.get(f"/intakes{query}", headers=who)
    assert reply.status_code == 200, reply.text
    return reply.json()


def audit_rows(api):
    with api.app.state.engine.connect() as c:
        return c.execute(text("SELECT COUNT(*) FROM audit_log")).scalar()


@pytest.fixture
def two_patients(api, patient):
    other = login(api, "patient-2", "patient")
    sync_all(api, patient, "mine-safe", safe_answers("knee"), "knee")
    sync_all(api, patient, "mine-red", danger_case("neck")["answers"], "neck")
    sync_all(api, other, "theirs", safe_answers("shoulder"), "shoulder")
    return patient, other


def test_a_patient_sees_only_their_own_with_no_other_patients_details(api, two_patients):
    mine, other = two_patients
    out = listing(api, mine)
    assert out["total"] == 2 and {i["intakeId"] for i in out["intakes"]} == {"mine-safe", "mine-red"}
    assert all(set(i) == PATIENT_KEYS for i in out["intakes"])
    assert [i["intakeId"] for i in listing(api, other)["intakes"]] == ["theirs"]


def test_a_doctor_sees_all_with_the_patient_and_never_an_email(api, two_patients, doctor):
    out = listing(api, doctor)
    assert out["total"] == 3
    assert all(set(i) == (PATIENT_KEYS - {"careStatus"}) | {"patientId", "patientName"} for i in out["intakes"])
    by_id = {i["intakeId"]: i for i in out["intakes"]}
    assert by_id["mine-red"] | {"createdAt": None, "patientName": None} == {
        "intakeId": "mine-red", "region": "neck", "createdAt": None, "lastGateVerdict": "RED_FLAG", "threadStatus": "escalated",
        "patientId": "patient-1", "patientName": None}
    assert by_id["mine-safe"]["lastGateVerdict"] == "SAFE" and by_id["mine-safe"]["threadStatus"] is None
    assert "@" not in str(out)


@pytest.mark.parametrize("role", ["physiotherapist"])
def test_every_other_role_is_refused(api, two_patients, role):
    reply = api.get("/intakes", headers=login(api, "physio-1", role))
    assert reply.status_code == 403 and reply.json()["detail"]["code"] == "ROLE_NOT_ALLOWED"


def test_no_token_is_refused(api):
    assert api.get("/intakes").status_code == 401


def test_listing_runs_no_gate_and_writes_nothing(api, two_patients, doctor):
    before = audit_rows(api)
    listing(api, doctor)
    listing(api, two_patients[0])
    assert audit_rows(api) == before


def test_an_intake_with_no_gate_run_has_no_verdict_and_is_never_shown_as_safe(api, patient):
    with api.app.state.engine.begin() as c:
        c.execute(text("INSERT INTO intakes (id, patient_id, content_version, region) VALUES ('bare', 'patient-1', 'v', 'knee')"))
    assert listing(api, patient)["intakes"][0]["lastGateVerdict"] is None


def test_the_latest_verdict_is_shown(api, patient):
    sync_all(api, patient, "changes", safe_answers("knee"), "knee")
    sync_all(api, patient, "changes", danger_case("knee")["answers"], "knee")
    assert listing(api, patient)["intakes"][0]["lastGateVerdict"] == "RED_FLAG"


def test_pages_cover_every_intake_once_and_total_counts_them_all(api, two_patients, doctor):
    pages = [listing(api, doctor, f"?limit=1&offset={n}") for n in range(3)]
    assert [p["total"] for p in pages] == [3, 3, 3]
    assert sorted(p["intakes"][0]["intakeId"] for p in pages) == ["mine-red", "mine-safe", "theirs"]
    assert listing(api, doctor, "?offset=3")["intakes"] == []
    assert [i["intakeId"] for i in listing(api, doctor, "?limit=200")["intakes"]] == [p["intakes"][0]["intakeId"] for p in pages]


def test_without_a_limit_a_page_holds_at_most_50(api, patient, doctor):
    with api.app.state.engine.begin() as c:
        for n in range(55):
            c.execute(text("INSERT INTO intakes (id, patient_id, content_version, region) VALUES (:i, 'patient-1', 'v', 'knee')"),
                      {"i": f"n{n:02d}"})
    out = listing(api, doctor)
    assert len(out["intakes"]) == 50 and out["total"] == 55


@pytest.mark.parametrize("query", ["?limit=0", "?limit=201", "?limit=x", "?offset=-1", "?limit=1.5"])
def test_bad_paging_is_refused(api, doctor, query):
    reply = api.get(f"/intakes{query}", headers=doctor)
    assert reply.status_code == 422 and reply.json()["detail"]["code"] == "PAGING_MALFORMED"
