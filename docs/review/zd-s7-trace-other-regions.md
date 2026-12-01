# A pain trace into another region (ZD-S7, decision S7)

Draft, awaiting clinician review. Demo only, not for real patients.

**State: the provisional decision in section 4 is approved by Zaid (2026-11-30). Not all six conditions are met, so the demo keeps the trace off. This note changes no code, rule or question.**
**Update 2026-12-01** (as recorded in `pending.md`; #124 is merged with its fix `c4359ff`): conditions 1 to 3 are done; 4 is shown by the code but **not checked offline on a phone**; for 5 no such string was added (SD-8 is not built); 6, the phone check, is **not done**. Sections 1 to 3 below were first read from #124 before that fix (commit `d129ad7`). Nothing was tried on a phone.

## 1. The gap

The order is: tap one spot, confirm, that region's red-flag questions, gate, and only if SAFE the trace. If the traced path goes
into another region, **that region's own red-flag questions are never asked**. A SAFE result covers the chosen region's questions
only. Every region asks the chest pressure and breathing questions, so those two are covered whichever region is chosen.

Hard-stop questions of each region besides those two (counted from the banks; some are asked only after another answer):

| shoulder | knee | lumbar | ankle | neck | hip | elbow | wrist | chest | abdomen | calf | forearm | head |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 7 | 13 | 6 | 9 | 12 | 12 | 6 | 11 | 10 | 17 | 7 | 7 | 21 |

They are not all different from each other, so this is not a count of what one patient would miss. Examples: a patient who chose
the shoulder and traces into the neck is not asked the neck's `dissection_signs`; one who chose the hip and traces into the lower
back is not asked about bladder or bowel changes or loss of feeling around the genitals or anus.

## 2. What #124 does about it

- **Patient:** fixed words after the trace and on the result screen (wording: `trace-wording-zd2t.md`). No care level changes.
- **Doctor:** the flags exist on the phone only. **No doctor sees them** until the server accepts them (SD-8). So the
  "doctor-facing flag" of decision S7 does not reach a doctor yet.
- The pain trace is **on** unless the build sets `EXPO_PUBLIC_PAIN_TRACE=0` (`mobile/src/trace/flag.ts`).

Limits of the warning, from `mobile/src/trace/candidates.ts`:
- A stop that could be the chosen region **or** another one does not raise "crosses regions".
- A stop with no area and no possible areas is ignored, so it raises nothing.
- Only a patient who picked an exact spot, chose "multiple muscles" and finished a trace can get a warning. Pain that travels
  but is not traced gets none. "Not traced" never means the pain does not travel.
- The warning comes after the safe result has already been shown. It was not checked how the two read together.

## 3. Choices

| | What | Safety | Cost |
|---|---|---|---|
| A | Ask the other region's red-flag questions after the trace and run the gate on them | Closes the gap | Gate-flow change in both evaluators and the session, a rule for combining regions, clinician input. Frozen and protected code: Zaid AND Saud. Not possible before the deadline |
| B | Keep the trace with fixed guidance, on conditions | The gap stays; the patient is told to see a doctor | The fixes below |
| C | Turn the trace off in the demo build (`EXPO_PUBLIC_PAIN_TRACE=0`) | No new path past the safety questions | The demo cannot show the trace (differs from DEC-4, "show everything") |

With the trace off, pain in other regions is still not asked about; the trace is what makes the app notice it.

## 4. Provisional decision

**B for the demo, only if all of these are true in the demo build. If any is not, use C.**

1. The new `guidanceOther` wording is in the app, in all three languages (Urdu and Roman Urdu stay marked not native-reviewed).
2. The warning no longer shows for a path wholly inside a chosen chest, abdomen or head (`trace-wording-zd2t.md`, section 1).
3. A stop that may be outside the chosen region also shows the warning, including one that could be either. Tests cover it.
4. The warning shows offline, on the trace screen and on the result screen, with the Rescue 1122 words.
5. Nothing says a doctor has been told or sees the flag until SD-8 is built and tested.
6. It is checked on a phone: the safe result and the warning together do not read as "all clear" for the other area.

This is a software decision for a demo, not a clinical one. It does not say the warning is enough for real patients. Choice A, or
a clinician's answer, is needed before any real use.

## Approval

- [x] Zaid approves the provisional decision (2026-11-30)
- [ ] Clinician answer (not asked; `docs/doctor-session.md` row 28)
