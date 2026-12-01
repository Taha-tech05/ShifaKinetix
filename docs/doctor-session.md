# Doctor session: checklist and answer log

> Demo only, not for real patients. Everything named here is "draft, awaiting clinician review".
> **No doctor has seen any of it yet.** Where this page says "drafted as", Person A (Zaid) wrote that answer while the doctor was
> unavailable (team and supervisor agreement, 2026-11-25). The doctor may keep it, change it or remove it. When the doctor answers an item,
> write the doctor's name and the date **only in that item's row**, and only for items the doctor really reviewed.

## How to run the session (about 45 minutes)

1. Give the doctor this page and `docs/provisional-until-doctor.md` (the same items with the reasons, file by file).
2. Go down the table. For each row the doctor ticks one box: **Keep**, **Change** (write what) or **Remove**.
3. Record the answer in the "Doctor's answer" column. Leave the name and date empty for any row the doctor did not answer.
4. After the session, Zaid makes one small PR per changed row (the "PR that follows" column). A change to a question or a gate rule needs
   Zaid and Saud to approve; condition tables and wording do not change the gate.
5. Run `python scripts/build_review_log.py` after any change, then `cd server && pytest -q` and `python scripts/check_gate_parity.py`.

## The checklist (one sitting)

Tick Keep, Change or Remove in the last column. "Drafted as" is what the app does now.

