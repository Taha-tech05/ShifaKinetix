# Shoulder gate contract v2

Status: draft, awaiting clinician review. Demo only, not for real patients.

v2 (content `shoulder-3`, 2026-10-18) answers the supervisor's review: safety questions were repeated in the
middle of the flow, any single Yes was an emergency, and every patient got the same 20 questions. Sections
below "History" describe v1.0 to v1.2 and are kept for the record. Their counts and rule ids are superseded.

`shared/questions_shoulder.json` and `shared/gate_rules.json` are a versioned pair (schemaVersion 2). A clinical
source supports the symptom being screened; it does not validate this software policy, the points or the
thresholds. Both evaluators (`mobile/src/gate/evaluate.ts`, `server/app/gate.py`) implement this contract
independently and must give the same complete output on every shared case.

## Linked questions

Each question has a `tier`:

| Tier | Meaning | "Not sure" |
| --- | --- | --- |
| `hardStop` | Can stop the flow on its own (chest, breathing, unable, shape, numb, tingling, temperature, swelling, infection_risk) | Asks the fixed clarification; a second "Not sure" is CLARIFY and goes to the unclear screen |
| `gateway` | One opening question per topic (sensation, inflammation, illness) | Opens the topic's detail questions; never blocks by itself |
| `weighted` | Adds points (onset, redness, fever, systemic, cancer, pain_score, bilateral) | Counts half of the question's largest points; never blocks by itself |
| `context` | duration, side | Never asked by the safety check; never changes the result |

A question is **asked** when `required` is true, or when ANY clause of its `askWhen` matches an answered record
(`equals`, `in`, or `atLeast` with an optional `below`). `orUnknown: true` also matches a "Not sure" to that
question, so uncertainty opens details instead of skipping them. Bank order is the asking order; a linked
question waits until a question that opens it has been answered.

The eight always-asked questions are chest, breathing, onset, unable, sensation, inflammation, illness and
pain_score. `prefillFrom` names an earlier app answer that already answers a question (onset from
`Q_BASICS_HOW`, pain_score from `Q_BASICS_PAIN_NOW`). The questionnaire saves it from there as a normal
canonical answer with its outbox event, and shows it as already answered. The patient can still change it.

`deniedValue` is what an unasked detail question counts as when every answer that would open it was given and
none opened it (a gateway No, or a gradual onset for "changed shape"). Only doctor-side ranking and the app's
narrowing use it; the gate never needs it, because an unasked question fires nothing.

## Rules and care levels

Rules keep their `all` list of clauses, matched against any valid answered record (asked or not). Each rule has
exactly one of:

- `level`: a **hard stop**, `EMERGENCY` (chest, breathing) or `URGENT` (cannot move the arm, changed shape, no
  feeling, pins and needles that do not go away, a cold arm, bad swelling, fever with a red joint, infection risk
  with a red joint). Points never lower a hard stop.
- `points`: a **weighted sign**. Single clause only. Draft values: injury start, sudden start, very bad pain
  (8 to 10), hot to touch, fever, both shoulders, weight loss or night sweats, past cancer: 2 each. Strong pain
  (6 or 7), redness, pins and needles that come and go, a little swelling: 1 each.

`levels` in the rule file holds the thresholds: score at or above `SOON` (2) is SOON, at or above `URGENT` (4)
is URGENT. With these values every single sign on the NHS shoulder-pain urgent list is at least SOON on its
own, and any two of them are URGENT. The NHS page itself grades "see a GP" and "urgent GP or 111"; the
weighting is our software policy and needs clinician sign-off. See [triage-scenarios.md](triage-scenarios.md).

## Optional keys added in `schemaVersion` 3

