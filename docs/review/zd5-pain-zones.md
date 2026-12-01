# Pain zones and body areas (ZD-5)

Draft, awaiting clinician review. Demo only, not for real patients.

**State: the choices are approved by Zaid (2026-11-30): add `ankle.spreads` (A, needs Saud for the id); hide the chip for the shoulder until Saud agrees an id (B). Question 5 is not reviewed and no phone check was done. The question 5 map changes below are made (branch `feature/A-zd5-zone-maps`). `ankle.spreads` and the shoulder ids are added (see "IDs added"); the shoulder phone change is NOT done.** Checked by reading the
code and files on `develop` (`93cd609`) with the ZD-MAP branch on top; not run on a phone.

## 1. "It spreads or travels" is dropped for the ankle and the shoulder

- When pointing on the body, the phone offers "It spreads or travels" after a spot, whatever the region
  (`mobile/src/app/report/movement.tsx`).
- `locationFields` (`mobile/src/movement/painZones.ts`) saves it as `<region>.spreads` and then removes every id that is not on
  the region's closed list.
- `pain_zones_knee.json` and `pain_zones_lumbar.json` have a `spreads` id. **The ankle and shoulder lists have none.**
- So for an ankle or shoulder movement the picked zones are saved as "answered" and the "spreads" tap is **silently lost**. If
  nothing else is left, the location is "unknown". A doctor cannot see that the patient said the pain travels.
- It never reaches the gate and changes no safety result.

| Choice | Change | Needs |
|---|---|---|
| A (proposed for the ankle) | Add `ankle.spreads` to the ankle zone list and offer it on the ankle movements, as for knee and lower back; it is never a muscle's typical zone | `scripts/add_movement_zones.py` and the generated files; server and phone tests; Saud for the id |
| B | Hide the chip where the list has no `spreads` id | Phone change (Taha) |

**Shoulder:** its ids have no region prefix and a server test requires them to have no dot, while the phone builds
`shoulder.spreads`. Adding an id needs Saud to agree its form. Until then B is the honest choice for the shoulder.

## 2. The seven questions (`region-subregion-ids-for-zaid.md`)

| # | Question | Proposed answer for the demo | Still open |
|---|---|---|---|
| 1 | `knee.ankle_heel` holds no structure (checked: 0) | Keep it: the calf raise offers it as a place to report pain. It highlights nothing. Do not attach calf structures to it without a source | Doctor: is the zone wanted for the knee? |
| 2 | One body area has two ids (calf, front and back of thigh) | Intended: ids belong to the chosen region. No change | none |
| 3 | The lower back has no left or right | No new ids for the demo: it is a midline region and a change would touch the zone files and saved answers. A known limit | Doctor: is the side needed? |
| 4 | Thin zones (checked: `lumbar.back_thigh` 2 structures, `groin_front_hip` 4, `front_thigh` 4) | Keep: they work for pointing and highlight little | none |
| 5 | Which structure belongs to which zone | **Not reviewed.** No answer is given without reading the lists in `docs/region-maps-report.md` | Zaid |
| 6 | Zone box positions and sizes | Software policy, to confirm. **Not checked on a phone** | Phone check |
| 7 | Misspelled or cut-off model names | Keep them so they match the mesh names | Urdu and Roman Urdu labels: native speaker (ZD-8) |

## 3. Unchanged

The shoulder muscle-to-zone section stays empty until a doctor fills it. Zones for the other nine regions (Z6) stay not planned
while DEC-1 is "no".

## Approval