| # | Item | Drafted as | PR that follows if changed | Doctor's answer (name and date only if answered) |
|---|---|---|---|---|
| 1 | Condition lists for the doctor's differential, 12 regions | 7 or 8 conditions per region; 3 to 7 are danger conditions (`server/data/conditions_<region>.json`) | One PR per region: edit `scripts/build_condition_tables.py`, rebuild | Keep / Change / Remove: |
| 2 | Weights (1 to 3) and which questions are "defining" | Engineering choice. Defining questions are only red-flag questions already in the gate | Same PR as row 1 | Keep / Change / Remove: |
| 3 | Non-muscle causes the differential must list (chest, abdomen, head and jaw, neck) | Heart attack, angina, lung clot, aortic tear, collapsed lung, appendicitis, blocked bowel, gut bleeding, aortic aneurysm, trapped hernia, stroke, meningitis, head injury, inflamed head arteries, heart-related jaw pain, torn neck blood vessel | Same PR as row 1 | Keep / Change / Remove: |
| 4 | 11 new red-flag questions and their care levels | Neck: hands clumsy or weak (URGENT), unsteady walking (URGENT), sudden neck pain with dizziness or double vision (EMERGENCY). Chest: pain after injury (URGENT), sudden sharp pain with breathlessness (EMERGENCY), swollen painful red leg (EMERGENCY). Abdomen: sudden severe pain with faintness or throbbing lump (EMERGENCY). Wrist: sore base of thumb after a fall (URGENT), swollen red finger held bent (URGENT). Head and jaw: jaw pain on effort (EMERGENCY). Calf and forearm: hard tight painful limb (EMERGENCY) | One PR per region: `scripts/add_provisional_flags.py` then the case builders. Zaid and Saud approve | Keep / Change / Remove: |
| 5 | Universal flags: cancer, HIV, TB or joint-disease history (2 points); weight loss (1); night pain (1); rapid worsening (1) | Added to the regions the audit found them missing in. Left out on purpose: night pain for chest, abdomen, head; history and weight loss where a `systemic` question exists | One PR, same script | Keep / Change / Remove: |
| 6 | Trauma, new nerve signs, cold limb, neck shape | Abdomen trauma (URGENT). Chest and abdomen: new weakness or numbness (URGENT), suddenly cold, pale or blue limb (EMERGENCY). Neck changed shape (URGENT) | Same PR as row 5 | Keep / Change / Remove: |
| 7 | Neck `cannot_turn` | Asks what the patient already noticed and says "do not try it now". Still URGENT | One PR on `questions_neck.json` | (a) keep / (b) remove / (c) self-test with sign-off: |
| 8 | Calf "A&E straight away" items | Severe pain after injury, cannot put weight on the leg, sudden hot swollen calf: EMERGENCY. DVT signs stay URGENT | One PR on `gate_rules_calf.json` | Keep / Change / Remove: |
| 9 | Pain-score cutoffs (8 and 6) and the hip rule "pain 8 or more after injury" | Numbers and levels unchanged, marked "software policy, no cited source" | One PR on the four `gate_rules_*.json` files | Replace with: |
| 10 | "4 steps" in the knee and ankle weight-bearing questions; "GP or 111 urgently" items at 2 points | Kept (Ottawa rules define 4 steps). Points kept | One PR if changed | Keep / Change: |
| 11 | Self-performed movements | No straight leg raise. Back arch, bridge and side-lying leg lift stay out of the patient flow | One PR on the narrowing files | Keep / Allow with a note: |
| 12 | Neck, chest, abdomen and head or jaw: no self-performed movements | 25 bank questions are asked as "Have you noticed ..."; the original wording is kept in `sourceWording` | One PR: `scripts/region_bank_text_more.py` | Keep / Restore original: |
| 13 | Weakness question after a movement | Normal, Pain, Weak, Could not do it, Not sure; "Not sure" is unknown | One PR | Keep / Change: |
| 14 | Numbness or tingling during a movement | No new gate input. The fixed safety note already says to stop | A new gate input and rule (frozen core, a separate round) | Keep / Add an input at level: |
| 15 | Structure-type weights and question sets for the phone banks | Weights copied from the shoulder table | One PR: `scripts/build_region_banks.py` | Keep / Change: |
| 16 | Pain-zone lists, the "It spreads or travels" and "Somewhere else" wording, and the safety-note wording | As in `shared/pain_zones_*.json` and the movement files | One PR per file | Keep / Change: |
| 17 | Switching region starts a new intake and asks the universal questions again | As agreed by the team | None unless changed | Keep / Change: |
| 18 | Free text on red-flag questions | Off (dev flag only) | None unless changed | Keep off / Allow: |
| 19 | Levels: SOON at 2 points, URGENT at 4, and the 36,500-day duration cap | As in `docs/gate-contract.md` | Gate contract and both evaluators | Confirm: |
| 20 | Knee questions `numb_injury` and `colour_injury`; calf second source (Plymouth leaflet) | As in the knee and calf banks | One PR | Keep / Change: |
| 21 | Shoulder flags and the shoulder-tip pain question | **Not drafted.** The shoulder is the live region: a new question changes the phone flow and its Urdu text | Needs Taha, then one PR | Add / Not needed: |
| 22 | Urdu and Roman Urdu wording | Machine-written. Needs a native speaker, not the doctor | Strings in `shared/` and `mobile/src/i18n/` | Native speaker's name and date: |
| 23 | D11: an unfinished assessment with a red flag (`docs/pending.md` sections 6 and 7b). (a) Should a doctor be told? If yes, how and how soon? (b) How long is an unfinished record kept before it expires? | **Not drafted.** No answer and no time limit has been chosen. The phone uploads on its own only at the end of an assessment, though typed-answer matching and chat can create a server record earlier. No expiry was found for these records. Earlier upload is a proposal, not agreed (section 7b) | Part of the earlier-upload work (S-F), after all three owners agree the design | (a) Tell / Do not tell: (b) Keep for: |
| 24 | Chest-pressure question in the chest and abdomen regions (ZD-2) | Both ask "Do you have chest pressure or tightness now?"; Yes is an EMERGENCY. In the chest region, sore chest-wall muscles could be described as tightness | One PR on the chest and abdomen files. Zaid and Saud approve | Keep / Change wording or level / Remove: |
| 25 | Safety questions that name conditions, injuries or painkillers (ZD-6) | 17 question or clarification strings use words the patient-text filter blocks elsewhere (for example cancer, HIV, TB, "injured", paracetamol, ibuprofen). They are fixed bank wording and are shown word for word, on the screen and in chat. Listed in `server/tests/test_chat_question_wording.py` | One PR per bank that changes | Keep / Reword: |
| 26 | Neck, chest and abdomen structure-type questions cannot lead to a muscle result (ZD-6) | Neck (3 questions) ends as "nerve or neck" or unclear; chest (3) and abdomen (2) end as "bone" or unclear, whatever the answers. In the abdomen one "Not sure" always gives unclear. No question or weight was added | One PR: `scripts/build_region_banks.py` with sourced questions | Keep for the demo / Add (questions and source): |
| 27 | Wording of the chest danger question, and questions without an outside source (ZD-4) | Yes is an EMERGENCY everywhere. Shoulder, knee, chest and abdomen ask about "pressure or tightness" (no word "pain"); seven regions ask about "pain, pressure or tightness"; elbow and forearm about "pressure, heaviness or squeezing". 27 weight-loss, cancer-history, night-pain and getting-worse questions cite only our provisional list. Table: `docs/review/universal-screening.md` | One PR per bank (Zaid and Saud; the shoulder files are frozen) | One wording (which?) / Keep; sources: |
| 28 | A pain trace into another body region (ZD-S7) | That region's own red-flag questions are never asked. Provisional for the demo (Zaid, 2026-11-30, with conditions): fixed words telling the patient to see a doctor, with no change of care level; the flag does not reach a doctor yet. Chest pressure and breathing are asked in every region. Details: `docs/review/zd-s7-trace-other-regions.md` | A gate-flow change (frozen core, a separate round) | Is a warning enough? / Ask which questions: |

## After the session

- Every changed row becomes one small PR. Tell Zaid which rows changed and he does them in this order: danger questions and rules first
  (rows 4 to 9, 14), then condition tables (rows 1 to 3), then wording (rows 12, 15, 16, 20).
- A row the doctor kept stays "draft, awaiting clinician review" until a named clinician has reviewed it. Only then may the review
  status in `docs/clinician-review/` and the region registry be changed, and only by Zaid, who records the name and date.
- Update `docs/pending.md` and `docs/provisional-until-doctor.md` in the same PR as each change.

## Where the source for each row lives

`docs/provisional-until-doctor.md` (reasons), `docs/open-points-for-doctor.md` (the original questions), `docs/review/region-audit-2026-11.md`
(the audit), `docs/clinician-review/` (one file per region with every question, rule and source) and `scripts/build_review_log.py`.
