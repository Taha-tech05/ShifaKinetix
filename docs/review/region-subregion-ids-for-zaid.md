# Sub-region ids for the pain zones (T2): what Zaid can reference, and what is unclear

Status: draft, awaiting clinician review. Written by Taha's T2 work. Nothing in `shared/` was edited for this.

## What changed

`SubRegionId` is now a plain string. Each region has a map (`mobile/src/regions/data/regions_<region>.json`, the shoulder's is `shared/regions_shoulder.json`) that lists its sub-region ids, a label in en, ur and roman, and the structures in each. A tapped point on the 3D body gives a region id and a sub-region id from that map (`subRegionFromPoint`, `mobile/src/regions/subregion.ts`).

So the `subRegions` field that Z3 adds to a pain zone can now name ids from the table below.

## The ids

For **knee, ankle and lower back** the sub-region ids are exactly your zone ids from `shared/pain_zones_<region>.json`, without the `knee.` / `ankle.` / `lumbar.` prefix. A zone `knee.front_thigh` is the sub-region `front_thigh` of the knee map. A test (`mobile/__tests__/regionMaps.test.ts`) checks this both ways: every spatial zone id is a sub-region id and every sub-region id is a zone id. The chips `spreads`, `elsewhere` and the `slr_*` zones are not body areas and have no sub-region.

| Region | Sub-region ids (= your zone ids) |
|---|---|
| knee | front_thigh, back_thigh, inner_thigh, outer_thigh, knee_front, knee_back, knee_inner, knee_outer, calf, ankle_heel |
| ankle | shin_front, ankle_front, top_of_foot, calf_back, achilles, inner_ankle, outer_ankle, sole_of_foot, outer_lower_leg, outer_foot, inner_lower_leg, arch_of_foot, toes_underside |
| lumbar (midline, no side) | low_back_centre, low_back_side, buttock, back_thigh, outer_hip, groin_front_hip, front_thigh |

For the **other nine regions** you have no zone lists yet (Z6 is "not planned"), so the map uses generic axes. Use these in `subRegions` if you ever add zones there; tell Taha before inventing a new id so the map and the boxes get it too.

| Region | Ids |
|---|---|
| hip, elbow, wrist, calf, forearm (paired) | front, back, inner, outer, top, bottom |
| neck, chest, abdomen, head (midline) | front, back, left, right, top, bottom |

`movements[].suggestsStructures` in your three narrowing files: every id resolves to a structure in the map (checked by the same test), including the `_right` ones. The phone should mirror them for the left side.

## What is unclear for Zaid (please answer in the PR, not to Taha)

1. **`knee.ankle_heel` has no structure.** The knee map holds no heel bone or tendon, so choosing that zone highlights nothing. Is the zone wanted for the knee list at all, or should it map to the calf muscles' lower end?
2. **The same body area has two ids.** `knee.calf` and `ankle.calf_back` (and `knee.back_thigh` / `lumbar.back_thigh`, `knee.front_thigh` / `lumbar.front_thigh`) are the same part of the body under different ids, one per region list. That is fine for the server (ids are per region), but a tap in the calf lands in the map of the region the patient picked, not in both. Confirm that is the intended behaviour.
3. **Lower back has no side.** `low_back_side` and `outer_hip` cannot say left or right, because the lower back is a midline region. Does the doctor need the side? If yes, the zone ids need `_left` / `_right` variants (a change to your zone files and to the answer format, so not mine to decide).
4. **Thin zones.** `lumbar.back_thigh` (2 structures) and `lumbar.groin_front_hip` (4) hold few structures because the model's lower-back region holds the spine and buttock muscles, not the thigh. They work for pinpointing, but highlight little.
5. **Where a muscle belongs.** The structure-to-zone placement for knee, ankle and lower back comes from your `shared/muscle_pain_zones.json` (muscle to zones) plus textbook name rules for bones and ligaments (listed in `mobile/scripts/region-defs.mjs`). Ligaments and bones are my placement by name. Please review the lists in `docs/region-maps-report.md` and the `rules` per structure.
6. **Where each zone is on the body** (the boxes in `mobile/src/regions/data/geometry.json`, in metres from a measured joint anchor) is software policy, to confirm. Taha can adjust them once you say which zones should be larger or smaller.
7. **Names.** Some structure names in the model are misspelled or cut off and the map keeps them as they are (for example `Bucinator`, `Vome`), so they match the mesh names. Urdu and Roman Urdu labels for every region and sub-region need a native speaker (they are flagged `urduNeedsNativeReview` in the maps).
