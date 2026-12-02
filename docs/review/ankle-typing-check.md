# Ankle: typed features switched on (SD-7 / SA-6), what was checked

Draft, awaiting clinician review. Demo only, not for real patients.

**This change is a draft until Saud has checked the ankle phrases** (`docs/review/s10-region-phrases.md`, the "Saud checked" box
under each ankle question). Zaid checked them in English, Urdu and Roman Urdu on 2026-12-01 (team decision; no native review is
recorded). Taha decided (DEC-2) that typed features are switched on and the checking made strong.

**It is stacked on the knee change (`docs/review/knee-typing-check.md`): merge that first.** The ankle is the second region.

## What the change switches on for the ankle

- The 24 ankle entries (600 phrases) are in `shared/red_flag_phrases.json`, and `ankle` is in `phrase_detector.READY_REGIONS`.
  `scripts/build_region_phrases.py` keeps them there (`SWITCHED_ON`) and out of the draft file.
- **On the server:** chat, the check-in note and the write-in matcher accept typed words for an ankle assessment. A phrase hit
  opens its fixed question (Not sure until the patient taps); it never answers it.
- **On the phone:** the phone reads the same live list, so typed words under the ankle's safety questions and the optional
  description are checked on the phone for the ankle too.
- **`shared/description_phrase_map.json`:** the ankle now lists its own 8 topics (`ankle_<question>`), each opening only its own
  fixed question, and its screening is `universal_and_region`.
- Every other region stays off. The tests' example of "a region that is still off" is now the hip.

## How well do the phrases catch what a patient types?

I wrote 29 ankle danger sentences and 18 ordinary ones that are not in the lists. **Claude wrote them and had seen the lists, so
this is not independent and not a real-world catch rate.** English, with a few Roman Urdu. Matching is word for word.

| | Result |
|---|---|
| Danger sentences that opened a question | **6 of 29** |
| Danger sentences missed | **23 of 29** |
| Opened a different question than the one meant | 0 |
| Ordinary sentences that opened a question | 0 of 18 |

**This is weaker than the knee (15 of 34).** Most ordinary ways of saying an ankle danger are missed, and typed words alone will not
stop the patient in those cases. A missed phrase is not "no danger": the fixed safety questions are still asked and the patient taps.

Missed examples, for Zaid to consider as new wordings. **None is added here.**

| Question | Missed sentences |
|---|---|
| `weight_bearing` | "i cannot stand on my foot after the twist"; "it is too painful to take even one step"; "my ankle will not carry me"; "i had to be carried off the pitch" |
| `shape` | "my foot is pointing sideways"; "it looks out of place" |
| `crack` | "i heard a loud pop when i twisted it"; "there was a crunch when i landed"; "i felt something snap in my ankle" |
| `malleolus_tender` | "the bony bump on the inside of my ankle hurts a lot when touched"; "the outer ankle bone is really tender"; "it hurts badly when i press the bone at the back of my ankle" |
| `midfoot_tender` | "the bone on the outer edge of my foot is very painful to press"; "the bone in the middle of my foot hurts when touched" |
| `numb` | "my foot has no feeling"; "my toes have gone dead since i twisted it" |
| `colour` | "my foot has turned purple"; "my toes look white and cold"; "the skin of my foot is very pale" |
| `calf` | "there is a painful lump in my calf" |
| Roman Urdu | "meri taang par weight nahi pad raha"; "mera takhna mur gaya hai"; "pao sunn ho gaya hai" |

Example of why matching is so strict: the `crack` list has "heard a pop" and "heard a snap", so "i heard a loud pop" does not match
(one extra word), and "i felt something snap" does not match either.

## Existing behaviour shared with the other regions

For four ankle questions (`crack`, `malleolus_tender`, `midfoot_tender`, `numb`) a typed phrase opens the question, but the danger
answer alone still gives SAFE unless the start was recorded as an injury (`STAYS_SAFE_AFTER_THE_DANGER_ANSWER` in
`test_typed_features_readiness.py`; the sheet's open question to Zaid, Saud and the doctor). No rule changed.

## Tests that described "the ankle is off"

Same as for the knee: they now describe the new state and check at least as much; none was deleted or skipped. The example of "a
region without a phrase list" moved from the ankle to the hip in `test_detector_hits.py`, `test_region_sync.py` and the phone's
`description`, `typedHold`, `localDetector` and `mobileSync` tests. The pinned set of switched-on regions is now the shoulder, the
knee and the ankle. The phone detector parity fixture was rebuilt.

## Before this can be merged

1. Merge the knee change first, and Saud checks the ankle phrases and ticks the box.
2. Decide whether word-for-word matching, at this coverage, is enough for the demo. The fixed questions are the safety net.
3. A native check of the Urdu and Roman Urdu phrases is not recorded.
