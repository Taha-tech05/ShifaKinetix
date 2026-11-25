# Mode B movement zones (knee, ankle, lumbar)

Updated after Saud chose option 2: one source for "where a muscle hurts" (`shared/muscle_pain_zones.json`), one closed zone list per region.

Draft by Person A, awaiting clinician review. Nothing here is doctor-validated. No change to `src/gate`, the gate rules or the frozen answer format.

## What was added

In `shared/narrowing_knee.json`, `narrowing_ankle.json` and `narrowing_lumbar.json` (all existing data is unchanged; `scripts/add_movement_zones.py` regenerates the new fields):

| Field | Where | Meaning |
| --- | --- | --- |
| `painZones` | each movement | The 4 to 6 zone chips offered after "Pain": `{id, label, source}`. Ids look like `knee.front_thigh`. Knee and lumbar movements include `<region>.spreads` ("It spreads or travels ..."), so a pain that travels can be recorded. The last one is always `<region>.elsewhere`. |
| `pain_zones_<region>.json` (new, `shared/`) | one per region | The closed list of every zone id the region can offer (`id`, `label`, `source`), same shape as `pain_zones_shoulder.json`. The server drops any id not in it. `maxZones` is 6 (the shoulder's is 5) because a knee movement offers up to 6 chips. |
| `regions` in `muscle_pain_zones.json` (new) | one section per region | Which muscle hurts where: `muscles: {muscleId: [zone ids]}`, with a `zoneList` pointer and a source. Replaces the earlier per-movement `expectedZones`, which are removed from the narrowing files. Never contains `spreads` or `elsewhere`. The shoulder's top-level `muscles` is untouched (still empty). |
| `selfPerform` | each movement | `proposal` (`safe_seated`, `safe_with_support` or `doctor_to_confirm`), the `safetyNote` text to show, and the `reason`. |
| `subRegions` | each zone in `painZones` and in `pain_zones_<region>.json` (Z3b) | The ids of the sub-regions of that region's own map (`mobile/src/regions/data/regions_<region>.json`) that the zone points at. For knee, ankle and lumbar it is the zone id without its prefix (`knee.front_thigh` gives `["front_thigh"]`). The chips `spreads`, `elsewhere` and the `slr_*` zones are not body areas and have no `subRegions`. Zone ids are unchanged. `server/tests/test_pain_zone_subregions.py` checks every id against the map, both ways. |
| `nerveTests[].painZones` and `selfPerform` | lumbar straight leg raise | Zones `slr_low_back`, `slr_back_thigh`, `slr_below_knee`, `slr_foot`, `slr_spreads`, `slr_elsewhere` (ids are `lumbar.slr_...`). Proposal `doctor_to_confirm`. |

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

The 3D model has a body-pointing map for the shoulder only. Until sub-region maps exist for the knee, ankle and lumbar, these zones are chips only: the patient taps a chip, not the body (Taha's check of the zone ids against the model, #40).

## Sources and compatibility

Every zone and every muscle's typical zones carries the source `unsourced, doctor to confirm`. We found no free per-muscle pain-location source (Travell and Simons is not free; the same gap as the empty `referralZone` fields). When the doctor, or an MMT or EMG paper, confirms a zone, replace that source text with the citation.

The narrowing-file fields are optional, and the scorer reads only `muscle_pain_zones.json` and the zone lists. Before the single-source change, no code read the region narrowing files today (the Python and mobile loaders read only the shoulder, bank and config files), and `scripts/check_gate_parity.py` reads only the gate files, so they were ignored. `server/tests/test_movement_zones.py` also checks that removing every new field gives back the original file, that every offered zone is in the closed list with the same label, that every muscle in `regions` exists in its narrowing file, and that the bonus cap stays below `clusterMargin`.

Saud's agreement (PR #29 thread): `muscle_pain_zones.json` is the single source, one section per region; region-prefixed ids for the new regions, the shoulder keeps its ids; `painZonesState` gets a third value `not_asked`, which works exactly like `unknown` (scores nothing, never lowers a muscle). Step 0.02 and cap 0.05 stay. Saud updates the scorer to load a closed list per region after Zaid and Taha agree the ids.

## Questions for the doctor

1. **Weakness and inability in the first question.** Taha says yes, doctor decides. The reports record pain, weak and unable-to-perform. Should the first question after a movement be "How did it feel? Pain / Weak / Couldn't do it / Normal / Not sure" instead of only Pain / No pain / Not sure? The app on `develop` already shows "No pain / Pain / Weak / Could not do it" in its movement flow, so this is about keeping it for the knee, ankle and lumbar movements. The zone question would then follow "Pain" or "Weak".
2. **Numbness or tingling during a movement.** Taha's suggestion for the doctor: record it as a structured neurological fact and let the gate's existing care levels decide. It is not an automatic emergency, because the straight leg raise can reproduce tingling as a neural-tension sign. Emergency stays for the combinations already in the red-flag intake (progressive weakness, saddle numbness, bladder or bowel changes). Open points for the doctor: what care level a movement-time numbness answer should give on its own (for example 2 points, like the other "see a doctor soon" signs, or more), and how a "Not sure" answer is handled (it must never count as "no"). Anything that touches the gate is a gate change: a new answer type and rule, written in both evaluators with parity, needing Person A, Person C (Saud) and the doctor. Until agreed, the safety note only tells the patient to stop.
3. **Which movements are safe to self-perform.**
   - Seated or lying, light load (`safe_seated`): seated knee straighten, seated heel pull, seated turn in and out, seated calf raise, sole out and in, toe curl, seated knee lift, side-lying leg lift, seated leg turn out.
   - Standing, needs a wall or chair (`safe_with_support`): sit to stand, calf raise, heel walk, standing calf raise, standing side bend. For the weight-bearing knee and ankle movements, a SAFE gate result already rules out "cannot put weight on the leg" and severe pain after an injury; the doctor should confirm that is enough.
   - Needs the doctor (`doctor_to_confirm`): lumbar standing back arch (spinal extension) and bridge (loaded spine), and any self-performed straight leg raise. The app does not run the straight leg raise today; it is an examiner's test.
4. **Safety note wording.** Is "Stop if pain is sharp or severe, or if you feel numbness or tingling" the right wording, and is "Hold a wall or a sturdy chair so you cannot fall" enough for the standing movements?
5. **Zones.** Is "It spreads or travels down the leg" the right wording for a pain that travels? Is "Somewhere else" the right last chip, and are the lumbar zones (low back in the middle, low back on the painful side, buttock, outer hip, groin or front of the hip, front and back of the thigh, below the knee, foot) the right set for the doctor's own questions?

## Format and version

The zone answer, `source`, `rawText` and the weakness answer (if approved) are one format change, agreed in one round by Person A, B and C, with a contract version bump. Until then the new fields stay in the narrowing files only.

## For Taha

- Zone ids are in `shared/pain_zones_<region>.json` (please check them against the 3D model, as you do for the shoulder list).
- Read `painZones` per movement for the chips and `selfPerform.safetyNote` for the note. Both are draft.
- The ids are placeholders until the clinician has seen them.
- The answer format for a zone answer ("which zones") is not agreed. Please do not store it in the frozen answer format yet; hold it in the UI until Zaid, Taha and Saud agree one format together with `source` and `rawText`.
