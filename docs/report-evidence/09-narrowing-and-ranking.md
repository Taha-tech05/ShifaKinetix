# 09 — Narrowing and ranking

Branch: feature/B-server-screens (HEAD b57b1e8). Two separate narrowing implementations exist and they are **not connected to each other**:

* **Phone** (TypeScript): `mobile/src/dev/narrowingStub.ts` + `mobile/src/narrowing/*` — drives the live question screen and result on the phone. Labelled 'PLACEHOLDER, Person C replaces'.
* **Server** (Python): `server/app/narrowing.py` — used by the patient report, doctor report, ranking and supervisor agent. The phone never calls it for its own result; the phone only fetches the server's patient report (`mobile/src/app/server/report.tsx`).

## 1. Implemented inputs and outputs

### Server `narrow(results)` (`server/app/narrowing.py:119`)

* **Input:** list of movement results `{movementId, painful, weak, unableToDo, measuredAngle, state}`; validated by `_validate` (`narrowing.py:28-47`): unknown movementId, duplicates, bad state (only `answered`/`unknown`), non-boolean flags when answered → `ValueError`/`TypeError`.
* **Output:** `{candidates: [{muscleId, confidence, reason}], cluster: bool}`; candidates ≤ `maxCandidates`; `confidence` is rounded `matchedWeight/totalWeight` (0–1, not a probability); `reason` is built from matched/unmatched/unknown movement ids.
* A muscle is a candidate only if at least one movement it is expected to provoke was positive (`positiveMatch`) and score ≥ `minConfidence`; nothing positive (or everything unknown) → empty list, `cluster: false`.
* Cluster: candidates whose score is within `clusterMargin` of the top, or identical on all tested movements (`_same_on_tested`), are returned together with `cluster: true`; label from the smallest declared cluster that contains all of them (`posterior_cuff_group`, `rotator_cuff_group`).

### Phone `narrow(input)` (`mobile/src/dev/narrowingStub.ts:~88`)

* **Input** `NarrowingInput`: `layer`, `regionId`, `subRegionId`, `point`, `hitMeshName`, `depthAnswer`, `movementResults`, optional `answers`.
* **Output** `NarrowingOutput`: `{candidates: Candidate[], cluster, provisional}` where `Candidate` = `{kind?: 'muscle'|'category', muscleId, confidence, reason, matched?, unmatched?}` (superset of the agreed format). Up to 3 muscles of the tapped side plus 4 structure-type category scores.
* Scoring (`narrowing/scoring.ts`): `strength = clamp(prior + (matched − contradictionWeight × unmatched) / fullMatchCriteria, 0, 1)`; priors by what was tapped (0.15 exact structure, 0.05 same sub-region, 0.02 same side). Live state machine: `narrowing/live.ts:120-158`.

## 2. Constants (value, file:line)

| Constant | Value | Where defined | Where used |
|---|---|---|---|
| server minConfidence | 0.4 | `shared/narrowing_shoulder.json:7` | `server/app/narrowing.py:20,128` `MIN_CONFIDENCE` |
| server clusterMargin | 0.1 | `shared/narrowing_shoulder.json:8` | `narrowing.py:21,136` `CLUSTER_MARGIN` |
| server maxCandidates (cap) | 3 | `shared/narrowing_shoulder.json:9` | `narrowing.py:22,140` `MAX_CANDIDATES` |
| server minimum answers | NOT FOUND (no minimum count of answered movements; only `minConfidence` and a positive match) | — | — |
| phone minNonUnknownAnswers (min answers before a list/bands) | 2 | `shared/narrowing_config.json:4` | `mobile/src/narrowing/config.ts` → `live.ts` |
| phone minAnswersForBands | 2 | `shared/narrowing_config.json:28` | `live.ts:134` |
| phone leadMargin (margin) | 0.3 | `shared/narrowing_config.json:5` | `live.ts:141-142` |
| phone minMatchedCriteria | 2 | `shared/narrowing_config.json:6` | `live.ts:141` |
| phone maxQuestions (cap) | 9 | `shared/narrowing_config.json:7` | `narrowing/live.ts` `muscleStepCount` |
| phone maxCandidatesShown | 3 | `shared/narrowing_config.json:10` | `narrowingStub.ts:~95`, `live.ts:142` |
| phone fullMatchCriteria | 2 | `shared/narrowing_config.json:8` | `scoring.ts` `strengthOf` |
| phone contradictionWeight | 0.5 | `shared/narrowing_config.json:9` | `scoring.ts` `strengthOf` |
| phone priors tappedStructure / tappedSubRegion / sameSide | 0.15 / 0.05 / 0.02 | `shared/narrowing_config.json` | `narrowingStub.ts` `priorOf` |
| phone bands moderateFrom / higherFrom | 0.35 / 0.6 | `shared/narrowing_config.json` | `config.ts` `bandOf` |
| phone cluster tie (TIE) | 0.02 | `mobile/src/dev/narrowingStub.ts:63` (hard-coded, not in shared config) | `isCluster` |
| structure-type minNonUnknownAnswers / leadMargin / minLeaderScore / maxQuestions / fullScore | 2 / 0.25 / 0.3 / 8 / 3 | `shared/narrowing_config.json` `structureType` | `narrowing/structureType.ts` |
| ranking DANGER_BOOST | 0.25 | `server/app/ranking.py:19` | `ranking.py:78` |