Version 3 of [`shared/formats.md`](../shared/formats.md) adds optional keys: `source` and `rawText` on an answer, `painZones` and
`painZonesState` on a movement result, `region` on a sync event, and presentation keys on a question. **The gate reads none of them.**
It reads `questionId`, `type`, `value`, `state` and `clarificationAttempted` of an answer, and `movementId`, `state` and `unableToDo`
of a movement, and ignores every other key. `server/tests/test_answer_extra_keys.py` and `mobile/__tests__/answerExtraKeys.test.ts`
check that, for every region, an answer with the extra keys gives the same output as one without. An answer with `source: "not_sure"`
is still `state: "unknown"`, and an unknown answer to a key danger question still never gives SAFE. The phrase detector never creates
or changes an answer (see `shared/formats.md`).

## Order of evaluation and output

0. A region with no registered bank (or a bank argument that is not a registered bank): `RED_FLAG`, level `URGENT`, rule
   `REGION_UNSUPPORTED`, reason "No safety questions for this region; clinical review required.", `matchedAnswers`
   empty, source `docs/gate-contract.md`. This is checked first, so it never depends on the answers. It is never `SAFE`.
1. Malformed input, duplicate or unknown ids, wrong types or values: `RED_FLAG`, level `URGENT`, rule `INPUT_INVALID`.
2. Rules in file order: hard stops record their level, weighted signs add points.
3. Each uncertain weighted answer adds `W_<id>` at half points, in question order.
4. Each asked question, in question order: missing gives `M_<id>`; "Not sure" on a hard-stop question gives
   `U_<id>` (reason states whether the clarification was already attempted).
5. Verdict and level: a hard stop or score >= URGENT gives `RED_FLAG` with the highest level; otherwise any
   M_/U_ gives `CLARIFY` with level `null`; otherwise `SAFE` with level `SOON` or `ROUTINE`.

Output: `{verdict, level, score, firedRules: [{ruleId, matchedAnswers, source, reason, level? | points?}]}`.
A SAFE result may list weighted signs (each with points) and nothing else. Verdicts keep their v1 meaning for
every consumer: only SAFE permits narrowing; RED_FLAG and CLARIFY never do.

**SOON means: see a doctor in the next few days. Questions continue, the physical movement checks are skipped.**
ROUTINE is the full flow. SAFE at either level is only "no draft stop applies"; it is not a diagnosis.

## Follow-ups (session gate)

The session gate (`sessionAdapter.ts`, `session_gate.py`) asks again only for a **contradiction** with an answer
the patient gave, and adds `F_<id>`; a pending follow-up turns SAFE into CLARIFY and is listed beside danger:

- a basics answer (`prefillFrom`) that now differs from the saved canonical answer;
- unable = No, and after the whole set of six movements at least one answered movement could not be done.

Weak, painful, skipped or unknown movements, and the narrowing questions, are never safety signals. A
follow-up answered for the current evidence clears it (mobile: review token; server: answer received after the
evidence). New evidence needs a new answer.

## Safety properties (tested on both platforms)

- A more worrying answer never lowers the care level (ROUTINE < SOON < CLARIFY < URGENT < EMERGENCY).
- "Not sure" never gives a lower care level than the least worrying answer.
- A hard stop always wins over the points total.
- Every path the questionnaire can take to SAFE has answered or explicitly closed every hard-stop question.
- 51 canonical and 22 app-signal fixtures give identical complete outputs in TypeScript and Python; a second
  hand-written restatement of the contract matches 3000 random intakes.

## Regions

Every region uses this same contract and the same two evaluators; only the data differs. A region has
`shared/questions_<region>.json`, `shared/gate_rules_<region>.json` and `shared/gate_test_cases_<region>.json`
(the shoulder keeps its original names `questions_shoulder.json`, `gate_rules.json`, `gate_test_cases.json`).
Both evaluators list the regions in `BANKS` and take the bank as an optional argument
(`evaluate(answers, bank)`); without it they use the shoulder, so existing callers are unchanged. An answer to
a question from another region's bank is invalid and fails closed (`INPUT_INVALID`). `scripts/check_gate_parity.py`
checks every region in `BANKS`.

