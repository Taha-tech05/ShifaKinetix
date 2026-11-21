"""Adds pain zones, expected zones and self-perform safety notes to the Mode B movements (knee, ankle, lumbar).

Idempotent: reads shared/narrowing_<region>.json, rewrites the new fields, leaves everything else alone.
Draft by Person A, awaiting clinician review. There is no published source for where a muscle hurts, so every zone list here is a
textbook-anatomy proposal for the doctor to correct.

Run from the repository root: python scripts/add_movement_zones.py
"""

import json
from pathlib import Path

SHARED = Path(__file__).resolve().parent.parent / "shared"
UNSOURCED = "unsourced, doctor to confirm"
SRC = "Person A proposal from textbook anatomy; no published source for pain locations. Draft, awaiting clinician review."
BASE = "Move only as far as comfortable. Stop if pain is sharp or severe, or if you feel numbness or tingling."
SUPPORT = BASE + " Hold a wall or a sturdy chair so you cannot fall."

# zone id -> label, per region. "elsewhere" is a real chip: a patient whose pain is somewhere else must not be forced into a wrong zone.
ZONES = {
    "knee": {
        "front_thigh": "Front of the thigh", "inner_thigh": "Inner thigh", "outer_thigh": "Outer thigh", "back_thigh": "Back of the thigh",
        "knee_front": "Front of the knee", "knee_inner": "Inside of the knee", "knee_outer": "Outside of the knee",
        "knee_back": "Back of the knee", "calf": "Calf", "ankle_heel": "Ankle or heel", "spreads": "It spreads or travels up or down the leg",
        "elsewhere": "Somewhere else",
    },
    "ankle": {
        "shin_front": "Front of the shin", "ankle_front": "Front of the ankle", "top_of_foot": "Top of the foot",
        "calf_back": "Back of the calf", "achilles": "Back of the heel or Achilles tendon", "inner_ankle": "Inside of the ankle",
        "outer_ankle": "Outside of the ankle", "inner_lower_leg": "Inner side of the lower leg", "outer_lower_leg": "Outer side of the lower leg",
        "outer_foot": "Outer edge of the foot", "sole_of_foot": "Sole of the foot", "arch_of_foot": "Arch of the foot",
        "toes_underside": "Underside of the toes", "elsewhere": "Somewhere else",
    },
    "lumbar": {
        "low_back_centre": "Low back, in the middle", "low_back_side": "Low back, on the painful side", "buttock": "Buttock",
        "outer_hip": "Outer hip", "groin_front_hip": "Groin or front of the hip", "front_thigh": "Front of the thigh",
        "back_thigh": "Back of the thigh", "below_knee": "Below the knee", "foot": "Foot or toes", "spreads": "It spreads or travels down the leg",
        "elsewhere": "Somewhere else",
    },
}

# movement id -> the 4 to 6 zones offered after "Pain".
MOVEMENT_ZONES = {
    "knee": {
        "seated_knee_straighten": ["front_thigh", "outer_thigh", "inner_thigh", "knee_front", "spreads", "elsewhere"],
        "seated_heel_pull": ["back_thigh", "inner_thigh", "knee_back", "calf", "spreads", "elsewhere"],
        "sit_to_stand": ["front_thigh", "outer_thigh", "inner_thigh", "knee_front", "spreads", "elsewhere"],
        "calf_raise": ["calf", "knee_back", "ankle_heel", "spreads", "elsewhere"],
        "seated_turn_in": ["knee_inner", "knee_back", "inner_thigh", "back_thigh", "spreads", "elsewhere"],
        "seated_turn_out": ["knee_outer", "outer_thigh", "back_thigh", "spreads", "elsewhere"],
    },
    "ankle": {
        "heel_walk": ["shin_front", "ankle_front", "top_of_foot", "elsewhere"],
        "standing_calf_raise": ["calf_back", "achilles", "inner_ankle", "outer_ankle", "sole_of_foot", "elsewhere"],
        "seated_calf_raise": ["calf_back", "achilles", "inner_ankle", "outer_ankle", "sole_of_foot", "elsewhere"],
        "sole_out_against_hand": ["outer_lower_leg", "outer_ankle", "outer_foot", "elsewhere"],
        "sole_in_against_hand": ["shin_front", "inner_lower_leg", "inner_ankle", "arch_of_foot", "elsewhere"],
        "toe_curl": ["sole_of_foot", "arch_of_foot", "toes_underside", "inner_lower_leg", "elsewhere"],
    },
    "lumbar": {
        "standing_back_arch": ["low_back_centre", "low_back_side", "buttock", "back_thigh", "spreads", "elsewhere"],
        "standing_side_bend": ["low_back_centre", "low_back_side", "buttock", "outer_hip", "spreads", "elsewhere"],
        "seated_knee_lift": ["groin_front_hip", "front_thigh", "low_back_side", "spreads", "elsewhere"],
        "bridge": ["buttock", "low_back_centre", "back_thigh", "spreads", "elsewhere"],
        "side_lying_leg_lift": ["outer_hip", "buttock", "low_back_side", "spreads", "elsewhere"],
        "seated_leg_turn_out": ["buttock", "groin_front_hip", "back_thigh", "outer_hip", "spreads", "elsewhere"],
    },
}