All constants are labelled placeholders: `narrowing_config.json` `note`: 'All numbers are placeholders for the clinician to confirm'; `narrowing_shoulder.json` `note`: 'Weights and thresholds are engineering choices, not clinical measurements'. The phone's TIE constant and the server's constants are not shared (two sources of truth for 'cluster').

## 3. How unknown is treated in scoring

* **Phone:** unknown results and answers add no criterion at all, so they cannot raise or lower a candidate (`narrowing/scoring.ts:33,40-41`; header comment). They count as 'asked' towards the question cap (`live.ts` header). Tests: `liveNarrowing.test.tsx:141`, `structureType.test.tsx:137`, `intakeFlow.test.tsx:190`.
* **Server narrowing:** an unknown movement adds nothing to a muscle's score **but stays in the denominator**, so 'not sure' **lowers** confidence and never counts as 'no pain' (`narrowing.py` module docstring; `score_muscles` `total_weight += expected['w']` before the `not in observed` check; test `test_narrowing.py:99`). A missing movement scores the same as unknown (`test_narrowing.py:108`). This differs from the phone's rule, which cannot lower a candidate.
* **Ranking:** an unknown feature adds nothing to the score and is listed in `unknownFacts`; a dangerous condition whose defining feature is unknown is still flagged and gets the danger boost (`ranking.py:54-86`).

## 4. Are the scores real or hash/dummy?

**Real, deterministic calculations — not random, not hash-based, not an LLM output.** Same input gives the same output (ties broken alphabetically: `narrowing.py:65` docstring, `ranking.py:_order`). **But all weights, profiles, margins and bands are invented placeholders** (labels in the JSON files say so), not derived from data or validated against patients, and nothing here has been evaluated against ground truth. 'confidence' on the server is `matched weight / total weight`; on the phone 'strength' is a match score. Neither is a probability and the phone never shows the number (bands only). The narrowing is also tied to a very small knowledge base: 4 muscles on the server (supraspinatus, infraspinatus, teres minor, subscapularis); the phone ranks the muscles of the tapped side that appear in the `supports` lists of 7 + 11 placeholder questions and 6 movements.

## 5. Movements

Source file `mobile/src/data/movements_shoulder.json` (6 movements, `valuesLabel`: 'test values, replace with researched data'; every `sources` list carries `sourcesNote`: 'Sources name the movement or test in general. They do not support the angle values above'). Server view of the same movements: `shared/narrowing_shoulder.json` `movements` (positiveWhen flags and test source). Camera presets are for the right side; the left side mirrors x (`cameraNote`).

| id | name (en) | camera preset (position / target / fov / zoom) | cameraMeasurable | source field (phone data) | server `positiveWhen`, `clinicalTest` | adapted-from-original note | placeholder labels |
|---|---|---|---|---|---|---|---|
| `sideways_raise` | Raise your arm sideways | [-0.824, 1.584, 1.952] / [-0.22, 1.42, 0.0] / 45 / 1.0 | True | Park 2005, Michener 2009, AAOS range norms | ['painful'] / painful arc | — | valuesLabel: test values |
| `forward_raise` | Raise your arm forward | [-1.437, 1.468, 1.449] / [-0.18, 1.32, 0.1] / 45 / 1.0 | True | AAOS range norms, Hegedus 2012 | ['painful'] / none (range of movement only) | — | valuesLabel: test values |
| `can_position_hold` | Hold your arm in the can position | [-0.957, 1.496, 1.84] / [-0.2, 1.34, 0.05] / 45 / 1.0 | False | Kelly 1996, Hegedus 2012 | ['painful', 'weak'] / empty can | — | valuesLabel: test values |
| `outward_push_elbow_at_side` | Push outward with your elbow at your side | [-0.487, 1.344, 1.514] / [-0.18, 1.22, 0.0] / 45 / 1.0 | False | Hegedus 2012, Park 2005 | ['painful', 'weak'] / resisted external rotation | — | valuesLabel: test values |
| `belly_press` | Press your hand into your belly | [-0.928, 1.274, 1.367] / [-0.12, 1.15, 0.05] / 45 / 1.0 | False | Gerber 1991, Hegedus 2012 | ['painful', 'weak', 'unableToDo'] / belly press | — | valuesLabel: test values |
| `hand_behind_back` | Reach your hand behind your back | [-1.049, 1.42, -1.386] / [-0.08, 1.25, 0.0] / 45 / 1.0 | False | Gerber 1991, AAOS range norms | ['painful', 'weak', 'unableToDo'] / lift-off (self-administered adaptation) | Adapted from clinician-administered positions (lift-off / Apley scratch); self-administered version not validated. | kinematicsNote: PLACEHOLDER values, flagged for physiotherapist review; valuesLabel: test values |

