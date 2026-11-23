"""Adds the proposed self-perform safety class and note to every movement of the nine regions that had none.

Regions: abdomen, calf, chest, elbow, forearm, head, hip, neck, wrist (knee, ankle and lumbar get theirs from add_movement_zones.py).
Idempotent: rewrites only each movement's "selfPerform" field. Draft by Person A, awaiting clinician review. The classes are proposals,
not approvals: nothing here says a movement is safe, only what the app should show and what the doctor must decide.

Run from the repository root: python scripts/add_self_perform_notes.py
"""

import json
from pathlib import Path

SHARED = Path(__file__).resolve().parent.parent / "shared"
BASE = "Move only as far as comfortable. Stop if pain is sharp or severe, or if you feel numbness or tingling."
SUPPORT = BASE + " Hold a wall or a sturdy chair so you cannot fall."
BREATH = BASE + " Also stop if you feel chest pressure, dizziness or breathlessness."
PROPOSAL_NOTE = ("safe_seated: seated or lying, light load. safe_with_support: standing, needs a wall or chair. "
                 "doctor_to_confirm: the clinician should decide. All are proposals, not approvals.")
SEATED = ("safe_seated", BASE, "Seated or at a table, light load.")
RESISTED = ("safe_seated", BASE, "Seated, light hand resistance.")
DOCTOR = "doctor_to_confirm"

SAFETY = {
    "abdomen": {
        "sit_up": (DOCTOR, BASE, "Lifting the head and shoulders strains the abdominal wall; a doctor should confirm it is safe for people with abdominal pain or a possible hernia."),
        "trunk_twist": SEATED,
        "side_bend": ("safe_with_support", SUPPORT, "Gentle standing side bend."),
        "forceful_breath_out": (DOCTOR, BASE, "A firm breath out raises the pressure in the abdomen; a doctor should confirm it is safe for people with abdominal pain or a possible hernia."),
        "draw_in_belly": SEATED,
    },
    "calf": {
        "raise_knee_straight": ("safe_with_support", SUPPORT, "Weight-bearing, both feet, holding a wall."),
        "raise_knee_bent": SEATED,
        "toe_curl": ("safe_seated", BASE, "Seated, no load."),
        "sole_out": RESISTED,
        "sole_in": RESISTED,
        "knee_twist": SEATED,
    },
    "chest": {
        "deep_breath_in": (DOCTOR, BREATH, "Chest-wall pain can look like a heart or lung problem; the red-flag questions come first, but a doctor should confirm that breathing movements are safe here."),
        "forced_breath_out": (DOCTOR, BREATH, "A firm breath out in someone with chest pain; a doctor should confirm it is safe."),
        "hold_breath": (DOCTOR, BREATH, "Holding the breath in someone with chest pain; a doctor should confirm it is safe."),
        "arms_together": SEATED,
        "push_forward": SEATED,
        "shoulders_down": ("safe_with_support", SUPPORT, "Presses up from a chair seat. Hold the chair."),
    },
    "elbow": {k: RESISTED for k in ("elbow_curl", "elbow_straighten", "palm_down_turn", "palm_up_turn", "wrist_lift", "wrist_curl")},
    "forearm": {k: RESISTED for k in ("palm_down_turn", "palm_up_turn", "wrist_lift", "wrist_curl", "open_fingers")} | {"make_fist": SEATED},
    "head": {
        "clench_teeth": SEATED,
        "open_wide": ("safe_seated", BASE + " Stop if your jaw catches or locks.", "Jaw movement, no load. The jaw-locking wording is for the doctor to confirm."),
        "jaw_side_to_side": SEATED, "tongue_press": SEATED, "raise_brows": SEATED, "frown": SEATED,
    },
    "hip": {
        "seated_knee_lift": SEATED,
        "bridge": (DOCTOR, BASE + " Lift only a little way and lower slowly.", "Loaded spine and hip position; a doctor should confirm it is safe for people with hip or back pain."),
        "side_lying_leg_lift": (DOCTOR, BASE, "Getting down to and up from lying on the side can be hard with hip pain; a doctor should confirm."),
        "knee_squeeze": SEATED,
        "seated_leg_turn_out": RESISTED,
        "seated_leg_turn_in": RESISTED,
    },
    "neck": {
        "resisted_chin_tuck": (DOCTOR, BASE, "Pressing the head against the hand; a doctor should confirm it is safe for neck pain."),
        "resisted_head_back": (DOCTOR, BASE, "Pressing the head back into the hands; a doctor should confirm it is safe for neck pain."),
        "head_turn_toward": (DOCTOR, BASE, "Turning the head. Neck movement is not a safe self-test after an injury (see the audit); a doctor should confirm it is safe here."),
        "head_turn_away": (DOCTOR, BASE, "Turning the head. Neck movement is not a safe self-test after an injury (see the audit); a doctor should confirm it is safe here."),
        "shoulder_shrug": SEATED,
        "side_tilt": (DOCTOR, BASE, "Tilting the head; a doctor should confirm it is safe for neck pain."),
    },
    "wrist": {k: RESISTED for k in ("wrist_lift", "wrist_curl", "open_fingers")} | {k: SEATED for k in ("make_fist", "thumb_tip_bend", "thumb_to_little_finger")},
}


def apply(region):
    path = SHARED / f"narrowing_{region}.json"
    doc = json.loads(path.read_text(encoding="utf-8"))
    ids = [mv["id"] for mv in doc["movements"]]
    assert set(ids) == set(SAFETY[region]), (region, set(ids) ^ set(SAFETY[region]))
    for mv in doc["movements"]:
        proposal, note, reason = SAFETY[region][mv["id"]]
        mv["selfPerform"] = {"proposal": proposal, "safetyNote": note, "reason": reason, "proposalKey": PROPOSAL_NOTE}
    path.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(region, len(ids))


if __name__ == "__main__":
    for r in SAFETY:
        apply(r)