**Region lookup and failing closed (both evaluators, identical behaviour).** `bank_for(region)` (Python) and `bankFor(region)`
(TypeScript) return the registered bank or nothing; they never raise and never fall back to another region's bank (the
TypeScript lookup uses own keys only, so `constructor` or `__proto__` is not a region). `evaluate_region(answers, region)` /
`evaluateRegion(answers, region)` run the gate by region name. An explicit bank argument that is not a registered bank
(`None`/`null`/`undefined` from a failed `BANKS[region]` lookup, a name, or a made-up object) fails closed with
`REGION_UNSUPPORTED`; only calling with NO bank argument means the shoulder. The session gate takes the same region
argument (`evaluate_session_gate(..., region)` / `evaluateSessionGate(input, region)`): no argument is the shoulder, an
unregistered region fails closed before any input is read. A failed-movement follow-up (`F_unable`) exists only for a bank
that has the `unable` question. `scripts/check_gate_parity.py` checks that the session gate agrees with the gate on every
case of every region and that a list of unregistered regions fails closed identically in both languages.

**How an intake gets its region (app).** The region is the first part of the recorded region id (`shoulder_right_top` ->
`shoulder`, `mobile/src/gate/region.ts`). Nothing recorded at all is a legacy shoulder-only intake and gives the shoulder;
anything else that is not a registered region fails closed. **Server:** an answer or context event may carry an optional `region` (the registry key, e.g. `knee`); absent means the shoulder. The first event of an intake sets its region and it never changes (`409 REGION_MISMATCH`); a region with no bank is refused (`422 REGION_UNSUPPORTED`, nothing stored); `contentVersion` must be that region's bank version. The server then validates answers and runs the gate and the session gate with the intake's bank, and each audit row carries that bank's version. Agreed by A, B and C in `docs/format-proposal-region-and-universal-block.md`. Chat, check-in and write-in matching are shoulder-only for now (`409 REGION_NOT_ENABLED` for another region).

- **Knee (`knee-1`).** 21 questions, 22 rules (15 hard stops, 7 weighted). Ten questions are always asked; an injury
  opens the three Ottawa Knee Rule questions (age 55 or older, fibula-head and kneecap tenderness) and the two NHS
  sprains 999 questions (numbness or tingling, blue or cold skin), which are EMERGENCY. The swelling/redness/fever
  gateway opens its details. Sources: NHS knee pain (111 list), NHS DVT, NHS sprains and strains, Stiell et al. 1995
  and 1996. An injury alone carries no points; the Ottawa findings after an injury are hard stops. The tenderness
  items are examiner findings adapted to self-pressing and are not validated as self-assessment. Weakness or foot
  drop has no recorded source and is not asked. Cases: `scripts/build_knee_cases.py` (39, danger first).
- **Lumbar spine (`lumbar-1`).** 22 questions, 19 rules (8 hard stops, 11 weighted). Eleven questions are always
  asked. The NHS back-pain 999 list is EMERGENCY: chest pain, a serious accident, bladder or bowel change, and (opened
  by the leg/saddle gateway) symptoms in both legs, saddle numbness and sexual change; the Leicestershire Partnership
  NHS Trust leaflet adds severe leg weakness. NHS urgent signs (feeling unwell, severe sudden or quickly worsening
  pain, very bad pain) and the leaflet's urgent signs (a history of cancer, HIV, TB or inflammatory arthritis; night
  sweats or loss of appetite) are worth 2; see-a-GP signs (weight loss, worse at night, worse on coughing, a lump,
  upper-back pain) are worth 1. Weight loss is 1 on the NHS page but urgent in the leaflet; the milder value is kept
  and flagged for the doctor. Finucane et al. 2020 is background only. Cases: `scripts/build_lumbar_cases.py` (33).