`camera` = viewer camera framing, not the phone camera. 'Adapted-from-original' exists only for `hand_behind_back` (`movementNote`: 'Adapted from clinician-administered positions (lift-off / Apley scratch); self-administered version not validated.'); the other five carry no such note. Server-side source strings contain 'TO VERIFY' for `can_position_hold` (Physiopedia page), `hand_behind_back`, `belly_press`, `forward_raise` ('app movement with no cuff-specific test behind it'; no muscle profile uses it).

## 6. Muscle / structure table

### Server muscles (`shared/narrowing_shoulder.json` `muscles`)

The file has **no `depth` and no `referral` field**: both columns are NOT FOUND for muscles. Discriminators = the movement profile (`expect` true = the movement should be positive; `w` = weight).

| id | depth | referral | discriminators (movement: expect, weight) | source | structureIds (right / left) |
|---|---|---|---|---|---|
| `supraspinatus` | NOT FOUND | NOT FOUND | sideways_raise: positive, w2; can_position_hold: positive, w2; outward_push_elbow_at_side: negative, w1; hand_behind_back: negative, w1 | Michener 2009, Arch Phys Med Rehabil 90(11):1898-1903; Hegedus 2012, Br J Sports Med 46(14):964-978 | `supraspinatus_muscle_right` / `supraspinatus_muscle_left` |
| `infraspinatus` | NOT FOUND | NOT FOUND | outward_push_elbow_at_side: positive, w2; can_position_hold: negative, w1; hand_behind_back: negative, w1 | Michener 2009, Arch Phys Med Rehabil 90(11):1898-1903; Hegedus 2012, Br J Sports Med 46(14):964-978 | `infraspinatus_muscle_right` / `infraspinatus_muscle_left` |
| `teres_minor` | NOT FOUND | NOT FOUND | outward_push_elbow_at_side: positive, w2; can_position_hold: negative, w1; hand_behind_back: negative, w1 | TO VERIFY (resisted external rotation loads infraspinatus and teres minor together; needs a citable page) | `teres_minor_muscle_right` / `teres_minor_muscle_left` |
| `subscapularis` | NOT FOUND | NOT FOUND | hand_behind_back: positive, w2; belly_press: positive, w2; can_position_hold: negative, w1; outward_push_elbow_at_side: negative, w1 | Hegedus 2012, Br J Sports Med 46(14):964-978; Physiopedia 'Lift-Off Test' page (TO VERIFY exact page); belly press TO VERIFY | `subscapular_muscle_right` / `subscapular_muscle_left` |

Clusters: `posterior_cuff_group` = infraspinatus, teres_minor (source: TO VERIFY (same as teres_minor)); `rotator_cuff_group` = supraspinatus, infraspinatus, teres_minor, subscapularis (source: Hegedus 2012, Br J Sports Med 46(14):964-978).

### Phone structure inventory (`shared/regions_shoulder.json`)

98 structures (49 per side; 86 muscle, 12 bone), each with `kind`, `subRegions`, `rules` (name rule used to place it), `meshNames`, `source` ('name rule …: anatomical location from the structure name (textbook), not from geometry') and `review: draft, awaiting clinician review`. 2 shoulder-area structures are `unmapped`. No depth or referral fields. Depth appears only as the placeholder depth question (`Q_DEPTH_PLACEHOLDER`, 'just under the skin / deep inside / not sure').

### Phone discriminator questions (`shared/narrowing_bank_shoulder.json`, 7) — 'PLACEHOLDER, Person C replaces'

