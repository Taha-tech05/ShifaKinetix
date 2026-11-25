# Open points for the doctor (from the region audit)

Written for: the clinician who will review the region banks, and Zaid, Saud and Taha who prepare that session.

Draft, awaiting clinician review. Demo only, not for real patients. Nothing here is approved or validated. These are the points from the audit in PR #43 that need a medical decision, or a decision by Zaid and Saud (A and C), so they are not changed in code yet. Where a number is a software choice, it is listed as "software policy".

## 1. Neck: `cannot_turn` as a self-test

- Question `cannot_turn` asks, after an injury, whether the person can turn the head halfway each way. Rule `H_ccr_rotation` gives URGENT if not (`shared/questions_neck.json`, `shared/gate_rules_neck.json`).
- The audit says self-rotating the neck after an injury is not a safe self-test: the Canadian C-spine rule uses rotation only for low-risk patients. Our adaptation note already says "not validated as self-assessment".
- Options: (a) remove the question and rule; (b) replace it with a question that does not ask the patient to move; (c) keep it only with doctor sign-off. Removing it is a gate change: it needs Zaid and Saud, with parity in both evaluators. **Ask the doctor which option.**

## 2. Pain score cutoffs (8 and 6) are not in any cited source

NHS pages say "severe"; they give no number. These numbers are software policy:

| Rule | Where | Effect |
|---|---|---|
| `P_pain_very_bad` (8 to 10) | shoulder, knee, lumbar, ankle, hip | 2 points |
| `P_pain_moderate` (6 or 7) | shoulder, knee, lumbar, ankle, hip | 1 point |
| `E_severe_after_injury` (8 or more, after an injury) | hip (`shared/gate_rules_hip.json`) | **EMERGENCY** |

The hip rule is the one to look at first, because a number we chose can send someone to A&E. It is left as it is (lowering a level is the less cautious direction). **Ask the doctor:** what should replace the number (for example inability to bear weight, deformity), or should the hip rule drop to URGENT?

## 3. "4 steps" in the knee and ankle weight-bearing questions

The Ottawa rules mention walking 4 steps, but the abstracts we cite (PubMed 1995 and 1992) do not contain the number. A source for "4" is needed, or the wording should say "take steps". **Ask the doctor or find the full paper.**

## 4. Severity levels that differ between sources and rules

- Leicestershire calf leaflet says A&E straight away for sudden calf swelling, redness and heat, severe pain after an injury, and unable to put weight on the leg. Our calf rules give URGENT; the project convention maps A&E lists to URGENT.
- The same leaflets put some A&E-only items (bladder or bowel change, severe leg weakness) at EMERGENCY. Not treated alike.
- "Contact your GP or call 111 urgently" items (cancer, HIV, TB, inflammatory arthritis, feeling unwell, worsening leg weakness) get 2 points (SOON), not URGENT.
- **Ask the doctor** which level each should have.

## 5. Calf source

NHS has no calf pain page (checked: `nhs.uk/symptoms/calf-pain/`, `leg-pain/` and `pulled-calf-muscle/` all return 404). The calf bank cites the Leicestershire trust leaflet and the NHS DVT page.

A second official source found: Plymouth Hospitals NHS Trust, "Calf muscle tears and strains" (`https://www.plymouthhospitals.nhs.uk/display-pil/pil-calf-muscle-tears-and-strains-6064`). It lists DVT signs and says to call 999 or attend the Emergency Department for chest pain or breathlessness with DVT symptoms. It does not cover compartment syndrome. Not added to the `source` field yet because the field holds one URL (finding 2 in `docs/source-verification.md`); needs Saud to confirm a list is accepted.

## 6. Missing dangers (from the audit, check 4)

Neck: myelopathy, dissection warning signs (only confusion and slurred speech). Chest: pneumothorax, a trauma question, leg signs for pulmonary embolism. Abdomen: aortic aneurysm. Wrist: scaphoid, tendon-sheath infection. Head and jaw: jaw pain on exertion. Calf and forearm: compartment syndrome (partial).

Each needs an official source, a question wording and a care level. Zaid does not write these without a source and the doctor.

## 7. Universal flags missing from some regions (audit, check 3)

Night or rest pain (all regions except lumbar), weight loss and cancer history (knee, ankle, neck, hip, chest, abdomen, head), rapid progression, trauma (chest, abdomen), new neurological signs, swelling or deformity. Whether each applies to each region is the doctor's decision. Proposed to implement as one shared block, to be agreed with Saud.

## 8. Software policy numbers

Points (1 or 2), the SOON threshold (2 points) and the URGENT threshold (4 points), and the duration cap of 36,500 days are software choices, not clinical measurements. List them in the doctor session.

## 9. Pain-zone map (Z3b, knee, ankle, lumbar)

The zones now point at places on the 3D body (`subRegions`). Three of the seven questions in `docs/review/region-subregion-ids-for-zaid.md` need the doctor; none changes a gate rule or a zone id:

- **Knee, "Ankle or heel" zone.** The knee map holds no heel structure, so choosing it highlights nothing. Keep the zone for the knee, drop it, or send it to the lower end of the calf muscles?
- **Lower back, left or right.** The lower back is one midline region, so "low back on the painful side" and "outer hip" cannot say which side. Does the doctor need the side? If yes, the zone ids need left and right versions (a change to the zone files and to the answer format, needing A, B and C).
- **Which structure belongs to which zone** for knee, ankle and lumbar (muscles from `shared/muscle_pain_zones.json`, bones and ligaments by textbook name rules). The lists are in `docs/region-maps-report.md`. Doctor to confirm.

