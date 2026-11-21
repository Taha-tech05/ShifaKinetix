"""Every non-shoulder region bank on the Python side: shared cases and the same safety properties as the shoulder.

Adding a region to app.gate.BANKS adds it here. Synthetic cases only.
"""

import json
import random

import pytest

from app.gate import BANKS, SHARED_DIR, evaluate, implied_answer, is_asked_question

REGIONS = [r for r in BANKS if r != "shoulder"]
RANK = {"ROUTINE": 0, "SOON": 1, "URGENT": 3, "EMERGENCY": 4}
LABEL = "draft, awaiting clinician review"


def cases(region):
    return json.loads((SHARED_DIR / f"gate_test_cases_{region}.json").read_text(encoding="utf-8"))["cases"]


ALL_CASES = [(region, c) for region in REGIONS for c in cases(region)]
ALL_ITEMS = [(region, item) for region in REGIONS for item in BANKS[region].questions + BANKS[region].rules]


def rank(out):
    return 2 if out["verdict"] == "CLARIFY" else RANK[out["level"]]


@pytest.mark.parametrize(("region", "case"), ALL_CASES, ids=[f"{r}/{c['caseId']}" for r, c in ALL_CASES])
def test_region_case(region, case):
    result = evaluate(case["answers"], BANKS[region])
    assert result["verdict"] == case["expectedVerdict"]
    assert result == case["expectedOutput"]
    if "mustNotBe" in case:
        assert result["verdict"] != case["mustNotBe"]


@pytest.mark.parametrize("region", REGIONS)
def test_region_has_at_least_twenty_cases_danger_first(region):
    verdicts = [c["expectedVerdict"] for c in cases(region)]
    assert len(verdicts) >= 20
    first_other = next(i for i, v in enumerate(verdicts) if v != "RED_FLAG")
    assert "RED_FLAG" not in verdicts[first_other:]


@pytest.mark.parametrize(("region", "item"), ALL_ITEMS,
                         ids=[f"{r}/{i.get('questionId') or i.get('ruleId')}" for r, i in ALL_ITEMS])
def test_region_item_has_source_and_label(region, item):
    assert str(item.get("source", "")).strip()
    assert item.get("label") == LABEL


@pytest.mark.parametrize("region", REGIONS)
def test_region_rules_are_well_formed(region):
    bank = BANKS[region]
    for rule in bank.rules:
        assert ("level" in rule) != ("points" in rule)
        for clause in rule["all"]:
            assert clause["questionId"] in bank.by_id
        if "level" in rule and len(rule["all"]) == 1:
            assert bank.by_id[rule["all"][0]["questionId"]]["tier"] == "hardStop"
    for q in bank.questions:
        for clause in q.get("askWhen") or []:
            assert clause["questionId"] in bank.by_id
    assert bank.thresholds["SOON"] < bank.thresholds["URGENT"]


def test_shoulder_bank_is_unchanged_by_default():
    assert evaluate([])["firedRules"][0]["ruleId"] == "M_chest"
    assert BANKS["shoulder"].content_version.startswith("shoulder")


# ---------------------------------------------------------------- safety properties over generated answer sets


def scale(q):
    """Answer values from least to most worrying."""
    if q["type"] == "yesno":
        return [False, True]
    if q["type"] == "choice":
        return [o["value"] for o in q["options"]]
    return [0, 3, 5, 6, 7, 8, 10] if q["type"] == "number" else [0, 10, 400]


def record(bank, qid, value, clarified=False):
    q = bank.by_id[qid]
    if value is None:
        out = {"questionId": qid, "type": q["type"], "value": None, "state": "unknown"}
        if clarified:
            out["clarificationAttempted"] = True
        return out
    return {"questionId": qid, "type": q["type"], "value": value, "state": "answered"}


def random_answers(bank, rng):
    out = []
    for q in bank.questions:
        roll = rng.random()
        if roll < 0.15:
            continue
        if roll < 0.25:
            out.append(record(bank, q["questionId"], None, clarified=rng.random() < 0.5))
            continue
        values = scale(q)
        out.append(record(bank, q["questionId"], values[0] if rng.random() < 0.6 else rng.choice(values)))
    return out


def replace(given, new):
    return [a for a in given if a["questionId"] != new["questionId"]] + [new]


@pytest.mark.parametrize("region", REGIONS)
def test_a_more_worrying_answer_never_lowers_the_care_level(region):
    bank, rng = BANKS[region], random.Random(7)
    for _ in range(800):
        given = random_answers(bank, rng)
        before = rank(evaluate(given, bank))
        for a in [a for a in given if a["state"] == "answered"]:
            values = scale(bank.by_id[a["questionId"]])
            for worse in values[values.index(a["value"]) + 1:]:
                assert rank(evaluate(replace(given, {**a, "value": worse}), bank)) >= before


@pytest.mark.parametrize("region", REGIONS)
def test_not_sure_never_gives_a_lower_care_level_than_no(region):
    bank, rng = BANKS[region], random.Random(11)
    for _ in range(800):
        given = random_answers(bank, rng)
        for q in bank.questions:
            no = replace(given, record(bank, q["questionId"], scale(q)[0]))
            unsure = replace(given, record(bank, q["questionId"], None))
            assert rank(evaluate(unsure, bank)) >= rank(evaluate(no, bank))


@pytest.mark.parametrize("region", REGIONS)
def test_a_hard_stop_always_wins_over_the_points(region):
    bank, rng = BANKS[region], random.Random(13)
    for _ in range(1500):
        out = evaluate(random_answers(bank, rng), bank)
        if any("level" in r for r in out["firedRules"]):
            assert out["verdict"] == "RED_FLAG" and out["level"] in ("URGENT", "EMERGENCY")


@pytest.mark.parametrize("region", REGIONS)
def test_every_path_to_safe_covers_every_hard_stop_question(region):
    bank, rng = BANKS[region], random.Random(17)
    safe = 0
    # A bank with many always-asked hard stops rarely reaches SAFE by chance, so the sampler leans harder on the
    # safe answers there; the safety assertion below is the same for every bank.
    big = len(bank.questions) > 25
    p_unknown, p_low = (0.05, 0.93) if big else (0.1, 0.7)
    for _ in range(1500):
        given = []
        for _ in range(len(bank.questions)):
            nxt = next((q for q in bank.questions
                        if is_asked_question(q, given) and all(a["questionId"] != q["questionId"] for a in given)), None)
            if nxt is None:
                break
            unknown = rng.random() < p_unknown
            value = None if unknown else (scale(nxt)[0] if rng.random() < p_low else rng.choice(scale(nxt)))
            given.append(record(bank, nxt["questionId"], value, clarified=unknown))
        if evaluate(given, bank)["verdict"] != "SAFE":
            continue
        safe += 1
        for q in bank.questions:
            if q["tier"] == "hardStop":
                implied = implied_answer(given, q["questionId"], bank)
                assert implied is not None and implied["state"] == "answered", q["questionId"]
    assert safe > 100
