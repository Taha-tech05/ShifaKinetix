"""Knee bank (knee-1) on the Python side: shared cases and the same safety properties as the shoulder. Synthetic cases only."""

import json
import random

import pytest

from app.gate import BANKS, SHARED_DIR, evaluate, implied_answer, is_asked_question

KNEE = BANKS["knee"]
CASES = json.loads((SHARED_DIR / "gate_test_cases_knee.json").read_text(encoding="utf-8"))["cases"]
RANK = {"ROUTINE": 0, "SOON": 1, "URGENT": 3, "EMERGENCY": 4}
LABEL = "draft, awaiting clinician review"


def run(answers):
    return evaluate(answers, KNEE)


def rank(out):
    return 2 if out["verdict"] == "CLARIFY" else RANK[out["level"]]


@pytest.mark.parametrize("case", CASES, ids=[c["caseId"] for c in CASES])
def test_knee_case(case):
    result = run(case["answers"])
    assert result["verdict"] == case["expectedVerdict"]
    assert result == case["expectedOutput"]
    if "mustNotBe" in case:
        assert result["verdict"] != case["mustNotBe"]


def test_knee_has_at_least_twenty_cases_danger_first():
    assert len(CASES) >= 20
    verdicts = [c["expectedVerdict"] for c in CASES]
    first_other = next(i for i, v in enumerate(verdicts) if v != "RED_FLAG")
    assert "RED_FLAG" not in verdicts[first_other:]


@pytest.mark.parametrize("item", KNEE.questions + KNEE.rules, ids=lambda i: i.get("questionId") or i.get("ruleId"))
def test_knee_item_has_source_and_label(item):
    assert str(item.get("source", "")).strip()
    assert item.get("label") == LABEL


def test_knee_rules_are_well_formed():
    by_id = KNEE.by_id
    for rule in KNEE.rules:
        assert ("level" in rule) != ("points" in rule)
        for clause in rule["all"]:
            assert clause["questionId"] in by_id
        if "level" in rule and len(rule["all"]) == 1:
            assert by_id[rule["all"][0]["questionId"]]["tier"] == "hardStop"
    assert KNEE.thresholds["SOON"] < KNEE.thresholds["URGENT"]


def test_shoulder_bank_is_unchanged_by_default():
    assert evaluate([])["firedRules"][0]["ruleId"] == "M_chest"
    assert BANKS["shoulder"].content_version.startswith("shoulder")


# ---------------------------------------------------------------- safety properties over generated answer sets


def scale(q):
    if q["type"] == "yesno":
        return [False, True]
    if q["type"] == "choice":
        return [o["value"] for o in q["options"]]
    return [0, 3, 5, 6, 7, 8, 10] if q["type"] == "number" else [0, 10, 400]


def record(qid, value, clarified=False):
    q = KNEE.by_id[qid]
    if value is None:
        out = {"questionId": qid, "type": q["type"], "value": None, "state": "unknown"}
        if clarified:
            out["clarificationAttempted"] = True
        return out
    return {"questionId": qid, "type": q["type"], "value": value, "state": "answered"}


def random_answers(rng):
    out = []
    for q in KNEE.questions:
        roll = rng.random()
        if roll < 0.15:
            continue
        if roll < 0.25:
            out.append(record(q["questionId"], None, clarified=rng.random() < 0.5))
            continue
        values = scale(q)
        out.append(record(q["questionId"], values[0] if rng.random() < 0.6 else rng.choice(values)))
    return out


def replace(given, new):
    return [a for a in given if a["questionId"] != new["questionId"]] + [new]


def test_knee_a_more_worrying_answer_never_lowers_the_care_level():
    rng = random.Random(7)
    for _ in range(800):
        given = random_answers(rng)
        before = rank(run(given))
        for a in [a for a in given if a["state"] == "answered"]:
            values = scale(KNEE.by_id[a["questionId"]])
            for worse in values[values.index(a["value"]) + 1:]:
                assert rank(run(replace(given, {**a, "value": worse}))) >= before


def test_knee_not_sure_never_gives_a_lower_care_level_than_no():
    rng = random.Random(11)
    for _ in range(800):
        given = random_answers(rng)
        for q in KNEE.questions:
            no = replace(given, record(q["questionId"], scale(q)[0]))
            unsure = replace(given, record(q["questionId"], None))
            assert rank(run(unsure)) >= rank(run(no))


def test_knee_a_hard_stop_always_wins_over_the_points():
    rng = random.Random(13)
    for _ in range(1500):
        out = run(random_answers(rng))
        if any("level" in r for r in out["firedRules"]):
            assert out["verdict"] == "RED_FLAG" and out["level"] in ("URGENT", "EMERGENCY")


def test_knee_every_path_to_safe_covers_every_hard_stop_question():
    rng = random.Random(17)
    safe = 0
    for _ in range(1500):
        given = []
        for _ in range(len(KNEE.questions)):
            nxt = next((q for q in KNEE.questions
                        if is_asked_question(q, given) and all(a["questionId"] != q["questionId"] for a in given)), None)
            if nxt is None:
                break
            unknown = rng.random() < 0.1
            value = None if unknown else (scale(nxt)[0] if rng.random() < 0.7 else rng.choice(scale(nxt)))
            given.append(record(nxt["questionId"], value, clarified=unknown))
        if run(given)["verdict"] != "SAFE":
            continue
        safe += 1
        for q in KNEE.questions:
            if q["tier"] == "hardStop":
                implied = implied_answer(given, q["questionId"], KNEE)
                assert implied is not None and implied["state"] == "answered", q["questionId"]
    assert safe > 100