# muscle id -> where it is expected to hurt (region level). Each movement keeps only the zones it offers.
MUSCLE_ZONES = {
    "knee": {
        "rectus_femoris": ["front_thigh", "knee_front"], "vastus_lateralis": ["outer_thigh", "knee_front"],
        "vastus_medialis": ["inner_thigh", "knee_front"], "vastus_intermedius": ["front_thigh"],
        "biceps_femoris": ["back_thigh", "outer_thigh", "knee_outer"], "semitendinosus": ["back_thigh", "inner_thigh", "knee_inner"],
        "semimembranosus": ["back_thigh", "inner_thigh", "knee_inner"], "sartorius": ["inner_thigh", "knee_inner"],
        "gracilis": ["inner_thigh", "knee_inner"], "gastrocnemius": ["calf", "knee_back"], "popliteus": ["knee_back"],
        "tensor_fasciae_latae": ["outer_thigh"],
    },
    "ankle": {
        "tibialis_anterior": ["shin_front", "ankle_front", "inner_ankle"], "extensor_digitorum_longus": ["shin_front", "top_of_foot"],
        "extensor_hallucis_longus": ["shin_front", "top_of_foot"], "tibialis_posterior": ["inner_ankle", "inner_lower_leg"],
        "flexor_digitorum_longus": ["inner_ankle", "inner_lower_leg", "sole_of_foot", "toes_underside"],
        "flexor_hallucis_longus": ["toes_underside", "inner_lower_leg", "arch_of_foot"],
        "fibularis_longus": ["outer_ankle", "outer_lower_leg", "outer_foot"], "fibularis_brevis": ["outer_ankle", "outer_lower_leg", "outer_foot"],
        "gastrocnemius": ["calf_back", "achilles"], "soleus": ["calf_back", "achilles"],
    },
    "lumbar": {
        "multifidus": ["low_back_centre", "low_back_side"], "iliocostalis_lumborum": ["low_back_side"],
        "longissimus_thoracis": ["low_back_centre", "low_back_side"], "quadratus_lumborum": ["low_back_side", "outer_hip"],
        "psoas_major": ["groin_front_hip", "low_back_side", "front_thigh"], "iliacus": ["groin_front_hip", "front_thigh"],
        "gluteus_maximus": ["buttock"], "gluteus_medius": ["outer_hip", "buttock"], "piriformis": ["buttock", "back_thigh"],
    },
}