- **Ankle and foot (`ankle-1`).** 18 questions, 19 rules (12 hard stops, 7 weighted). Thirteen questions are always
  asked; an injury opens the crack question and the two Ottawa Ankle Rule tenderness questions. After an injury the
  NHS sprains 999 signs (crack, changed shape, numbness, blue or cold skin) are EMERGENCY; without one, changed shape
  and blue or cold skin are URGENT and numbness is worth 1. Cases: `scripts/build_ankle_cases.py` (32).

- **Neck (`neck-1`).** 17 questions, 14 rules (10 hard stops, 4 weighted). Six questions are always asked. An injury
  opens the Canadian C-Spine Rule questions (age 65 or older, dangerous accident, tingling in the limbs, unable to turn
  the head halfway each way), which are URGENT; the low-risk factors of the rule are not used. The illness gateway opens
  the NHS meningitis 999 signs (stiff neck with light hurting the eyes, non-fading rash, confusion, fever with a very
  painful headache) as EMERGENCY. The pain score carries no points, because no neck source gives one. Cases:
  `scripts/build_neck_cases.py` (27).

- **Hip and groin (`hip-1`).** 23 questions, 19 rules (14 hard stops, 5 weighted). Eleven questions are always asked.
  The NHS hip-pain 999 signs are EMERGENCY: unable to walk or bear weight, severe pain (score 8 or more) after a fall
  or injury, and tingling or loss of feeling after an injury. The NHS urgent signs about the hip (swollen and hot,
  skin colour change, unwell with a high temperature) are URGENT; severe pain without a fall is worth 2 and each
  see-a-GP sign 1. There is no NHS groin-pain page, so the groin signs come from the NHS hernia page (a painful groin
  lump, or a lump with a bloated tummy, sickness, constipation, fever or confusion: URGENT) and the NHS testicle-pain
  page (sudden severe pain, pain with sickness or tummy pain, pain over an hour or at rest: EMERGENCY; a lump,
  swelling or change: URGENT). Cases: `scripts/build_hip_cases.py` (36).

- **Elbow (`elbow-1`).** 17 questions, 12 rules (7 hard stops, 5 weighted). Ten questions are always asked. The NHS has
  no elbow-only page, so the sources are the NHS elbow-and-arm-pain page and the Leicestershire Partnership NHS Trust
  elbow leaflet. Only the chest-pressure sign is EMERGENCY (a 999 sign); the NHS 111 and A&E or urgent-treatment-centre
  signs (pain on effort that eases at rest, severe pain that is hard to move, tingling or numbness, a snap or changed
  shape after an injury, swelling with a high temperature) are URGENT. Pain or difficulty moving after a fall, feeling
  unwell, a history of cancer, HIV, TB or inflammatory arthritis, and both elbows stiff in the morning are worth 2; pain
  lasting weeks is worth 1. Cases: `scripts/build_elbow_cases.py` (30).

- **Wrist and hand (`wrist-1`).** 24 questions, 19 rules (10 hard stops, 9 weighted). Fourteen questions are always
  asked. The NHS wrist, back-of-hand and palm pages have a 111 list but no 999 list, so only the universal chest and
  breathing signs are EMERGENCY. The NHS 111 signs (severe pain, cannot move or hold things, lost feeling, changed shape
  or colour, a very painful hot or red lump, a snap at injury) and the Leicestershire leaflet's A&E signs (reduced
  feeling in both hands with increasing clumsiness, swelling with fever) are URGENT. Feeling faint or unwell, the leaflet's
  urgent GP or 111 signs and pain or difficulty moving after a fall are worth 2; the NHS see-a-GP signs are worth 1.
  Cases: `scripts/build_wrist_cases.py` (37).

