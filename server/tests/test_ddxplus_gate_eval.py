"""The DDXPlus gate evaluation script (scripts/evaluate_ddxplus_gate.py), on made-up evidence lists only.

No DDXPlus file is used or committed: these rows are invented to pin the mapping and the two modes.
"""

import csv
import importlib.util
import json
from pathlib import Path

import pytest

from app.gate import BANKS, evaluate

_SPEC = importlib.util.spec_from_file_location(
    "evaluate_ddxplus_gate", Path(__file__).resolve().parents[2] / "scripts" / "evaluate_ddxplus_gate.py"
)
ev = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(ev)

CHEST = BANKS["chest"]
QUIET_CHEST_PAIN = ["E_53", "E_54_@_V_161", "E_55_@_V_29", "E_56_@_3", "E_57_@_V_123"]


def by_id(answers):
    return {a["questionId"]: a for a in answers}


def test_every_required_chest_question_has_a_mapping():
    required = {q["questionId"] for q in CHEST.questions if q.get("required")}
    assert required == set(ev.MAPPING)


def test_as_app_never_answers_an_unmapped_question_no():
    answers = by_id(ev.answers_for(ev.Patient(QUIET_CHEST_PAIN), "as_app"))
    for qid, (_, rule) in ev.MAPPING.items():
        if rule(ev.Patient(QUIET_CHEST_PAIN)) is None:
            assert answers[qid] == {"questionId": qid, "type": "yesno", "value": None, "state": "unknown"}


def test_answers_are_valid_and_a_quiet_patient_is_never_safe_as_the_app_stores_it():
    answers = ev.answers_for(ev.Patient(QUIET_CHEST_PAIN), "as_app")
    assert evaluate(answers, CHEST)["verdict"] == "CLARIFY"
    assert by_id(answers)["pain_score"]["value"] == 3


def test_unmapped_no_is_only_the_sensitivity_mode():
    assert evaluate(ev.answers_for(ev.Patient(QUIET_CHEST_PAIN), "unmapped_no"), CHEST)["verdict"] == "SAFE"
    with pytest.raises(ValueError):
        ev.answers_for(ev.Patient(QUIET_CHEST_PAIN), "made_up")


@pytest.mark.parametrize(
    ("extra", "question"),
    [
        (["E_54_@_V_183"], "chest"),
        (["E_66"], "breathing"),
        (["E_57_@_V_121"], "spreads"),
        (["E_50"], "sweaty_sick"),
        (["E_45"], "pe_signs"),
        (["E_151", "E_152_@_V_119"], "pe_leg_signs"),
        (["E_84"], "new_neuro"),
    ],
)
def test_a_mapped_danger_sign_escalates(extra, question):
    answers = ev.answers_for(ev.Patient(QUIET_CHEST_PAIN + extra), "unmapped_no")
    assert by_id(answers)[question]["value"] is True
    assert evaluate(answers, CHEST)["verdict"] == "RED_FLAG"


def test_swelling_that_is_not_on_a_leg_is_not_a_leg_sign():
    assert ev.MAPPING["pe_leg_signs"][1](ev.Patient(["E_151", "E_152_@_V_89"])) is False


def test_old_weakness_alone_is_unknown_not_yes_or_no():
    assert ev.MAPPING["new_neuro"][1](ev.Patient(["E_176"])) is None


def test_only_chest_pain_is_selected():
    assert ev.has_chest_pain(ev.Patient(QUIET_CHEST_PAIN))
    assert not ev.has_chest_pain(ev.Patient(["E_53", "E_55_@_V_89"]))
    assert not ev.has_chest_pain(ev.Patient(["E_55_@_V_29"]))  # a location without "pain somewhere"


def test_the_script_prints_counts_only(tmp_path, capsys):
    (tmp_path / "release_conditions.json").write_text(json.dumps({
        "Made up severe": {"cond-name-eng": "Made up severe", "severity": 1},
        "Made up mild": {"cond-name-eng": "Made up mild", "severity": 5},
    }), encoding="utf-8")
    with (tmp_path / "release_test_patients").open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["AGE", "DIFFERENTIAL_DIAGNOSIS", "SEX", "PATHOLOGY", "EVIDENCES", "INITIAL_EVIDENCE"])
        w.writerow([40, "[]", "F", "Made up severe", str(QUIET_CHEST_PAIN + ["E_66"]), "E_66"])
        w.writerow([40, "[]", "M", "Made up mild", str(QUIET_CHEST_PAIN), "E_53"])
        w.writerow([40, "[]", "M", "Made up mild", str(["E_53", "E_55_@_V_89"]), "E_53"])
    assert ev.main([str(tmp_path), "--json"]) == 0
    result = json.loads(capsys.readouterr().out)
    assert (result["patients"], result["chestPain"]) == (3, 2)
    assert result["modes"]["as_app"]["byGroup"] == {"less severe (3-5)": {"CLARIFY": 1}, "severe (1-2)": {"RED_FLAG": 1}}
    assert result["modes"]["unmapped_no"]["byGroup"]["less severe (3-5)"] == {"SAFE": 1}
    assert "E_53" not in json.dumps(result)  # no patient row is printed
