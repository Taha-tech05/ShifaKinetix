"""The doctor report carries the patient's saved body selection (read-only). The patient's own report carries none of it."""
# Ruff sees the explicitly imported pytest fixtures as redefinitions of test parameters.
# They are intentionally imported so this module can use test_api's fixtures.
# ruff: noqa: F811
from test_api import api, complete_screen, doctor, patient, send_context  # noqa: F401 - fixtures are used by name

SELECTION = {"regionId": "shoulder_right", "subRegionId": "back", "point": {"x": 0.1, "y": 1.4, "z": -0.05},
             "hitStructure": {"meshName": "Supraspinatus_muscler_Mesh", "name": "Supraspinatus Muscle", "kind": "muscle"},
             "layer": "muscle", "extra": "dropped"}


def test_doctor_report_has_the_saved_selection_and_only_its_known_fields(api, patient, doctor):
    complete_screen(api, patient, "intake-1")
    send_context(api, patient, "intake-1", regionId="shoulder_back", selection=SELECTION, appAnswers=[], movements=[])
    report = api.get("/intakes/intake-1/doctor-report", headers=doctor).json()
    assert report["selection"]["regionId"] == "shoulder_right" and report["selection"]["subRegionId"] == "back"
    assert report["selection"]["point"] == {"x": 0.1, "y": 1.4, "z": -0.05}
    assert report["selection"]["hitStructure"]["name"] == "Supraspinatus Muscle"
    assert "extra" not in report["selection"]
    assert report["gate"]["level"] is not None, "the care level is the gate's own, not a second mapping"


def test_missing_or_malformed_selection_is_null_never_guessed(api, patient, doctor):
    complete_screen(api, patient, "intake-1")
    assert api.get("/intakes/intake-1/doctor-report", headers=doctor).json()["selection"] is None
    send_context(api, patient, "intake-1", regionId="shoulder_back", selection={"regionId": 5}, appAnswers=[], movements=[])
    assert api.get("/intakes/intake-1/doctor-report", headers=doctor).json()["selection"] is None
    send_context(api, patient, "intake-1", regionId="shoulder_back", selection={**SELECTION, "point": {"x": "a"}}, appAnswers=[], movements=[])
    assert api.get("/intakes/intake-1/doctor-report", headers=doctor).json()["selection"]["point"] is None


def test_a_patient_gets_403_on_the_doctor_report_and_the_patient_report_has_none_of_it(api, patient, doctor):
    complete_screen(api, patient, "intake-1")
    send_context(api, patient, "intake-1", regionId="shoulder_back", selection=SELECTION, appAnswers=[], movements=[])
    denied = api.get("/intakes/intake-1/doctor-report", headers=patient)
    assert denied.status_code == 403 and denied.json()["detail"]["code"] == "DOCTOR_ONLY"
    assert "selection" not in denied.text and "Supraspinatus" not in denied.text
    mine = api.get("/intakes/intake-1/report", headers=patient)
    assert mine.status_code == 200
    assert not ({"selection", "narrowing", "differential", "muscleNote", "evidence"} & set(mine.json())), mine.json().keys()
    for word in ("selection", "Supraspinatus", "differential", "narrowing", "hitStructure"):
        assert word not in mine.text


def test_each_doctor_view_of_the_report_is_recorded(api, patient, doctor):
    complete_screen(api, patient, "intake-1")
    api.get("/intakes/intake-1/doctor-report", headers=doctor)
    actions = api.get("/intakes/intake-1/audit", headers=doctor).json()["doctorActions"]
    assert [a["action"] for a in actions].count("viewed_doctor_report") == 1