# movement id -> (proposal, safety note, reason shown to the doctor). Proposals are for the clinician to confirm.
SAFETY = {
    "seated_knee_straighten": ("safe_seated", BASE, "Seated, light hand-and-ankle resistance."),
    "seated_heel_pull": ("safe_seated", BASE, "Seated, light resistance from the other foot."),
    "sit_to_stand": ("safe_with_support", SUPPORT + " Do not do this if you feel dizzy or cannot stand safely.",
                     "Weight-bearing. A SAFE gate result already rules out 'cannot put weight on the leg' and severe pain after an injury."),
    "calf_raise": ("safe_with_support", SUPPORT, "Weight-bearing, both feet, holding a wall."),
    "seated_turn_in": ("safe_seated", BASE, "Seated, light hand resistance."),
    "seated_turn_out": ("safe_seated", BASE, "Seated, light hand resistance."),
    "heel_walk": ("safe_with_support", SUPPORT + " Do not do this if you feel unsteady.",
                  "Weight-bearing, a few steps beside a wall. A SAFE gate result already rules out being unable to bear weight."),
    "standing_calf_raise": ("safe_with_support", SUPPORT, "Weight-bearing, both feet, holding a wall."),
    "seated_calf_raise": ("safe_seated", BASE, "Seated heel lift."),
    "sole_out_against_hand": ("safe_seated", BASE, "Seated, light hand resistance."),
    "sole_in_against_hand": ("safe_seated", BASE, "Seated, light hand resistance."),
    "toe_curl": ("safe_seated", BASE, "Seated, no load."),
    "standing_back_arch": ("doctor_to_confirm", SUPPORT + " Lean back only a little.",
                           "Spinal extension while standing. The lumbar red-flag questions come first, but a doctor should confirm this is safe for people with leg symptoms."),
    "standing_side_bend": ("safe_with_support", SUPPORT + " Slide your hand down only as far as is comfortable.", "Gentle standing side bend."),
    "seated_knee_lift": ("safe_seated", BASE, "Seated, no load."),
    "bridge": ("doctor_to_confirm", BASE + " Lift only a little way and lower slowly.",
               "Loaded spine position. A doctor should confirm it is safe for people with back pain."),
    "side_lying_leg_lift": ("safe_seated", BASE, "Lying on the side, no load other than the leg."),
    "seated_leg_turn_out": ("safe_seated", BASE, "Seated, light hand resistance."),
}
PROPOSAL_NOTE = ("safe_seated: seated or lying, light load. safe_with_support: standing, needs a wall or chair. "
                 "doctor_to_confirm: the clinician should decide. All are proposals, not approvals.")

SLR = {"painZones": [("low_back", "Low back"), ("back_thigh", "Back of the thigh"), ("below_knee", "Below the knee"),
                     ("foot", "Foot or toes"), ("spreads", "It spreads or travels down the leg"), ("elsewhere", "Somewhere else")],
       "selfPerform": {"proposal": "doctor_to_confirm",
                       "reason": "The straight leg raise is done by an examiner and the app does not run it. Whether any self-performed version is safe is a "
                                 "clinician decision; until then the app should not offer it."}}


def apply(region):
    path = SHARED / f"narrowing_{region}.json"
    doc = json.loads(path.read_text(encoding="utf-8"))
    names = ZONES[region]
    for mv in doc["movements"]:
        ids = MOVEMENT_ZONES[region][mv["id"]]
        assert 4 <= len(ids) <= 6, (region, mv["id"])
        mv["painZones"] = [{"id": f"{region}.{i}", "label": names[i], "source": UNSOURCED} for i in ids]
        mv["painZonesSource"] = SRC
        proposal, note, reason = SAFETY[mv["id"]]
        mv["selfPerform"] = {"proposal": proposal, "safetyNote": note, "reason": reason, "proposalKey": PROPOSAL_NOTE}
    for m in doc["muscles"]:
        m["expectedZonesSource"] = UNSOURCED
    zones_by_move = {mv["id"]: {z["id"] for z in mv["painZones"]} for mv in doc["movements"]}
    for m in doc["muscles"]:
        general = {f"{region}.{z}" for z in MUSCLE_ZONES[region][m["id"]]}
        for mid, entry in m["profile"].items():
            entry["expectedZones"] = sorted(general & zones_by_move[mid]) if entry["expect"] else []
            assert entry["expect"] is False or entry["expectedZones"], (region, m["id"], mid)
    if region == "lumbar":
        for t in doc.get("nerveTests", []):
            if t["id"] == "straight_leg_raise":
                t["painZones"] = [{"id": f"lumbar.slr_{i}", "label": label, "source": UNSOURCED} for i, label in SLR["painZones"]]
                t["painZonesSource"] = SRC
                t["selfPerform"] = SLR["selfPerform"]
    doc["movementZonesNote"] = ("painZones: the 4 to 6 zones offered after 'Pain' (multi-select plus Not sure, which is unknown, never no). expectedZones: where "
                                "each muscle is expected to hurt in that movement (expectedZonesSource says where that comes from: so far none). 'spreads' says the pain travels; it is never an expected zone. selfPerform: proposed safety class and note. All draft, awaiting clinician review.")
    path.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(region, "movements:", len(doc["movements"]), "muscles:", len(doc["muscles"]))


if __name__ == "__main__":
    for r in ("knee", "ankle", "lumbar"):
        apply(r)