| id | type | question (en) | muscles supported (right-side ids) |
|---|---|---|---|
| `Q_DQ_OVERHEAD` | yesno | Is it worse when you lift your arm overhead? | acromial_part_of_deltoid_muscle_right, supraspinatus_muscle_right, descending_part_of_trapezius_muscle_right |
| `Q_DQ_ROTATE_OUT` | yesno | Is it worse when you turn your arm outward? | infraspinatus_muscle_right, teres_minor_muscle_right |
| `Q_DQ_ROTATE_IN` | yesno | Is it worse when you turn your arm inward? | subscapular_muscle_right, teres_major_muscle_right, latissimus_dorsi_muscle_right |
| `Q_DQ_REACH_FORWARD` | yesno | Is it worse when you reach forward? | clavicular_part_of_deltoid_muscle_right, long_head_of_biceps_brachii_muscle_right, coracobrachialis_muscle_right |
| `Q_DQ_NIGHT` | yesno | Does it bother you at night? | supraspinatus_muscle_right, infraspinatus_muscle_right |
| `Q_DQ_LYING_SIDE` | yesno | Is it worse when you lie on that side? | supraspinatus_muscle_right, infraspinatus_muscle_right, acromial_part_of_deltoid_muscle_right |
| `Q_DQ_CARRY` | yesno | Is it worse when you carry something heavy? | long_head_of_biceps_brachii_muscle_right, acromial_part_of_deltoid_muscle_right, clavicular_part_of_deltoid_muscle_right |

### Phone structure-type questions (`shared/structure_type_bank_shoulder.json`, 11) — categories: MUSCLE_TENDON, JOINT_CAPSULE, BONE, NERVE_NECK, UNCLEAR

| id | question (en) | weights if yes | weights if no |
|---|---|---|---|
| `Q_ST_BONE_POINT` | Is there one small spot on a bone that is very sore when you press it? | {'BONE': 1.5, 'MUSCLE_TENDON': -0.25} | {'MUSCLE_TENDON': 0.5, 'JOINT_CAPSULE': 0.25, 'BONE': -0.5} |
| `Q_ST_PASSIVE_BETTER` | When your other hand helps lift your sore arm, does it go higher than on its own? | {'MUSCLE_TENDON': 1.0} | {'JOINT_CAPSULE': 0.5} |
| `Q_ST_TINGLE` | Do you feel tingling in your arm? | {'NERVE_NECK': 1.0} | {'MUSCLE_TENDON': 0.25, 'NERVE_NECK': -0.5} |
| `Q_ST_NUMB` | Does any part of your arm feel numb? | {'NERVE_NECK': 1.0} | {'MUSCLE_TENDON': 0.25, 'NERVE_NECK': -0.5} |
| `Q_ST_NECK` | Does moving your neck bring on your shoulder pain? | {'NERVE_NECK': 1.0, 'MUSCLE_TENDON': -0.25} | {'MUSCLE_TENDON': 0.25, 'NERVE_NECK': -0.5} |
| `Q_ST_STUCK_ASSISTED` | Is your arm stuck even when your other hand helps it? | {'JOINT_CAPSULE': 1.0, 'MUSCLE_TENDON': -0.5} | {'MUSCLE_TENDON': 0.5} |
| `Q_ST_NIGHT` | Does the pain wake you at night? | {'JOINT_CAPSULE': 0.5, 'MUSCLE_TENDON': 0.5, 'BONE': 0.25} | {} |
| `Q_ST_CROSS_BODY` | Does pulling your arm across your chest hurt the very top of the shoulder? | {'JOINT_CAPSULE': 1.0, 'BONE': 0.25} | {'MUSCLE_TENDON': 0.25} |
| `Q_ST_CATCH` | Does your shoulder catch when you move it? | {'JOINT_CAPSULE': 1.0} | {'MUSCLE_TENDON': 0.25} |
| `Q_ST_GIVEWAY` | Does your shoulder feel like it gives way? | {'JOINT_CAPSULE': 0.75, 'MUSCLE_TENDON': 0.25} | {} |
| `Q_ST_CLICK` | Does your shoulder click when you move it? | {'JOINT_CAPSULE': 0.5} | {} |

## 7. Condition table (`server/data/conditions_shoulder.json`, built, 8 conditions)

File label: 'draft, awaiting clinician review'; note: 'Doctor-only content … never bundled into the phone app. Features and weights are engineering choices … not clinical measurements.' Validator: `server/app/conditions.py` (stops the server at start-up if a feature refers to an unknown question/movement/region, a weight is not a whole number ≥ 1, or a defining feature is not a required safety question).