- **Chest wall (`chest-1`).** 14 questions, 11 rules (6 hard stops, 5 weighted). Eleven questions are always asked.
  Chest pain can come from the heart or lungs, so this is the strictest bank: every NHS 999 sign is EMERGENCY (sudden
  pain or discomfort that does not go away, pain spreading to the arm, neck, jaw, stomach or back, sweating, sickness,
  light-headedness or shortness of breath, difficulty breathing, a fast heartbeat or coughing up blood, sudden tearing
  pain with breathlessness or problems walking, seeing or speaking). Unexplained pain that has not gone away and
  chest-infection signs are worth 2; the NHS see-a-GP signs and a blistering rash are worth 1. Even when the gate is
  SAFE, the muscles of this region are flagged `visceralMimic` in `narrowing_chest.json` so the app routes them to a
  doctor instead of narrowing them as muscular. Cases: `scripts/build_chest_cases.py` (28).

- **Abdominal wall (`abdomen-1`).** 23 questions, 17 rules (14 hard stops, 3 weighted). Twelve questions are always asked,
  with three gateways (blood, blocked, pregnant or vaginal bleeding) opening their details. Every NHS stomach-ache 999
  sign is EMERGENCY (sudden severe pain, vomiting blood, a lot of blood from the bottom or black sticky poo, cannot pee,
  cannot poo or fart, a rash that does not fade, confusion or pale skin, difficulty breathing). The NHS urgent GP or 111
  signs (blood in the poo, pregnant, vaginal bleeding, suddenly much worse, diarrhoea or vomiting for days, pain that has
  moved to the lower right, a lump with pain, a bloated tummy, sickness or fever) are URGENT. Pain that is gradually
  getting worse or does not go away is 2 points (the appendicitis page says urgent, the stomach-ache page says see a GP;
  the doctor decides); persistent pain and a lump are 1 point each (a gateway answer can carry points). The abdominal
  wall muscles are flagged `visceralMimic` in `narrowing_abdomen.json`. Cases: `scripts/build_abdomen_cases.py` (39).

- **Calf (`calf-1`).** 14 questions, 10 rules (7 hard stops, 3 weighted). There is no NHS leg-pain page, so the sources are the NHS DVT page
  and the Leicestershire leg pain leaflet (CHS MSK 19). Leg symptoms with chest pain or breathlessness (a possible clot in the lung) and new
  bladder, bowel, saddle-area or sexual symptoms are EMERGENCY. The leaflet's A&E signs (sudden hot, red, swollen calf; cannot bear weight; severe
  pain after an injury) and the NHS DVT sign are URGENT. Worsening weakness, a history of cancer, HIV, TB or inflammatory arthritis, and feeling
  unwell are 2 points each. Nothing is asked about a calf tear or Achilles rupture (no recorded source). Cases: `scripts/build_calf_cases.py` (27).

- **Forearm (`forearm-1`).** 15 questions, 10 rules (5 hard stops, 3 weighted). There is no NHS forearm page, so the NHS elbow-and-arm pain
  page and the Leicestershire elbow leaflet signs are applied to the forearm (an adaptation flagged for the clinician). Chest pressure and
  breathing are EMERGENCY; arm pain on effort, severe pain that is hard to move, numbness or sudden weakness, a snap or changed shape after an
  injury, and swelling with a high temperature are URGENT. Cases: `scripts/build_forearm_cases.py` (27).

- **Head and jaw (`head-1`).** 31 questions, 27 rules (21 hard stops, 6 weighted). Twenty-one questions are always asked; a blow, fall or injury opens
  seven more about the head injury. Sources are the NHS headaches, head injury, TMD, stroke symptoms and meningitis pages. Every NHS 999 or A&E sign
  is EMERGENCY because a headache can come from the brain or its blood vessels (sudden extremely painful, seizure, face or body weakness or trouble
  speaking, loss of vision, drowsy or confused, a rash that does not fade, very high temperature or stiff neck, a head injury in the last 3 months, and
  the NHS head-injury 999 signs). The NHS 111 and urgent-GP signs are URGENT (vision problems, worse on coughing or bending, being sick, jaw pain when
  eating or a tender scalp, cannot eat or drink, sick or dizzy or on blood thinners after an injury). The TMD page puts ordinary jaw symptoms under
  'urgent GP appointment', so locking and frequent severe headaches are 2 points and clicking is 1 point, flagged for the doctor. The scalp, temple and
  eye muscles are flagged `visceralMimic` in `narrowing_head.json`. Cases: `scripts/build_head_cases.py` (48).

