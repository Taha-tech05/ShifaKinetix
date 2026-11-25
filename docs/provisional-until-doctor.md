# Provisional choices, until the doctor reviews

> Demo only, not for real patients. Everything here is "draft, awaiting clinician review".
> The doctor could not review before the submission deadline. By agreement of the team and the supervisor (2026-11-25), Zaid wrote these
> choices from the published sources and his own understanding. **No doctor has seen any of them.** When the doctor is free, go through
> this list top to bottom and change what is needed. Add a line here for every new provisional choice, in the same PR.

## How to read a row
Each row names the file, what was decided, why, and the cautious default that was used. "Doctor to confirm" means a doctor may change it.

| # | Area | File | What was decided (provisional) | Why this default | Added in |
|---|---|---|---|---|---|
| 1 | Condition tables, all 12 regions except the shoulder | `server/data/conditions_<region>.json`, built by `scripts/build_condition_tables.py` | The list of 7 or 8 conditions per region. Danger conditions: knee 3, ankle 4, lower back 4 (cauda equina, spinal infection, tumour or cancer, spinal fracture), neck 4, hip 4, elbow 4, wrist 3, chest 5, abdomen 6, calf 4, forearm 4, head 6. The rest are common musculoskeletal causes. | Danger conditions follow each region's red-flag bank, so each has a defining question that already fires the gate. Ordinary conditions are the common causes on the NHS page for that region. For chest, abdomen and head the non-muscle causes are included (heart, lung, bowel, stroke, meningitis, head injury). | Z4 |
| 2 | Condition tables | same | Every feature weight (1 to 3) and which questions are `defining`. | Engineering choice, not a measurement. Defining features are only red-flag questions already in the gate. | Z4 |
| 3 | Condition tables | same | Which movement and which map area count for each condition (for example `knee_front` for kneecap pain, `outer` for tennis elbow). | Taken from where the sources place each problem. **Check first:** the body-side meaning of `inner` and `outer` for the elbow and wrist maps, and which wrist area is the thumb side. | Z4 |
| 6 | Missing red flags (D1) | `shared/questions_<region>.json` and `gate_rules_<region>.json`, added by `scripts/add_provisional_flags.py` (each marked `provisional`) | 11 new hard-stop questions. **Neck:** both hands clumsy or weak (URGENT), unsteady walking or weak or stiff legs (URGENT), sudden severe neck pain with dizziness, double vision or a drooping eyelid or face (EMERGENCY). **Chest:** pain after a blow, fall or accident (URGENT), sudden sharp pain with sudden breathlessness (EMERGENCY), one swollen, painful or red leg (EMERGENCY). **Abdomen:** sudden severe tummy or back pain with feeling faint or a throbbing lump (EMERGENCY). **Wrist:** base of thumb very sore after a fall (URGENT), swollen red finger held bent that hurts to straighten (URGENT). **Head and jaw:** jaw pain with effort that eases with rest (EMERGENCY). **Calf and forearm:** hard, tight, very painful limb that hurts much more on moving the foot, toes, fingers or wrist (EMERGENCY). | All raise care only. Anything that could be a stroke, heart, lung or blood-vessel emergency is EMERGENCY. Bone and infection signs are URGENT. "Not sure" asks the fixed clarification, never safe. Content versions of the 7 regions went from `-1` to `-2`. Wording is mine; no published page in the source list states the neck, chest-trauma, abdomen, wrist and compartment signs, so their source is this file. | D1 |
| 7 | Missing red flag (D1), **not done** | shoulder bank | The shoulder-tip pain mimic question (a tummy or lung cause of shoulder-tip pain). | Left out on purpose: the shoulder is the live region, so a new question changes the real phone flow and its Urdu text. Needs Taha. | D1 |
| 4 | Question banks | `shared/structure_type_bank_{knee,ankle,lumbar}.json` | The signed weights per answer. | Copied from the shoulder table, which was itself a placeholder. | Z5 |
| 5 | Urdu and Roman Urdu | all `ur` and `roman` strings written by Person A | Wording. | Machine-written. Needs a native speaker. | Z3, Z5, Z8 |

## Rules used for every provisional choice
- Danger conditions are always kept. A danger condition is shown to the doctor first when its defining feature is present.
- An unknown answer is never treated as "no".
- Nothing here is called approved or validated. No doctor's name is recorded.
- Only sources already in `shared/clinical_sources.json` are used.
