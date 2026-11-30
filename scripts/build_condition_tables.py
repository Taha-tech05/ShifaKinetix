"""Build server/data/conditions_<region>.json for every region except the shoulder (Z4). PROVISIONAL draft by Person A.

The doctor was unavailable before the submission deadline, so by agreement of the team and the supervisor (2026-11-25) these
condition lists, features and weights were written from the published sources and Person A's own understanding. No doctor has
seen them. Every choice is listed in docs/provisional-until-doctor.md. Run from the repo root:  python scripts/build_condition_tables.py
Features use only a region's own question ids, movement ids and sub-region ids; the validator in server/app/conditions.py checks them.
A danger condition's source is the source of its first defining question when that is a published page; otherwise (and for other conditions) it names a page from shared/clinical_sources.json.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))
sys.path.insert(0, str(ROOT / "scripts"))
from app.conditions import validate  # noqa: E402
from bank_files import merged  # noqa: E402

LABEL = "draft, awaiting clinician review"
PROV = "provisional, doctor to confirm"
NHS = "https://www.nhs.uk/"
S = {
    "knee": NHS + "symptoms/knee-pain/", "sprain": NHS + "conditions/sprains-and-strains/", "ankle": NHS + "symptoms/foot-pain/ankle-pain/",
    "back": NHS + "conditions/back-pain/", "neck": NHS + "symptoms/neck-pain-and-stiff-neck/", "hip": NHS + "symptoms/hip-pain/",
    "elbow": NHS + "symptoms/elbow-and-arm-pain/", "wrist": NHS + "symptoms/hand-pain/wrist-pain/", "chest": NHS + "symptoms/chest-pain/",
    "costo": NHS + "conditions/costochondritis/", "hernia": NHS + "conditions/hernia/", "stomach": NHS + "symptoms/stomach-ache/",
    "leg": "https://www.leicspart.nhs.uk/wp-content/uploads/2026/06/LPT-CHSMSK19-Leg-Pain.pdf", "headache": NHS + "symptoms/headaches/",
    "tmd": NHS + "conditions/temporomandibular-disorder-tmd/",
}


def q(i, e, w, d=False):
    return {"q": i, "expect": e, "w": w, **({"defining": True} if d else {})}


def m(i, e, w):
    return {"movement": i, "expect": e, "w": w}


def r(i, e, w):
    return {"region": i, "expect": e, "w": w}


T = True
# region -> list of (id, name, danger, source key or None (use the defining question's source), features)
DEF = {
    "knee": [
        ("fracture_or_dislocation", "Possible broken bone or dislocated knee", T, None,
         [q("weight_bearing", T, 3, T), q("shape", T, 3, T), q("onset", "injury", 2), q("patella_tender", T, 2), q("fibula_tender", T, 1), q("ottawa_age", T, 1), q("bend", T, 1)]),
        ("septic_arthritis", "Possible joint infection", T, None,
         [q("fever", T, 3, T), q("redness", T, 2, T), q("swelling", "severe", 2), q("infection_risk", T, 1), q("inflammation", T, 1)]),
        ("deep_vein_thrombosis", "Possible blood clot in the leg", T, None, [q("calf", T, 3, T), q("colour_injury", T, 1), q("redness", T, 1)]),
        ("patellofemoral_pain", "Pain around the kneecap", False, "knee",
         [m("sit_to_stand", T, 2), m("seated_knee_straighten", T, 1), r("knee_front", T, 2), q("onset", "gradual", 1), q("mechanical", "clicks_painful", 1)]),
        ("meniscal_injury", "Possible cartilage injury in the knee", False, "knee",
         [q("mechanical", "locks", 3), m("seated_turn_in", T, 1), m("seated_turn_out", T, 1), q("onset", "injury", 1), q("swelling", "mild", 1)]),
        ("ligament_sprain", "Possible knee ligament sprain", False, "sprain",
         [q("mechanical", "gives_way", 3), q("onset", "injury", 2), q("swelling", "mild", 1), r("knee_inner", T, 1)]),
        ("quadriceps_patellar_tendinopathy", "Overloaded thigh or kneecap tendon", False, "knee",
         [m("seated_knee_straighten", T, 2), m("sit_to_stand", T, 1), r("knee_front", T, 1), q("onset", "gradual", 2), m("calf_raise", False, 1)]),
        ("knee_osteoarthritis", "Possible wear-related knee joint pain", False, "knee",
         [q("onset", "gradual", 2), m("sit_to_stand", T, 1), q("mechanical", "clicks_painful", 1), q("swelling", "mild", 1)]),
    ],
    "ankle": [
        ("fracture_or_dislocation", "Possible broken bone or dislocated ankle or foot", T, None,
         [q("weight_bearing", T, 3, T), q("malleolus_tender", T, 3, T), q("midfoot_tender", T, 2, T), q("shape", T, 2), q("crack", T, 2), q("onset", "injury", 1)]),
        ("nerve_or_blood_supply_problem", "Possible nerve or blood-supply problem in the foot", T, None,
         [q("colour", T, 3, T), q("numb", T, 3, T), q("swelling_bruising", T, 1)]),
        ("deep_vein_thrombosis", "Possible blood clot in the leg", T, None, [q("calf", T, 3, T), q("swelling_bruising", T, 1)]),
        ("joint_infection", "Possible joint infection", T, None,
         [q("fever", T, 3, T), q("diabetes", T, 1), q("swelling_bruising", T, 1), q("faint", T, 1)]),
        ("lateral_ankle_sprain", "Possible ankle sprain", False, "sprain",
         [q("onset", "injury", 2), q("swelling_bruising", T, 1), r("outer_ankle", T, 2), m("sole_in_against_hand", T, 1)]),
        ("achilles_tendon_pain", "Pain in the Achilles tendon or calf muscle", False, "ankle",
         [m("standing_calf_raise", T, 2), m("seated_calf_raise", T, 1), r("achilles", T, 2), q("onset", "gradual", 1)]),
        ("shin_or_front_ankle_pain", "Overloaded muscle at the front of the shin or ankle", False, "ankle",
         [m("heel_walk", T, 2), r("shin_front", T, 1), r("ankle_front", T, 1), q("onset", "gradual", 1)]),
        ("peroneal_tendon_strain", "Strain of the tendons on the outer side of the ankle", False, "ankle",
         [m("sole_out_against_hand", T, 2), r("outer_lower_leg", T, 1), r("outer_ankle", T, 1), q("onset", "injury", 1)]),
    ],
    "lumbar": [
        ("cauda_equina_syndrome", "Possible pressure on the nerves at the base of the spine", T, None,
         [q("bladder_bowel", T, 3, T), q("saddle", T, 3, T), q("both_legs", T, 2), q("leg_weakness", T, 2), q("sexual", T, 1)]),
        ("spinal_infection", "Possible infection in the spine", T, None,
         [q("fever", T, 3, T), q("sweats_appetite", T, 2), q("history_serious", T, 1), q("worsening", T, 1)]),
        ("spinal_tumour_or_cancer", "Possible serious cause such as a tumour", T, None,
         [q("weight_loss", T, 3, T), q("night", T, 2), q("history_serious", T, 2), q("lump", T, 1), q("sweats_appetite", T, 1)]),
        ("spinal_fracture", "Possible broken bone in the spine", T, None,
         [q("onset", "serious_accident", 3, T), q("worsening", T, 2), q("history_serious", T, 1)]),
        ("muscle_or_ligament_strain", "Strain of the muscles or ligaments of the lower back", False, "back",
         [r("low_back_centre", T, 1), r("low_back_side", T, 1), m("standing_side_bend", T, 2), q("onset", "sudden", 1)]),
        ("nerve_root_irritation", "Irritated nerve running into the leg (sciatica)", False, "back",
         [q("nerve", T, 2), r("buttock", T, 1), r("back_thigh", T, 2), q("cough", T, 1)]),
        ("facet_joint_or_stiffness", "Stiff or irritated joints of the lower back", False, "back",
         [m("standing_side_bend", T, 1), r("low_back_centre", T, 1), q("onset", "gradual", 2), q("night", False, 1)]),
        ("hip_or_groin_referral", "Pain coming from the hip or groin muscles", False, "back",
         [r("groin_front_hip", T, 2), m("seated_knee_lift", T, 2), r("outer_hip", T, 1), m("seated_leg_turn_out", T, 1)]),
    ],
    "neck": [
        ("neck_fracture_or_instability", "Possible broken bone or injury in the neck", T, None,
         [q("dangerous_mechanism", T, 3, T), q("limb_tingling", T, 2), q("cannot_turn", T, 2), q("age65", T, 1), q("onset", "injury", 1)]),
        ("meningitis", "Possible infection around the brain", T, None,
         [q("rash", T, 3, T), q("light", T, 3, T), q("fever", T, 2), q("headache", T, 1), q("confused", T, 1)]),
        ("cardiac_referral", "Possible referred pain from the heart", T, None,
         [q("chest", T, 3, T), q("breathing", T, 2, T), q("arm_signs", T, 1)]),
        ("neck_artery_tear_or_stroke", "Possible tear in a neck blood vessel, or a stroke", T, "neck",
         [q("dissection_signs", T, 3, T), q("confused", T, 3, T), q("headache", T, 2), q("onset", "sudden", 1)]),
        ("neck_muscle_strain", "Strain of the neck muscles", False, "neck",
         [m("side_tilt", T, 2), r("back", T, 2), q("onset", "gradual", 1), m("shoulder_shrug", T, 1)]),
        ("whiplash_sprain", "Possible neck sprain after an injury", False, "neck",
         [q("onset", "injury", 2), m("head_turn_toward", T, 1), r("back", T, 1), q("cannot_turn", T, 1)]),
        ("neck_nerve_irritation", "Irritated nerve in the neck", False, "neck",
         [q("arm_signs", T, 2), m("head_turn_away", T, 1), q("painkillers_failed", T, 1)]),
        ("neck_joint_wear", "Possible wear-related neck pain", False, "neck",
         [q("age65", T, 1), q("onset", "gradual", 2), m("resisted_head_back", T, 1), q("painkillers_failed", T, 1)]),
    ],
    "hip": [
        ("hip_fracture_or_dislocation", "Possible broken bone or dislocated hip", T, None,
         [q("weight_bearing", T, 3, T), q("numb_leg", T, 2), q("onset", "injury", 2)]),
        ("septic_hip", "Possible joint infection", T, None,
         [q("swollen_hot", T, 3, T), q("fever_unwell", T, 3, T), q("colour", T, 1)]),
        ("strangulated_hernia", "Possible hernia that is trapped", T, None,
         [q("lump_other", T, 3, T), q("lump_painful", T, 2, T), q("groin_lump", T, 1)]),
        ("testicular_torsion", "Possible twisted testicle", T, None,
         [q("testicle_severe", T, 3, T), q("testicle_sick", T, 2), q("testicle_lasting", T, 2), q("testicle_issue", T, 1)]),
        ("hip_osteoarthritis", "Possible wear-related hip joint pain", False, "hip",
         [q("morning_stiffness", T, 2), q("limits_activity", T, 1), q("onset", "gradual", 2), q("worsening", T, 1)]),
        ("gluteal_tendon_pain", "Pain from the tendons on the outer hip", False, "hip",
         [r("outer", T, 2), m("side_lying_leg_lift", T, 1), q("onset", "gradual", 1)]),
        ("groin_or_hip_flexor_strain", "Strain of the muscles at the front of the hip or inner thigh", False, "hip",
         [m("seated_knee_lift", T, 2), m("knee_squeeze", T, 1), r("front", T, 1), r("inner", T, 1)]),
        ("deep_buttock_muscle_pain", "Pain from the deep muscles of the buttock", False, "hip",
         [m("seated_leg_turn_out", T, 2), r("back", T, 2), m("seated_leg_turn_in", T, 1)]),
    ],
    "elbow": [
        ("elbow_fracture_or_dislocation", "Possible broken bone or dislocated elbow", T, None,
         [q("snap_shape", T, 3, T), q("move_after_injury", T, 2), q("onset", "injury", 2)]),
        ("septic_joint", "Possible joint infection", T, None, [q("swelling_fever", T, 3, T), q("inflammation", T, 1)]),
        ("cardiac_or_vessel_referral", "Possible referred pain from the heart or a blood vessel", T, None,
         [q("exertion_pain", T, 3, T), q("chest", T, 2, T), q("breathing", T, 1)]),
        ("nerve_or_blood_supply_problem", "Possible nerve or blood-supply problem in the arm", T, None,
         [q("numb_arm", T, 3, T), q("severe_move", T, 1)]),
        ("lateral_epicondylitis", "Overloaded tendons on the outer elbow (tennis elbow)", False, "elbow",
         [r("outer", T, 2), m("wrist_lift", T, 2), m("palm_down_turn", T, 1), q("onset", "gradual", 1)]),
        ("medial_epicondylitis", "Overloaded tendons on the inner elbow (golfer's elbow)", False, "elbow",
         [r("inner", T, 2), m("wrist_curl", T, 2), q("onset", "gradual", 1)]),
        ("elbow_muscle_strain", "Strain of the muscles that bend or straighten the elbow", False, "elbow",
         [m("elbow_curl", T, 2), m("elbow_straighten", T, 1), r("front", T, 1), r("back", T, 1)]),
        ("inflammatory_arthritis", "Possible inflammatory joint disease", False, "elbow",
         [q("both_elbows", T, 3), q("systemic", T, 1), q("weeks", T, 1)]),
    ],
    "wrist": [
        ("wrist_fracture", "Possible broken bone in the wrist or hand", T, None,
         [q("snap", T, 3, T), q("onset", "injury", 2), q("shape_colour", T, 2), q("cannot_move", T, 2), q("move_after_injury", T, 1)]),
        ("nerve_or_cord_problem", "Possible nerve injury or pressure on the spinal cord", T, None,
         [q("lost_feeling", T, 3, T), q("both_hands_clumsy", T, 2, T)]),
        ("septic_joint", "Possible joint infection", T, None, [q("swelling_fever", T, 3, T), q("lump_painful", T, 1), q("warm_swollen", T, 1)]),
        ("carpal_tunnel_syndrome", "Pressure on the nerve at the wrist (carpal tunnel)", False, "wrist",
         [q("tingling", T, 3), q("onset", "gradual", 1), q("diabetes", T, 1), m("thumb_to_little_finger", T, 1)]),
        ("wrist_sprain", "Possible wrist sprain", False, "wrist",
         [q("onset", "injury", 2), m("wrist_lift", T, 1), m("wrist_curl", T, 1)]),
        ("thumb_side_tendon_pain", "Overloaded tendons on the thumb side of the wrist", False, "wrist",
         [m("thumb_tip_bend", T, 2), m("thumb_to_little_finger", T, 1), q("onset", "gradual", 1)]),
        ("hand_tendon_strain", "Strain of the muscles and tendons of the hand", False, "wrist",
         [m("make_fist", T, 2), m("open_fingers", T, 1), q("weeks", T, 1)]),
        ("inflammatory_arthritis", "Possible inflammatory joint disease", False, "wrist",
         [q("both_hands_stiff", T, 3), q("warm_swollen", T, 1), q("systemic", T, 1), q("weeks", T, 1)]),
    ],
    "chest": [
        ("acute_coronary_syndrome", "Possible heart attack", T, None,
         [q("sudden_pressure", T, 3, T), q("spreads", T, 2, T), q("sweaty_sick", T, 2)]),
        ("angina", "Possible reduced blood flow to the heart", T, None,
         [q("comes_goes", T, 3, T), q("spreads", T, 1), q("sweaty_sick", T, 1)]),
        ("pulmonary_embolism", "Possible blood clot in the lung", T, None,
         [q("pe_signs", T, 3, T), q("breathing", T, 2, T), q("sweaty_sick", T, 1)]),
        ("aortic_dissection", "Possible tear in the main blood vessel", T, None, [q("tearing", T, 3, T)]),
        ("chest_infection", "Possible chest infection", T, None, [q("chest_infection", T, 3, T), q("breathing", T, 1)]),
        ("costochondritis", "Inflamed cartilage of the chest wall", False, "costo",
         [m("deep_breath_in", T, 2), m("arms_together", T, 1), q("persistent", T, 1), q("comes_goes", False, 1)]),
        ("chest_wall_muscle_strain", "Strain of the chest or rib muscles", False, "chest",
         [m("push_forward", T, 2), m("shoulders_down", T, 1), m("forced_breath_out", T, 1)]),
        ("pneumothorax", "Possible collapsed lung", T, "chest", [q("pneumothorax_signs", T, 3, T), q("breathing", T, 2, T), q("trauma", T, 1)]),
    ],
    "abdomen": [
        ("appendicitis", "Possible appendicitis", T, None,
         [q("moves_lower_right", T, 3, T), q("worse_suddenly", T, 1), q("sudden_severe", T, 1), q("diarrhoea_vomiting", T, 1)]),
        ("bowel_obstruction", "Possible blocked bowel", T, None,
         [q("blocked", T, 3, T), q("cannot_poo_fart", T, 2), q("vomit_blood", T, 1)]),
        ("gut_bleeding", "Possible bleeding in the gut", T, None,
         [q("blood", T, 3, T), q("vomit_blood", T, 2), q("bottom_blood", T, 2)]),
        ("peritonitis_or_perforation", "Possible serious abdominal emergency", T, None,
         [q("sudden_severe", T, 3, T), q("worse_suddenly", T, 2), q("sepsis_signs", T, 2)]),
        ("pregnancy_related_emergency", "Possible pregnancy-related emergency", T, None,
         [q("pregnant_or_bleeding", T, 3, T), q("vaginal_bleeding", T, 2), q("pregnant", T, 1)]),
        ("aortic_aneurysm", "Possible swollen or torn main blood vessel", T, "stomach",
         [q("aortic_signs", T, 3, T), q("sudden_severe", T, 2), q("worse_suddenly", T, 1)]),
        ("trapped_hernia", "Possible hernia that is trapped or painful", T, None, [q("lump_symptoms", T, 3, T), q("lump", T, 2), m("sit_up", T, 1)]),
        ("abdominal_wall_strain", "Strain of the tummy muscles", False, "stomach",
         [m("sit_up", T, 2), m("trunk_twist", T, 1), m("side_bend", T, 1), m("forceful_breath_out", T, 1)]),
    ],
    "calf": [
        ("calf_fracture_or_severe_injury", "Possible broken bone or severe injury", T, None,
         [q("cannot_bear_weight", T, 3, T), q("severe_after_injury", T, 2, T), q("onset", "injury", 2)]),
        ("deep_vein_thrombosis", "Possible blood clot in the leg", T, None, [q("dvt_signs", T, 3, T), q("sudden_hot_swollen", T, 3, T)]),
        ("cauda_equina_syndrome", "Possible pressure on the nerves at the base of the spine", T, None,
         [q("saddle_bladder", T, 3, T), q("leg_weakness_worse", T, 2)]),
        ("infection_or_tumour", "Possible infection or serious cause", T, None, [q("systemic", T, 3, T), q("history_serious", T, 2)]),
        ("calf_muscle_strain", "Strain of the calf muscle", False, "leg", [q("onset", "injury", 2), r("back", T, 2), m("toe_curl", T, 1)]),
        ("shin_splints", "Overloaded muscles at the front of the shin", False, "leg", [r("front", T, 2), q("onset", "gradual", 2), m("sole_in", T, 1)]),
        ("outer_leg_tendon_strain", "Strain of the tendons on the outer lower leg", False, "leg", [r("outer", T, 2), m("sole_out", T, 2)]),
        ("back_referred_leg_pain", "Leg pain coming from the lower back", False, "leg",
         [m("raise_knee_straight", T, 1), q("leg_weakness_worse", T, 1), r("back", T, 1)]),
    ],
    "forearm": [
        ("forearm_fracture", "Possible broken bone in the forearm", T, None,
         [q("snap_shape", T, 3, T), q("onset", "injury", 2), q("severe_move", T, 2)]),
        ("vessel_or_cardiac_referral", "Possible blood-vessel problem or referred pain", T, None,
         [q("exertion_pain", T, 3, T), q("chest", T, 2, T), q("breathing", T, 1)]),
        ("nerve_or_blood_supply_problem", "Possible nerve or blood-supply problem in the arm", T, None, [q("numb_arm", T, 3, T)]),
        ("septic_joint_or_soft_tissue", "Possible infection", T, None, [q("swelling_fever", T, 3, T), q("inflammation", T, 1)]),
        ("forearm_muscle_strain", "Strain of the forearm muscles", False, "elbow",
         [m("wrist_lift", T, 2), m("wrist_curl", T, 1), q("onset", "injury", 1)]),
        ("overuse_tendon_pain", "Overloaded forearm tendons", False, "elbow",
         [m("make_fist", T, 1), m("open_fingers", T, 1), q("onset", "gradual", 2), q("weeks", T, 1)]),
        ("forearm_rotation_strain", "Strain of the muscles that turn the forearm", False, "elbow",
         [m("palm_down_turn", T, 2), m("palm_up_turn", T, 2)]),
    ],
    "head": [
        ("sudden_severe_headache", "Possible bleeding around the brain", T, None,
         [q("sudden_severe", T, 3, T), q("seizure", T, 2), q("vision_loss", T, 1)]),
        ("stroke", "Possible stroke", T, None, [q("stroke_signs", T, 3, T), q("vision_loss", T, 2), q("drowsy_confused", T, 1)]),
        ("meningitis", "Possible infection around the brain", T, None,
         [q("fever_stiff_neck", T, 3, T), q("rash", T, 3, T), q("sick_vomiting", T, 1)]),
        ("head_injury_complication", "Possible serious effect of a head injury", T, None,
         [q("head_injury_3m", T, 3, T), q("inj_conscious", T, 3, T), q("inj_mechanism", T, 2), q("inj_skull", T, 2), q("inj_senses", T, 1), q("inj_behaviour", T, 1), q("inj_111", T, 1)]),
        ("giant_cell_arteritis", "Possible inflamed blood vessels in the head", T, None,
         [q("jaw_eating_scalp", T, 3, T), q("vision_problems", T, 2), q("vision_loss", T, 1)]),
        ("jaw_pain_from_the_heart", "Possible referred pain from the heart", T, None,
         [q("jaw_exertion", T, 3, T), q("chest", T, 2, T), q("breathing", T, 1, T)]),
        ("tension_type_headache", "Tension-type headache", False, "headache",
         [q("regular", T, 2), q("not_improving", T, 1), m("frown", T, 1), m("raise_brows", T, 1)]),
        ("jaw_joint_disorder", "Jaw joint pain (temporomandibular disorder)", False, "tmd",
         [q("jaw_locking", T, 2), q("clicking", T, 2), m("open_wide", T, 1), m("clench_teeth", T, 1), m("jaw_side_to_side", T, 1)]),
    ],
}


def main() -> None:
    ref = json.loads((ROOT / "server/data/conditions_shoulder.json").read_text(encoding="utf-8"))["featureKinds"]
    listed = {s if isinstance(s, str) else s["url"] for s in
              json.loads((ROOT / "shared/clinical_sources.json").read_text(encoding="utf-8"))["sources"]}
    for region, rows in DEF.items():
        bank = {x["questionId"]: x for x in merged(region)[0]["questions"]}
        subs = [s["id"] for s in json.loads((ROOT / f"mobile/src/regions/data/regions_{region}.json").read_text(encoding="utf-8"))["subRegions"]]
        conds = []
        for cid, name, danger, src, feats in rows:
            if src is None:
                first = next(f for f in feats if f.get("defining"))
                url = bank[first["q"]]["source"]
            else:
                url = S[src]
            assert url in listed, (region, cid, url)
            conds.append({"id": cid, "name": name, "danger": danger, "features": feats, "source": url, "label": LABEL, "provisional": PROV})
        kinds = dict(ref)
        kinds["q"] = f"A question id from shared/questions_{region}.json; expect is the answer value."
        kinds["movement"] = f"A movement id from shared/narrowing_{region}.json; expect true means the movement was positive."
        kinds["region"] = f"A sub-region of the {region} map (see subRegions); expect true means that region was tapped."
        doc = {"schemaVersion": 1, "contentVersion": f"{region}-conditions-1", "label": LABEL, "region": region, "subRegions": subs,
               "note": ("Demo only, not for real patients. Doctor-only content: this file stays on the server and is never bundled into the phone app. "
                        "Features and weights are engineering choices for a draft differential, not clinical measurements. " + PROV +
                        ": the condition list, the features and every weight were written by Person A while the doctor was unavailable "
                        "(see docs/provisional-until-doctor.md)."),
               "featureKinds": kinds, "conditions": conds}
        validate(doc, region)
        (ROOT / f"server/data/conditions_{region}.json").write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(region, len(conds), "conditions,", sum(c["danger"] for c in conds), "danger")


if __name__ == "__main__":
    main()