All regions are built with `scripts/region_cases.py`; `server/tests/test_gate_regions.py` and
`mobile/__tests__/gateRegions.test.ts` run the cases and the four safety properties for every region in `BANKS`.

## Content version

Older intakes (shoulder-2) fail closed (`INPUT_INVALID`) under shoulder-3 and need a new assessment. Their
outbox records stay on the device, unsent and undeleted, as before. The rule change needs A and C review.

## History (v1.0 to v1.2)


Status: draft, awaiting clinician review. Demo only, not for real patients.

`shared/questions_shoulder.json` and `shared/gate_rules.json` are a versioned
pair. A clinical source supports the symptom being screened; it does not
validate this software policy. This document is the source for software-only
completeness, integrity and uncertainty handling.

## Inputs

Answers retain `{questionId, type, value, state}`. Types are `yesno`, `choice`,
`number`, `duration`. `unknown` always has a null value. Answered yes/no values
are real JSON booleans, never strings or 0/1. Duration is a non-negative number
of days; number is a finite value in the question's bounds. Choice is one of
the declared option values. Optional `clarificationAttempted: true` records
that the fixed clarification was shown and answered. It is persisted locally.

The caller supplies the complete saved answers for one intake, not just the
latest answer. Never mix intakes or accept an LLM-generated answer as consent.

## Order of evaluation

1. Reject malformed records, duplicate IDs, unknown IDs, wrong types, invalid
   values and inconsistent states with `RED_FLAG`, rule `INPUT_INVALID`.
2. Evaluate all clinical rules, each an `all` list of exact equality clauses.
   A clause matches only a valid `answered` record. Preserve JSON rule order.
3. For each unconditionally or conditionally required safety question, in question order: missing becomes
   `CLARIFY` (`M_<id>`); unknown becomes `CLARIFY` (`U_<id>`); unknown after a
   clarification remains `CLARIFY` (`U_<id>`). The questionnaire routes persistent
   uncertainty to the unclear screen and withholds movements; uncertainty alone
   is not a positive clinical red flag. Users may explicitly review an answer.
4. Priority is `RED_FLAG`, then `CLARIFY`, then `SAFE`. Only a complete, valid
   safety screen without a match can be SAFE. Optional context unknowns do not
   create clearance or imply negative clinical answers.

`SAFE` means only that no draft gate rule fired. It is not a diagnosis or
assurance of safety. Neither CLARIFY nor RED_FLAG permits movements or AI.
Run again after every save and immediately before any downstream response.
Do not reuse a previous intake's SAFE result for follow-up symptoms.

## Output and parity

`{verdict, firedRules: [{ruleId, matchedAnswers, source, reason}]}`.
`matchedAnswers` contains question IDs in clause/question order; synthetic
missing-question rules name the missing ID. Integrity failure uses an empty
list. The reason is the rule description; synthetic reasons are fixed strings
defined in the TypeScript evaluator and asserted by shared fixtures.

Shared fixtures contain full expected outputs, danger cases first. C must
implement this contract independently in Python; the parity job compares the
entire output, including reasons, sources and rule order. Do not enable a
patient-facing flow until both implementations pass.

## Source provenance

`shared/clinical_sources.json` lists URLs, scope, retrieval date and limitations.
Each question and rule has a direct source URL and draft label. Validation
bounds for user-interface numbers are input constraints, not medical cutoffs.
Finucane is background for cautious assessment only. No LLM or invented
dataset is used to generate runtime safety questions.

## v1.1 integration change (2026-10-13)

