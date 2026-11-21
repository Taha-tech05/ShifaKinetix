# Mode B movement zones (knee, ankle, lumbar)

Draft by Person A, awaiting clinician review. Nothing here is doctor-validated. No change to `src/gate`, the gate rules or the frozen answer format.

## What was added

In `shared/narrowing_knee.json`, `narrowing_ankle.json` and `narrowing_lumbar.json` (all existing data is unchanged; `scripts/add_movement_zones.py` regenerates the new fields):

| Field | Where | Meaning |
| --- | --- | --- |
| `painZones` | each movement | The 4 to 6 zone chips offered after "Pain": `{id, label}`. Ids look like `knee.front_thigh`. The last one is always `<region>.elsewhere`. |
| `expectedZones` | each muscle, in each movement's `profile` entry | Zone ids where that muscle is expected to hurt in that movement. Empty when the movement does not expect pain. Always a subset of that movement's `painZones`. |
| `selfPerform` | each movement | `proposal` (`safe_seated`, `safe_with_support` or `doctor_to_confirm`), the `safetyNote` text to show, and the `reason`. |
| `nerveTests[].painZones` and `selfPerform` | lumbar straight leg raise | Zones `slr_low_back`, `slr_buttock`, `slr_back_thigh`, `slr_below_knee`, `slr_foot`, `slr_elsewhere`. Proposal `doctor_to_confirm`. |

Rules for the app (from Taha's request and `CLAUDE.md`):

- Zones are asked only after "Pain". Multi-select, plus Not sure.
- Not sure means `unknown`, never "no". Skipping zones never counts as "no pain there".
- The zone answer never decides safety. It only feeds the ranking, which only the doctor sees.
- The safety note is fixed text, never rewritten by an AI. It always starts with "Move only as far as comfortable. Stop if pain is sharp or severe".

## Zone counts

| Region | Movements | Zones per movement |
| --- | --- | --- |
| Knee | 6 | 4 to 5 |
| Ankle | 6 | 4 to 6 |
| Lumbar | 6 | 4 to 6 (SLR: 6) |

## Where the content is weakest

There is no published source for where a muscle hurts (the same gap as the empty `referralZone` fields). The zones and expected zones are textbook-anatomy proposals. The doctor should check each movement's zone list and each muscle's expected zones.

## Questions for the doctor

1. **Weakness and inability in the first question.** The reports record pain, weak and unable-to-perform. Should the first question after a movement be "How did it feel? Pain / Weak / Couldn't do it / Normal / Not sure" instead of only Pain / No pain / Not sure? Note: the app on `develop` already shows "No pain / Pain / Weak / Could not do it" in its movement flow, so this is a question about keeping it for the knee, ankle and lumbar movements.
2. **Numbness or tingling during a movement.** Should it be a direct red-flag trigger? If yes, it must go through the gate (a new gate rule and a gate change, needing Person A and Person C), not a UI path. Until agreed, the safety note only tells the patient to stop.
3. **Which movements are safe to self-perform.**
   - Seated or lying, light load (`safe_seated`): seated knee straighten, seated heel pull, seated turn in and out, seated calf raise, sole out and in, toe curl, seated knee lift, side-lying leg lift, seated leg turn out.
   - Standing, needs a wall or chair (`safe_with_support`): sit to stand, calf raise, heel walk, standing calf raise, standing side bend. For the weight-bearing knee and ankle movements, a SAFE gate result already rules out "cannot put weight on the leg" and severe pain after an injury; the doctor should confirm that is enough.
   - Needs the doctor (`doctor_to_confirm`): lumbar standing back arch (spinal extension) and bridge (loaded spine), and any self-performed straight leg raise. The app does not run the straight leg raise today; it is an examiner's test.
4. **Safety note wording.** Is "Stop if pain is sharp or severe, or if you feel numbness or tingling" the right wording, and is "Hold a wall or a sturdy chair so you cannot fall" enough for the standing movements?
5. **Zones.** Is "Somewhere else" the right last chip, and are the lumbar zones (low back in the middle, low back on the painful side, buttock, outer hip, groin or front of the hip, front and back of the thigh, below the knee, foot) the right set for the doctor's own questions?

## For Taha

- Read `painZones` per movement for the chips and `selfPerform.safetyNote` for the note. Both are draft.
- The ids are placeholders until the clinician has seen them.
- The answer format for a zone answer ("which zones") is not agreed. Please do not store it in the frozen answer format yet; hold it in the UI until Zaid, Taha and Saud agree one format together with `source` and `rawText`.
