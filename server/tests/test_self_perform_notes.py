"""Every Mode B movement of every region carries a proposed safety class and the fixed stop note.

Draft by Person A, awaiting clinician review. Proposals, not approvals; synthetic checks only.
"""

import json

import pytest

from app.gate import SHARED_DIR

REGIONS = ("knee", "ankle", "lumbar", "abdomen", "calf", "chest", "elbow", "forearm", "head", "hip", "neck", "wrist")
PROPOSALS = {"safe_seated", "safe_with_support", "doctor_to_confirm"}
STOP_NOTE = "Move only as far as comfortable. Stop if pain is sharp or severe"


@pytest.fixture(params=REGIONS)
def doc(request):
    return json.loads((SHARED_DIR / f"narrowing_{request.param}.json").read_text(encoding="utf-8"))


def test_every_movement_has_a_proposal_and_the_fixed_stop_note(doc):
    for mv in doc["movements"]:
        sp = mv["selfPerform"]
        assert sp["proposal"] in PROPOSALS, mv["id"]
        assert sp["safetyNote"].startswith(STOP_NOTE) and "numbness or tingling" in sp["safetyNote"], mv["id"]
        assert sp["reason"].strip(), mv["id"]
        if sp["proposal"] == "safe_with_support":
            assert "wall or a sturdy chair" in sp["safetyNote"], mv["id"]


def test_nothing_is_called_approved_or_validated(doc):
    text = json.dumps([mv["selfPerform"] for mv in doc["movements"]]).lower()
    for word in ("doctor-validated", "clinician approved", "clinician-approved", "doctor approved"):
        assert word not in text


def test_lying_down_and_loaded_movements_are_left_to_the_doctor():
    """Lying on the floor or a loaded spine position is never tagged as plain seated (the audit's side_lying_leg_lift point)."""
    for region, ids in {"lumbar": {"side_lying_leg_lift", "bridge"}, "hip": {"side_lying_leg_lift", "bridge"}}.items():
        d = json.loads((SHARED_DIR / f"narrowing_{region}.json").read_text(encoding="utf-8"))
        for mv in d["movements"]:
            if mv["id"] in ids:
                assert mv["selfPerform"]["proposal"] == "doctor_to_confirm", (region, mv["id"])
