"""Adds pain zones and self-perform safety notes to the Mode B movements (knee, ankle, lumbar), and writes the zone data the scorer reads.

Idempotent. Reads shared/narrowing_<region>.json and rewrites the new movement fields (painZones, selfPerform), leaves everything else alone.
Also writes shared/pain_zones_<region>.json (the closed zone list per region, same shape as pain_zones_shoulder.json) and the
"regions" section of shared/muscle_pain_zones.json (which muscle hurts where, one section per region; the shoulder's top-level
"muscles" is left alone). Saud's scorer reads those two files, so there is one source for "where a muscle hurts".
Draft by Person A, awaiting clinician review. There is no published source for where a muscle hurts, so every zone list here is a
textbook-anatomy proposal for the doctor to correct.

Run from the repository root: python scripts/add_movement_zones.py
"""

import json
import re
from pathlib import Path

from movement_text import MOVEMENTS, NATIVE_REVIEW, NOTE_SENTENCES, ZONE_LABELS  # noqa: E402  (same folder)

SHARED = Path(__file__).resolve().parent.parent / "shared"
LABEL = "draft, awaiting clinician review"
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
        "flexor_hallucis_longus": ["toes_underside", "inner_lower_leg", "arch_of_foot", "sole_of_foot", "inner_ankle"],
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
    "side_lying_leg_lift": ("doctor_to_confirm", BASE, "Getting down to and up from lying on the side can be hard with back pain; a doctor should confirm."),
    "seated_leg_turn_out": ("safe_seated", BASE, "Seated, light hand resistance."),
}
NOTE = ("Zaid and the doctor own this file. Which muscle hurts where. The top-level 'muscles' is the shoulder (ids from narrowing_shoulder.json, zones "
        "from pain_zones_shoulder.json) and is EMPTY on purpose until the doctor fills it in. 'regions' has one section per other region (knee, ankle, "
        "lumbar), each pointing to its closed zone list (pain_zones_<region>.json); zone ids start with the region name. Written by "
        "scripts/add_movement_zones.py. Every entry is a textbook-anatomy proposal, unsourced, for the doctor to confirm. Where this file has no entry, "
        "location adds exactly zero and changes nothing. 'scoring' are proposed starting numbers, not clinical measurements; cap must stay below narrowing "
        "clusterMargin (0.1). Demo only, not for real patients.")
PROPOSAL_NOTE = ("safe_seated: seated or lying, light load. safe_with_support: standing, needs a wall or chair. "
                 "doctor_to_confirm: the clinician should decide. All are proposals, not approvals.")

SLR = {"painZones": [("low_back", "Low back"), ("back_thigh", "Back of the thigh"), ("below_knee", "Below the knee"),
                     ("foot", "Foot or toes"), ("spreads", "It spreads or travels down the leg"), ("elsewhere", "Somewhere else")],
       "selfPerform": {"proposal": "doctor_to_confirm",
                       "reason": "The straight leg raise is done by an examiner and the app does not run it. Whether any self-performed version is safe is a "
                                 "clinician decision; until then the app should not offer it."}}


# "It spreads or travels" is offered after a spot the patient points at; no ankle movement's list holds it (ZD-5).
POINTING_CHIPS = {"ankle": [("spreads", "It spreads or travels up or down the leg")]}


def tri(en, ur, roman):
    return {"en": en, "ur": ur, "roman": roman}


def sub_region_ids(region):
    """The sub-region ids of a region's own map (mobile/src/regions/data/regions_<region>.json), the single source for `subRegions`."""
    path = SHARED.parent / "mobile" / "src" / "regions" / "data" / f"regions_{region}.json"
    return [s["id"] for s in json.loads(path.read_text(encoding="utf-8"))["subRegions"]]


def zone_entry(zone_id, label):
    """A pain zone with its English label (`label`, read by the server) and the three-language `labels` (read by the phone).

    `subRegions` (Z3b): for a zone that is a body area, the ids of the region map's sub-regions it points at. For knee, ankle
    and lumbar that is the zone id without its region prefix. The chips `spreads`, `elsewhere` and the `slr_*` zones are not
    body areas and have none (the key is left out). Zone ids never change.
    """
    ur, roman = ZONE_LABELS[label]
    entry = {"id": zone_id, "label": label, "labels": tri(label, ur, roman), "review": LABEL, "source": UNSOURCED}
    region, _, local = zone_id.partition(".")
    if local in sub_region_ids(region):
        entry["subRegions"] = [local]
    return entry


def caution(note):
    """The safety note in three languages. English is exactly selfPerform.safetyNote."""
    sentences = [x for x in re.split(r"(?<=\.)\s+", note) if x]
    assert all(x in NOTE_SENTENCES for x in sentences), [x for x in sentences if x not in NOTE_SENTENCES]
    return tri(note, " ".join(NOTE_SENTENCES[x][0] for x in sentences), " ".join(NOTE_SENTENCES[x][1] for x in sentences))


def closed_list(region, doc):
    """Every zone id the region can offer, once each, with its label and source (the closed list the server checks answers against)."""
    out = {}
    for mv in doc["movements"]:
        for z in mv["painZones"]:
            out.setdefault(z["id"], z)
    for t in doc.get("nerveTests", []):
        for z in t.get("painZones", []):
            out.setdefault(z["id"], z)
    return [{k: z[k] for k in ("id", "label", "labels", "review", "source", "subRegions") if k in z} for z in out.values()]


