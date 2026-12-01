# Knee: typed features switched on (SD-7 / SA-6), what was checked

Draft, awaiting clinician review. Demo only, not for real patients.

**This change is a draft until Saud has checked the knee phrases** (`docs/review/s10-region-phrases.md`, the "Saud checked" box
under each knee question). Zaid checked them in English, Urdu and Roman Urdu on 2026-12-01 (team decision; no native review is
recorded). Taha decided (DEC-2) that typed features are switched on and the checking made strong.

## What the change switches on for the knee

- The 33 knee entries (903 phrases) are in `shared/red_flag_phrases.json`, and `knee` is in `phrase_detector.READY_REGIONS`.
  `scripts/build_region_phrases.py` keeps them there (`SWITCHED_ON`) and out of the draft file.
- **On the server:** chat, the check-in note and the write-in matcher accept typed words for a knee assessment. A phrase hit opens
  its fixed question (counted as Not sure until the patient taps); it never answers it. The shoulder's behaviour is unchanged.
- **On the phone:** the phone reads the same live list, so typed words under the knee's safety questions and the optional
  description are checked on the phone for the knee too. Nothing else about those screens changed.
- **`shared/description_phrase_map.json`:** the knee now lists its own 11 topics (`knee_<question>`), each of which opens only its
  own fixed question, and its screening is `universal_and_region`. This file is Zaid's (ZD-MAP) and nothing reads it yet.

## How well do the phrases catch what a patient types?

I wrote 34 knee danger sentences and 20 ordinary ones that are not in the lists. **Claude wrote them, and had seen the lists and
suggested some of the approved wordings, so this is not independent and not a real-world catch rate.** English, with a few Roman
Urdu. Matching is word for word.

| | Result |
|---|---|
| Danger sentences that opened a question | **15 of 34** |
| Danger sentences missed | **19 of 34** |
| Opened a different question than the one meant | 0 |
| Ordinary sentences that opened a question | 0 of 20 |

So **many ordinary ways of saying a danger are missed**. The shoulder's list has the same weakness (earlier trial: 2 of 26). A missed
phrase is not "no danger": the fixed safety questions are still asked and the patient taps. But typed words alone will not stop the
patient in those cases.

Missed examples, for Zaid to consider as new wordings. **None of them is added here.** New phrases are Zaid's content.

| Question | Missed sentences |
|---|---|
| `weight_bearing` | "my knee gave way and now i cannot stand on it"; "i twisted it playing football and i cant take a step"; "it hurts too much to stand on that leg"; "my leg will not hold me up"; "i could only hop to the car after i landed badly" |
| `shape` | "my knee looks out of shape"; "it looks deformed after the fall"; "my knee is a strange shape now" |
| `mechanical` | "it catches and gets stuck when i bend it"; "the knee suddenly jammed in one position" |
| `swelling` | "my knee has blown up like a balloon" |
| `calf` | "pain and swelling in the back of my lower leg"; "my calf is hot and tender to touch" |
| `colour_injury` | "my foot looks pale after the fall" |
| `patella_tender`, `fibula_tender` | "pain on the bone just below my kneecap when i press it"; "the bone on the outside of my knee is very sore to touch" |
| Roman Urdu | "meri taang par weight nahi daal sakta"; "mera ghutna jam gaya hai"; "mujhe chalna mushkil ho gaya hai gir kar" |

Known gaps already in the sheet: "gives way" and painful clicking have no phrases.

## Existing behaviour the knee shares with the other regions

With the knee on, a typed phrase for five knee questions (`colour_injury`, `fibula_tender`, `numb_injury`, `ottawa_age`,
`patella_tender`) opens the question, but the danger answer alone still gives SAFE unless the start was recorded as an injury. That
follows the existing gate rules (`STAYS_SAFE_AFTER_THE_DANGER_ANSWER` in `test_typed_features_readiness.py`; the sheet's open
question to Zaid, Saud and the doctor). No rule changed.

## Tests that described "the knee is off", and what they say now

Every one of these pinned the old state. They now describe the new one and check at least as much; none was deleted or skipped.

- `test_all_regions.py`: the switched-on regions are exactly the shoulder and the knee; the "still off" check runs for every other region.
- `test_detector_hits.py`: the knee has a list, the others do not; **the live list holds entries for exactly the switched-on regions**;
  examples that used the knee as "a region without a list" use the ankle.
- `test_region_phrases.py`: the draft covers the regions not switched on; a switched-on region is loaded, ready, absent from the
  draft and exactly what the script writes; the live file is what the script writes.
- `test_region_sync.py`, `test_typed_text_region.py`, and the phone's `description`, `typedHold`, `localDetector` and
  `mobileSync` tests: the "area that cannot be checked" example is now the ankle.
- `test_typed_features_readiness.py`: the knee's live entries still go through every flow (chat, check-in, matcher, two opened questions).
- The phone detector parity fixture was rebuilt, and the description phrase map tests pass with the knee's topics.

## Before this can be merged

1. Saud checks the knee phrases and ticks the box (or says what to change).
2. Decide whether word-for-word matching, at the coverage above, is enough for the demo. The fixed questions are the safety net.
3. A native check of the Urdu and Roman Urdu phrases is not recorded.