- [x] Zaid approves the proposed answers to questions 1 to 4, 6 and 7 and the choices in section 1 (2026-11-30). For question 6 this accepts that it is unchecked, not that the boxes are right
- [x] Saud agrees the ids: `ankle.spreads`, and `spreads` and `elsewhere` for the shoulder (Saud's message to Zaid, 2026-11-30; not recorded on GitHub)
- [x] Taha agrees the shoulder ids and the `formats.md` note (frozen file) (Taha's message to Zaid, received 2026-12-01; not recorded on GitHub)
- [x] Question 5 reviewed by Zaid from two short lists (2026-11-30 and 2026-12-01). A grouped review, not entry by entry

## Question 5: short list (Zaid's answers, 2026-11-30; the rest of question 5 is NOT reviewed)

Compared by script: the 31 muscles of `shared/muscle_pain_zones.json` (knee 12, ankle 10, lower back 9) have the same zones in the
maps. That shows the two files agree, **not** that the placements are right: the file itself is unsourced, for a doctor. Bones,
ligaments and other structures are placed by name rules (`mobile/scripts/region-defs.mjs`); these stand out:

| # | Map entry | Why it stands out | Zaid's answer |
|---|---|---|---|
| 1 | Ankle: `plantaris_muscle` -> `sole_of_foot` | The rule `/plantar/` for ligaments under the foot also matches "plantaris". The calf map has the same meshes at the back of the calf | **Keep** (the script had marked it as a likely name-rule mistake) |
| 2 | Lower back: `nucleus_pulposus` (46 meshes) -> `low_back_centre`, `buttock` | It shares one rule with the sacrospinous ligament. The lumbar discs are in `low_back_centre` only. Which levels the 46 meshes cover was not checked | **Centre only** |
| 3 | Knee: `tibia` -> calf, inner and outer knee | Not in `knee_front` | **Add `knee_front`** |
| 4 | Knee: `femur` -> the four thigh zones | In none of the knee zones, although it forms part of the knee | **Add the knee areas:** read as `knee_front`, `knee_back`, `knee_inner`, `knee_outer`, keeping the thigh areas |
| 5 | Ankle: `flexor_hallucis_longus` -> arch, inner lower leg, under the toes | Unlike `flexor_digitorum_longus`, not `sole_of_foot` or `inner_ankle`. This comes from the muscle file | **Add:** read as `sole_of_foot` and `inner_ankle` |

Not covered: every other ligament, capsule and small bone entry was not judged one by one; nothing was looked at on the 3D body.

These are demo choices by Person A, not an anatomy or clinical review. **Changes 2 to 5 are made** in `mobile/scripts/region-defs.mjs` and `scripts/add_movement_zones.py` and rebuilt: only the femur, tibia, nucleus pulposus and flexor hallucis longus entries change zones (the sacrospinous ligament keeps its zones; only its rule name changed). Because flexor hallucis longus is in the muscle file, a pain location under the sole or at the inner ankle can now count for it in the ankle ranking. Not checked on a phone or on the 3D body.

## IDs added (2026-11-30)

- **Saud ran the phone and server code and confirmed section 1** (message to Zaid), and found that the shoulder drops "somewhere else" too.
- `ankle.spreads` is on the ankle's closed list, added through `scripts/add_movement_zones.py`. The phone builds that id already, so no
  phone change is needed for it. The ankle movements' own lists are unchanged.
- The shoulder list has `spreads` and `elsewhere` (hand-edited; it has no generator). **The shoulder still drops both** until the phone
  sends them without the `shoulder.` prefix (Taha). Hiding "spreads" until then is fine but does not help "somewhere else".
- No muscle lists any of them as a typical zone. `shared/formats.md` has a note for the shoulder exception: **frozen file, needs all three.**
- **Left for later:** the ankle's list of choices shown without pointing still has no "spreads". Both calf raises already have 6.
- Not run on a phone.

## Question 5: second list (Zaid: "approve all", 2026-12-01)

Bone and ligament placements of the knee, ankle and lower back, compared in groups by rule and zone. The suggestions were Claude's. **They are not source-checked and are not an anatomy or clinical review.**

| # | Entry | Choice | Made |
|---|---|---|---|
| 1 | Foot: capsules of the distal and proximal interphalangeal joints, collateral interphalangeal ligaments (they matched the foot-muscle name rule) | Add `toes_underside` | yes |
| 2 | Lower back: iliolumbar ligament | Add `low_back_side` | yes |
| 3 | Lower back map: hip bone | Add `groin_front_hip` | yes |
| 4 | Ankle: anterior talofibular and anterior tibiofibular ligaments | Add `ankle_front` | yes |
| 5 | The other grouped bone and ligament placements | Keep for the demo | no change |

Rebuilt with `mobile/scripts/build-region-maps.mjs`: seven entries gained one zone each, none lost one, and the knee map did not change. Not looked at on the 3D body or a phone. **The status line at the top predates this: question 5 is now reviewed as above; the phone check is still not done.**