def with_pointing_chips(region, zones):
    """Adds the ids the phone can save when the patient points on the body but that no movement's own list offers.

    The movement lists are unchanged (4 to 6 choices). Each goes in front of "elsewhere".
    """
    for local, label in POINTING_CHIPS.get(region, []):
        zone_id = f"{region}.{local}"
        if zone_id not in {z["id"] for z in zones}:
            at = next((i for i, z in enumerate(zones) if z["id"] == f"{region}.elsewhere"), len(zones))
            zones.insert(at, zone_entry(zone_id, label))
    return zones


def add_movement_text(doc):
    """name, startPosition, instruction, caution (three languages), order, inPatientFlow and suggestsStructures on each movement.

    A movement the proposal marks doctor_to_confirm is kept in the file but is NOT in the patient flow (inPatientFlow false, order null).
    suggestsStructures: the right-side structure ids of the muscles that are expected to hurt in that movement (already in this file).
    """
    order = 0
    for mv in doc["movements"]:
        name, start, instruction = MOVEMENTS[mv["id"]]
        mv["name"], mv["startPosition"], mv["instruction"] = tri(*name), tri(*start), tri(*instruction)
        mv["caution"] = caution(mv["selfPerform"]["safetyNote"])
        in_flow = mv["selfPerform"]["proposal"] != "doctor_to_confirm"
        mv["inPatientFlow"] = in_flow
        if in_flow:
            order += 1
        mv["order"] = order if in_flow else None
        seen = []
        for m in doc["muscles"]:
            if m["profile"][mv["id"]]["expect"]:
                seen += [x for x in m["structureIds"]["right"] if x not in seen]
        mv["suggestsStructures"] = seen
        mv["textReview"] = NATIVE_REVIEW


def apply(region):
    path = SHARED / f"narrowing_{region}.json"
    doc = json.loads(path.read_text(encoding="utf-8"))
    names = ZONES[region]
    for mv in doc["movements"]:
        ids = MOVEMENT_ZONES[region][mv["id"]]
        assert 4 <= len(ids) <= 6, (region, mv["id"])
        mv["painZones"] = [zone_entry(f"{region}.{i}", names[i]) for i in ids]
        mv["painZonesSource"] = SRC
        proposal, note, reason = SAFETY[mv["id"]]
        mv["selfPerform"] = {"proposal": proposal, "safetyNote": note, "reason": reason, "proposalKey": PROPOSAL_NOTE}
    add_movement_text(doc)
    if region == "lumbar":
        for t in doc.get("nerveTests", []):
            if t["id"] == "straight_leg_raise":
                t["painZones"] = [zone_entry(f"lumbar.slr_{i}", label) for i, label in SLR["painZones"]]
                t["painZonesSource"] = SRC
                t["selfPerform"] = SLR["selfPerform"]
    # Where a muscle hurts now lives in shared/muscle_pain_zones.json, not here (one source). Remove the earlier copies.
    for m in doc["muscles"]:
        m.pop("expectedZonesSource", None)
        for entry in m["profile"].values():
            entry.pop("expectedZones", None)
    doc["movementZonesNote"] = ("painZones: the 4 to 6 zones offered after 'Pain' (multi-select plus Not sure, which is unknown, never no). The closed list of "
                                "all zone ids is shared/pain_zones_<region>.json; which muscle hurts where is shared/muscle_pain_zones.json (regions section). "
                                "'spreads' says the pain travels; it is never an expected zone. selfPerform: proposed safety class and note. All draft, awaiting clinician review.")
    path.write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    zones = with_pointing_chips(region, closed_list(region, doc))
    ids = {z["id"] for z in zones}
    assert len(ids) == len(zones)
    (SHARED / f"pain_zones_{region}.json").write_text(json.dumps({
        "schemaVersion": 1, "label": LABEL, "region": region,
        "note": ("Closed list of pain zone ids for this region (the server drops any id not here). Ids start with the region name so they never clash with "
                 "the shoulder's ids. 'spreads' and 'elsewhere' are real chips but are never a muscle's typical zone. Taha confirms the ids against the 3D model. "
                 "Person A proposal; draft, awaiting clinician review. Demo only, not for real patients."),
        "source": SRC, "maxZones": 6, "zones": zones}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    muscles = {m["id"]: [f"{region}.{z}" for z in MUSCLE_ZONES[region][m["id"]]] for m in doc["muscles"]}
    assert all(z in ids for zs in muscles.values() for z in zs)
    mp = SHARED / "muscle_pain_zones.json"
    mz = json.loads(mp.read_text(encoding="utf-8"))
    mz["note"] = NOTE
    mz.setdefault("regions", {})[region] = {"label": LABEL, "source": UNSOURCED, "zoneList": f"pain_zones_{region}.json", "muscles": muscles}
    mp.write_text(json.dumps(mz, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(region, "movements:", len(doc["movements"]), "muscles:", len(doc["muscles"]), "zones:", len(zones))


if __name__ == "__main__":
    for r in ("knee", "ankle", "lumbar"):
        apply(r)