Only the persistent_unknown canonical fixture changes verdict, from RED_FLAG to
CLARIFY. Rule matching and the 19 clinical rules are unchanged. A confirmed danger
still outranks uncertainty. C must match the updated complete outputs.

Broad app signals now request focused canonical follow-ups instead of forcing an
APP_REVIEW_* RED_FLAG. Explicitly saved follow-ups can resolve those signals;
old negatives cannot clear new evidence. See safety-integration.md for the local
acknowledgment contract. Raw context and review metadata require a separate server
transport contract; never trust a client acknowledgment as authorization.

## v1.2 conditional completeness (2026-10-13)

The shared content pair is now `shoulder-2`. There are 47 canonical fixtures.
`required: true` always requires an answer. Otherwise, a nonempty `requiredWhen`
list requires the question when ALL its clauses match valid, answered records
using strict equality. Missing or unknown trigger answers do not match. An empty
or absent list does not add a requirement. Evaluate completeness after clinical
rules and append M_/U_ reasons in question order, even when a clinical rule fires.

`infection_risk` remains optional unless `redness` is answered true. Then missing
risk gives M_infection_risk; unknown gives U_infection_risk and a fixed re-ask;
persistent unknown stays CLARIFY and routes to the unclear screen. An explicit
negative can allow SAFE only if the rest of the gate clears. A positive plus
redness fires the existing R_local_infection_risk. Redness alone adds no new
clinical RED_FLAG rule. This is draft software completeness policy, not a
validated diagnostic algorithm; the existing source and clinical-review label
remain attached to the question/rule.

Seven conditional fixtures supplement the original 40. fever_red_joint retains
RED_FLAG and gains M_infection_risk in its complete expected output. Both engines
must compare complete outputs, not verdicts alone. C must implement requiredWhen
as well as v1.1 uncertainty and the app follow-up contract.

Older saved intakes cannot be resumed under shoulder-2; start a new assessment.
Existing old-version outbox records are preserved, but the current client sync
stops at them rather than sending or silently deleting them. Explicit migration
or version-aware sync is still required with C. No automatic migration is claimed.
The shared version change requires A/C review before merge.

## The shared universal block (S6)

`shared/questions_universal.json` and `shared/gate_rules_universal.json` hold the universal danger questions (`chest`, `breathing`) and their
emergency rules (`E_chest`, `E_breathing`) once. A bank takes them with `"includes": ["universal"]` in its question file, or
`"includes": ["universal:breathing"]` for chosen ids. Both evaluators merge the block when the bank loads:

- The universal questions and rules come first, in the shared file's order, then the bank's own. Evaluation order, outputs and care levels are unchanged.
- A bank may override text only: `universalText` (`wording`, `clarification`, `source`, `sourceSection`, `adaptation`, `label`) and, in its rule file,
  `universalRuleText` (`description`, `source`, `label`). Type, tier, required, danger answers, rule conditions, levels and points cannot be overridden.
- An unknown include, an unknown or empty id (including a colon with nothing after it, or a stray comma), a forbidden override, or a question or rule listed both in the block and in the bank makes the bank fail to load (fail closed).
- `shared/universal_merge_cases.json` is tested by both `server/tests/test_universal_block.py` and `mobile/__tests__/universalBlock.test.ts`.

**Banks on the block:** `chest-4` and `abdomen-4` (ZD-2). Both take the full block. Each keeps its own `breathing` wording and source through
`universalText` and `universalRuleText`, so that question reads and fires as before. New for both: the `chest` question, asked first, and
`E_chest`: **Yes is an EMERGENCY** in these regions too, and "Not sure" asks the clarification and never gives SAFE. Draft, awaiting
clinician review. An intake saved under `chest-3` or `abdomen-3` cannot be resumed and needs a new assessment (see "Content version").
Its unsent upload records stay on the phone. The other regions move onto the block one at a time (Z7), each with its content version bumped.
