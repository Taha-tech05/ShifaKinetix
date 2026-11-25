# Provisional choices, until the doctor reviews

> Demo only, not for real patients. Everything here is "draft, awaiting clinician review".
> The doctor could not review before the submission deadline. By agreement of the team and the supervisor (2026-11-25), Zaid wrote these
> choices from the published sources and his own understanding. **No doctor has seen any of them.** When the doctor is free, go through
> this list top to bottom and change what is needed. Add a line here for every new provisional choice, in the same PR.

## How to read a row
Each row names the file, what was decided, why, and the cautious default that was used. "Doctor to confirm" means a doctor may change it.

| # | Area | File | What was decided (provisional) | Why this default | Added in |
|---|---|---|---|---|---|
| 1 | Knee differential | `server/data/conditions_knee.json` | The list of 8 conditions: 3 danger (broken bone or dislocation, joint infection, blood clot) and 5 others (kneecap pain, cartilage injury, ligament sprain, overloaded tendon, wear-related pain). | The 3 danger ones follow the knee red-flag bank and the NHS knee-pain urgent list. The others are the common causes on the NHS knee-pain and sprains pages. | Z4 knee |
| 2 | Knee differential | same | Every feature weight (1 to 3) and which features are `defining`. | Engineering choice, not a measurement. Defining features are only the red-flag questions already in the gate. | Z4 knee |
| 3 | Knee differential | same | Which movement and which sub-region count for each condition (for example `knee_front` for kneecap pain). | Taken from where the sources place each problem. | Z4 knee |
| 4 | Question banks | `shared/structure_type_bank_{knee,ankle,lumbar}.json` | The signed weights per answer. | Copied from the shoulder table, which was itself a placeholder. | Z5 |
| 5 | Urdu and Roman Urdu | all `ur` and `roman` strings written by Person A | Wording. | Machine-written. Needs a native speaker. | Z3, Z5, Z8 |

## Rules used for every provisional choice
- Danger conditions are always kept. A danger condition is shown to the doctor first when its defining feature is present.
- An unknown answer is never treated as "no".
- Nothing here is called approved or validated. No doctor's name is recorded.
- Only sources already in `shared/clinical_sources.json` are used.