| id | name | danger | features (target: expected, weight, * = defining) | source |
|---|---|---|---|---|
| `cardiac_referral` | Possible referred pain from the heart | True | chest: True, w3*; breathing: True, w2*; sideways_raise: False, w1; can_position_hold: False, w1 | https://www.nhs.uk/conditions/heart-attack/ |
| `septic_arthritis` | Possible joint infection | True | fever: True, w3*; redness: True, w2*; temperature: hot, w2; swelling: True, w1; infection_risk: True, w1; injury: False, w1 | https://www.ncbi.nlm.nih.gov/sites/books/NBK538176/ |
| `fracture_or_dislocation` | Possible fracture or dislocation | True | injury: True, w3*; shape: True, w2*; unable: True, w2; swelling: True, w2; sudden: True, w1 | https://www.nhs.uk/symptoms/shoulder-pain/ |
| `rotator_cuff_related_pain` | Rotator cuff related shoulder pain | False | sideways_raise: True, w2; can_position_hold: True, w2; outward_push_elbow_at_side: True, w1; fever: False, w1; shape: False, w1 | Hegedus 2012, Br J Sports Med 46(14):964-978; Michener 2009, Arch Phys Med Rehabil 90(11):1898-1903 |
| `subacromial_impingement` | Subacromial impingement | False | sideways_raise: True, w3; can_position_hold: True, w1; hand_behind_back: False, w1; sudden: False, w1; injury: False, w1 | Michener 2009, Arch Phys Med Rehabil 90(11):1898-1903 |
| `frozen_shoulder` | Frozen shoulder (adhesive capsulitis) | False | outward_push_elbow_at_side: True, w2; hand_behind_back: True, w2; sideways_raise: True, w1; can_position_hold: True, w1; sudden: False, w2; injury: False, w1 | TO VERIFY (StatPearls 'Adhesive Capsulitis' is the intended source; exact page not confirmed) |
| `ac_joint` | Acromioclavicular (AC) joint problem | False | top: True, w3; sideways_raise: True, w1; outward_push_elbow_at_side: False, w1; hand_behind_back: False, w1 | TO VERIFY (StatPearls 'Acromioclavicular Joint Injury' is the intended source; exact page not confirmed) |
| `neck_nerve_referral` | Possible referred pain from a neck nerve | False | tingling: True, w3; numb: True, w2; sideways_raise: False, w1; can_position_hold: False, w1 | https://www.nhs.uk/symptoms/shoulder-pain/ (pins and needles and loss of feeling as warning symptoms); neck-nerve link TO VERIFY (StatPearls 'Cervical Radiculopathy' is the intended source) |

Danger flags: 3 conditions (`cardiac_referral`, `septic_arthritis`, `fracture_or_dislocation`) have `danger: true`. Sources: 3 NHS/StatPearls URLs for the danger conditions; Michener 2009 / Hegedus 2012 citations for two musculoskeletal conditions; `frozen_shoulder` and `ac_joint` sources start with 'TO VERIFY' (the intended StatPearls page is named, not yet checked) and `neck_nerve_referral` has 'neck-nerve link TO VERIFY' (`conditions_shoulder.json:94,107,120`). Citations are free text, not verified against the papers in this pack.

## 8. Ranking code: danger weighting and LLM role

* Score (`server/app/ranking.py:60-110`): for each condition, `base = Σ(weight × {+1 matched, −1 contradicted, 0 unknown}) / Σ weight`. `flagged = danger and (a defining feature is present OR unknown)`; `score = base + 0.25` when flagged (`DANGER_BOOST`, line 19/78). `pinned = danger and a defining feature is matched`.
* Order (`ranking.py:112-117`): `(not pinned, −score, conditionId)` — a dangerous condition with a defining feature present goes **ahead of everything else regardless of score**; then highest score; ties alphabetical (comment: 'no sourced prevalence prior yet').
* Doctor-only: results are produced only for doctor requests and only when the gate is SAFE (`api.py:220-221` returns `differential: []` otherwise); the doctor endpoint always records `viewed_doctor_report` (`api.py:206`).
* **Can the LLM reorder? No, by construction and by test.** `server/app/writeup.py` sends the already-ranked list and only reads back `{explanations: {conditionId: text}, muscleNote}`; the output list is rebuilt from the ranking's own order and membership (`writeup.py:83-100`): invented condition ids are discarded (`discardedFromModel`), missing ones get a template sentence, explanations containing a drug/dose or the word 'validated' are replaced (`_acceptable`, `writeup.py:53`). Tests: `server/tests/test_writeup.py` (24 items; line 85 parameterises 'Start ibuprofen 400 mg…', 'This is doctor-validated.' etc.) and `test_ranking.py`. The LLM is also given the narrowing result only to explain it.
* Whether `writeUpBy` shows `template`, `llm` or `mixed` is reported in the doctor report (`api.py:233`).

