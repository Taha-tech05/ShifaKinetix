# Plan: pain trace and typed description

> **Status: PLAN ONLY. No code has been written.** Draft, awaiting clinician review. Demo only, not for real patients.
> Nothing here is clinically validated or approved. Owner sign-off is collected through PR 0 (section 15).
> Audio and voice input are out of scope.

## Snapshot this plan was written against

- The inventory and most of the code were read at `902289f`. Later checks used a working tree at `dfeda07`
  (`feature/taha-missing-structures`, PR #97).
- Since then, `develop` gained #93 (shared universal block, gate changes) and #96. **#93's code was not read.** Its file list showed no
  regional question bank change.
- **#95 (shoulder phrases) is now merged and was not re-read.** Recount the phrase numbers in section 8.
- **#97 (region maps and geometry) was open when this was written.** Recheck the map counts and classifier samples after it merges.

## Contents

1. Decisions
2. Conflicts and flags
3. Protected files
4. Inventory and gaps
5. Flow, flags and files
6. Pain trace
7. Typed description: flow
8. Screening, mapping and the hold
9. Offline behaviour and upload
10. Storage and contract
11. Consent
12. Doctor view
13. Failure and fail-closed behaviour
14. Test plan
15. PR 0 and delivery order
16. Unverified items
17. Open clinical questions

---

## 1. Decisions

| ID | Decision (made by Taha; Zaid and Saud review through PR 0) |
|---|---|
| C1(a) | The description's original text, translation, language and source go to the server and are stored for the doctor. The doctor sees the original first (right-to-left for Urdu), then the translation, labelled machine-generated and unverified. |
| C2 | Keep `shared/formats.md` v3: a phrase hit opens the fixed question, which counts as Not sure until the patient taps. The hold survives Back and restart. |
| C3 | Description covers all 13 regions: the universal phrase list (English, Urdu, Roman Urdu) plus regional lists where they are live. A hit maps to a fixed question in the region's bank. With none, show a "talk to a doctor" screen (see C9). The doctor sees "universal screening only" where there is no regional list. |
| Trace | All 13 regions. Store mesh name and sub-region per point, using a new snap function (not `subRegionFromPoint`). A zone ID only where data has one. |
| Approvals | Asynchronous, through PR 0. PRs 1 to 4 do not wait for it. |

## 2. Conflicts and flags

| ID | Flag | Handling |
|---|---|---|
| C4 | `CLAUDE.md` limits typed words to `/answers/match` and chat. This plan adds two description routes. | Needs sign-off in PR 0. C1(a) alone does not amend the rule. |
| C5 | #29 already landed as schema version 3. | The new fields need a new round, version 3 to 4. |
| C6 | The region tap happens **before** the red-flag questions, as `CLAUDE.md` requires. | Keep it. Order: tap, confirm, red flags, gate, SAFE, trace, description, existing next step. |
| C7 | The pain-zone step is on in every build (`PAIN_ZONE_STEP = true`), so it is not a dev-only model to copy. | New dev-only flags. |
| C8 | `docs/design/chat-reference/` is already tracked in git. | No changes under it in these PRs. `demo-video.mp4` and `mobile/.maestro/` stay untracked. |
| **C9** | **The "neutral talk to a doctor screen" conflicts with C2.** `formats.md` v3 rule 4: a hit that cannot be mapped shows the fixed escalation ("Please see a doctor now", Connect to a doctor, Rescue 1122). The chest and abdomen banks have **no `chest` question**, so typed chest pain there is unmapped. | **Recommend rule 4.** A softer screen weakens the response and changes the contract. The contract also says this path needs the doctor's approval. Blocks merging PR 7. **Not decided.** |
| **C10** | **Universal screening is very narrow:** only `chest` and `breathing` phrases. Only the shoulder has a live regional list, so in 12 regions other typed dangers are not detected. The server code says universal phrases alone are not enough to enable typed chat. | Description screening is a **separate function**. Do not change `READY_REGIONS` (it also gates chat, check-in and the matcher). Zaid and Saud accept the remaining risk in PR 0. |
| **C11** | The server detector drops universal phrases when the region's bank lacks the question. Reusing it would lose chest hits in chest and abdomen. | Description screening **detects first, then maps**. |
| **C12** | `enqueue()` in `intakeStore.ts` copies every payload into append-only `intake_event_history`, so queued text could never be deleted. | Description text takes no such copy; history holds only an event reference. On the server use a separate table, not context events. |

## 3. Protected files

This plan does not change `mobile/src/gate/*`, the answer model, or any existing gate rule or bank.

| Need | Protected change? |
|---|---|
| Version 4 contract and description text rules | **Yes: `shared/formats.md`.** All three owners. `Answer.rawText` stays phone-only. |
| Real phrase mapping file | **Yes: a new file in `shared/`.** PR 0 only documents its format. |
| Detector parity cases | Avoidable: fixtures under the mobile and server tests. |
| Releasing a hold through the current question review | **Possibly `src/gate/*`**, if a same-value tap cannot be observed. If so, stop and make it a separate approved task. |
| Hit audit (hash and length, required by v3) | The server's detector-hit table stores neither. A new audit table is possible. **If it needs `audit.py` or the audit triggers, that is a frozen-core change.** |
| New server tables | Changes `db.py`, which also holds the protected audit triggers. Do not change those triggers. |
| Answer model | No change. |

Any gate-folder, evaluator or answer-model change needs Zaid AND Saud in the PR.

---

## 4. Inventory and gaps

All 13 regions are enabled in the registry on `develop` as read. All are `draft`, and all have a region map, narrowing data and male and
female classification. The old `feature/region-registry` branch was not inspected.

"Soft tissue" counts map entries of kind `muscle`. These **include ligaments and capsules**, count left and right separately in some
maps, and are not muscle counts.

| Region | Narrowing muscles | Soft-tissue / bone entries | Sub-regions | Zone IDs | Pain-zone step |
|---|---|---|---|---|---|
| shoulder | 4 | 86 / 12 | 5 | 7, unprefixed; 5 map to sub-regions (`upper_arm`, `neck_side` do not) | Yes |
| knee | 12 | 68 / 12 | 10 | 12; 10 map (`spreads`, `elsewhere` do not) | Yes |
| ankle | 10 | 131 / 57 | 13 | 14; 13 map (`elsewhere` does not; there is no `spreads`) | Yes |
| lumbar | 9 | 48 / 17 | 7 | 15; 7 map (`spreads`, `elsewhere`, six `slr_*` do not) | Yes |
| neck | 5 | 28 / 9 | 6 | None | No |
| hip | 15 | 59 / 10 | 6 | None | No |
| elbow | 14 | 26 / 6 | 6 | None | No |
| wrist | 16 | 22 / 16 | 6 | None | No |
| chest | 8 | 29 / 39 | 6 | None | No |
| abdomen | 4 | 19 / **0** | 6 | None | No |
| calf | 8 | 44 / 4 | 6 | None | No |
| forearm | 18 | 38 / 4 | 6 | None | No |
| head | 12 | 24 / 54 | 6 | None | No |

The shoulder's zone-to-sub-region mapping is in `mobile/src/data/movements_shoulder.json`, not in its zone list. For neck to head,
sub-regions are generic: front and back, plus top and bottom, with inner and outer or left and right.

### Muscles listed in the narrowing files

- **Shoulder:** supraspinatus, infraspinatus, teres_minor, subscapularis.
- **Knee:** rectus_femoris, vastus_lateralis, vastus_medialis, vastus_intermedius, biceps_femoris, semitendinosus, semimembranosus, sartorius, gracilis, gastrocnemius, popliteus, tensor_fasciae_latae.
- **Ankle:** tibialis_anterior, extensor_digitorum_longus, extensor_hallucis_longus, tibialis_posterior, flexor_digitorum_longus, flexor_hallucis_longus, fibularis_longus, fibularis_brevis, gastrocnemius, soleus.
- **Lumbar:** multifidus, iliocostalis_lumborum, longissimus_thoracis, quadratus_lumborum, psoas_major, iliacus, gluteus_maximus, gluteus_medius, piriformis.
- **Neck:** sternocleidomastoid, scalenes, splenius_capitis, longissimus_capitis, trapezius_upper.
- **Hip:** gluteus_maximus, gluteus_medius, gluteus_minimus, tensor_fasciae_latae, piriformis, deep_lateral_rotators, psoas_major, iliacus, rectus_femoris, sartorius, adductor_longus, adductor_brevis, adductor_magnus, pectineus, gracilis.
- **Elbow:** biceps_brachii, brachialis, brachioradialis, triceps_brachii, anconeus, pronator_teres, supinator, extensor_carpi_radialis_longus, extensor_carpi_radialis_brevis, extensor_carpi_ulnaris, extensor_digitorum, flexor_carpi_radialis, flexor_carpi_ulnaris, palmaris_longus.
- **Wrist:** flexor_carpi_radialis, flexor_carpi_ulnaris, palmaris_longus, extensor_carpi_radialis_longus, extensor_carpi_radialis_brevis, extensor_carpi_ulnaris, extensor_digitorum, flexor_digitorum_superficialis, flexor_digitorum_profundus, flexor_pollicis_longus, extensor_pollicis_longus, extensor_pollicis_brevis, thenar_muscles, hypothenar_muscles, lumbricals, interossei.
- **Chest:** diaphragm, external_intercostals, internal_intercostals, innermost_intercostals, pectoralis_major, pectoralis_minor, serratus_anterior, subclavius.
- **Abdomen:** rectus_abdominis, external_oblique, internal_oblique, transversus_abdominis.
- **Calf:** gastrocnemius, soleus, tibialis_posterior, flexor_digitorum_longus, flexor_hallucis_longus, fibularis_longus, fibularis_brevis, popliteus.
- **Forearm:** pronator_teres, pronator_quadratus, supinator, brachioradialis, flexor_carpi_radialis, flexor_carpi_ulnaris, palmaris_longus, flexor_digitorum_superficialis, flexor_digitorum_profundus, flexor_pollicis_longus, extensor_carpi_radialis_longus, extensor_carpi_radialis_brevis, extensor_carpi_ulnaris, extensor_digitorum, extensor_digiti_minimi, extensor_indicis, extensor_pollicis_longus, extensor_pollicis_brevis.
- **Head:** masseter, temporalis, medial_pterygoid, lateral_pterygoid, digastric, geniohyoid, mylohyoid, stylohyoid, frontalis, corrugator_supercilii, orbicularis_oculi, occipitalis.

### Why most regions have no zone IDs

- The zone question follows a painful guided movement, and only the shoulder, knee, ankle and lower back have those.
  `docs/pending.md` task Z6 (zones for the other nine) is "not planned" and waits on a decision to give those regions movements.
- Zone IDs belong to **body areas** (for example `knee.front_thigh`), not to muscles. `shared/muscle_pain_zones.json` links muscles to
  areas. It covers knee (12), ankle (10) and lumbar (9) as unsourced textbook-anatomy drafts. The shoulder section is empty until the
  doctor fills it in (`docs/shoulder-pain-zones-proposal.md`). Nine regions have no section.
- That file lists typical pain locations, **not referral or radiation patterns**. No referral-zone data was found.
- Z6's reasoning predates the trace. A trace needs no movement, so zones could be used in all regions. **Recommendation:** start the
  trace with the current detail, and reopen Z6 only if the doctor says broad areas are not useful. Adding zones would not by itself fix
  wrong region labels.

### What `subRegionFromPoint` does today

- It resolves **all 13 enabled regions** to `{regionId, side, subRegionId}` or null. It returns no zone ID. Its "only the shoulder"
  comment is stale.
- The shoulder uses a radius and direction rule. The others use a radius sphere and the nearest sub-region box, so a point outside every
  box still gets a label. Overlaps go to the smallest radius-normalised distance.
- It ignores which mesh was hit.

A copy of this logic was run on **approximate male-model coordinates chosen by hand** (not confirmed surface hits, before #97):

| Sample point | Result |
|---|---|
| Mid or inner left upper arm | **lumbar, `low_back_side`** (just ahead of elbow `top`) |
| Upper back, midline | **abdomen, `top`** |
| Lower belly | **lumbar, `groin_front_hip`** |
| Mid front thigh | knee, `front_thigh` |
| Sternum, front of neck, mid forearm, toes | The expected region |

**It should not be used unchanged for a trace.** A path crosses these overlaps, and a wrong chest or abdomen label would also corrupt
any later doctor flag.

### Other gaps

- There is no thoracic or upper-back region. Whether upper-arm, thigh and hand coverage is correct is unconfirmed.
- Some map names looked misplaced at `902289f`, **not verified against mesh positions** (#97 may change this):
  abdomen had superior and inferior oblique plus trochlea (they sound like eye muscles); hip had adductor pollicis longus; forearm had
  names such as flexor digitorum longus and brevis (they sound like leg or foot muscles).
- `docs/pending.md` reports 45 narrowing structures in no region map. Not recounted.

---

## 5. Flow, flags and files

**Order:** region tap, confirm, red-flag questions, gate; **only if SAFE:** trace, description, then the existing next step (movements or
questions). Red-flag questions are unchanged, never LLM-worded, and have no Skip.

**Flags** (all need `__DEV__` and `EXPO_PUBLIC_DEV_ANIM=1`; off in release):

| Flag | Extra setting |
|---|---|
| `PAIN_TRACE` | `EXPO_PUBLIC_DEV_PAIN_TRACE=1` |
| `TYPED_DESCRIPTION` | `EXPO_PUBLIC_DEV_DESCRIPTION=1` |

With a flag off there is no route to the screen, and a direct link goes to the normal next step, still behind `SafeGuard`. The server
description routes have their own flag, off by default.

### Files owned by Taha (frontend)

Paths are under `mobile/src/` unless they start with another folder.

| File | Change |
|---|---|
| `trace/snap.ts`, `trace/state.ts`, `trace/store.ts` | New: snapping, reducer, in-memory store |
| `trace/contract.ts`, `trace/adapter.ts` | Typed interface and local fixture adapter |
| `trace/TraceControls.tsx`, `app/report/trace.tsx` | Screen, toolbar, list fallback |
| `description/contract.ts`, `adapter.ts`, `state.ts`, `DescriptionForm.tsx`, `DescriptionConsent.tsx` | New description client |
| `app/report/describe.tsx` | New screen |
| `components/body3d/Body3D.tsx`, `components/BodyViewer.tsx` | Optional draw mode; no change when the prop is absent |
| `ui/scene.ts`, `ui/SceneHost.tsx`, `app/report/_layout.tsx` | Trace stage and route sets |
| `app/report/safe.tsx`, new flow helper | Choose the next route by flags |
| `chat/config.ts`, `i18n/{en,ur,roman,nativeReview}.ts` | Flags and strings |
| `mobile/__tests__/` | Tests (`CLAUDE.md` assigns mobile tests to Zaid, so Zaid reviews) |

Each feature has one `adapter.ts`, so switching to the real contract changes one file per feature. The real adapter assumes the server
already implements the contract.

### Files that need Zaid or Saud approval

| File or area | Change | Who |
|---|---|---|
| `docs/review/trace-and-description-change-request.md` (PR 0) | The decision document | Both |
| `mobile/src/description/localDetector.ts` (outside `src/gate`) | TypeScript screening that reads the existing phrase file | Taha writes; both review |
| `mobile/src/flow/SafeGuard.tsx`, new `description/hold.ts` | Open-hit block | Both |
| `mobile/src/storage/intakeStore.ts`, `syncContext.ts`, `apiClient.ts` | Local persistence and upload | Zaid and Saud |
| `server/app/description_api.py` (new), `phrase_detector.py`, `llm.py` | Screening and translation | Saud |
| `server/app/store.py`, `report.py`, `api.py`, `db.py`, new migration | Storage, validation, report | Saud |
| `mobile/src/reports/doctorReport.ts`, `validation.ts`, `DoctorReportScreen.tsx` | Doctor-only data | Taha, with Saud |
| `shared/formats.md`, new mapping file | Version 4, mapping | All three |
| Phrase lists | Urdu and Roman Urdu, regional lists | Zaid |
| `docs/server-api.md`, `CLAUDE.md` | Routes and privacy rules | All three |

The phone's doctor report validator rejects unknown keys. **The phone must accept new optional keys before the server sends them**, or
the whole report fails. The patient report allow-list stays unchanged.

---

## 6. Pain trace

### Data and safety rules

- The trace is a structured fact only. It never affects the gate, care levels or any rule in `src/gate/*`.
- Unknown stays unknown. A missing, unfinished or `unknown` trace never means "no radiation".
- The patient never sees interpretation, referral patterns or a differential from the trace.
- Doctor-facing only. Any "crosses regions or touches chest, jaw or abdomen" flag is a **proposal** that needs the doctor. It would be a
  doctor-facing flag only, never a care-level change. It is not built.
- Narrowing hook only: `getTraceEvidence(): { strength: 'weaker_than_confirmed_tap', stops } | null`, with no caller and no scoring.

### Snapping (new pure function; `subRegionFromPoint` and tapping are unchanged)

1. Get every region candidate for the point.
2. Keep only candidates whose region map contains the **hit mesh**.
3. One survivor is resolved. Several are `ambiguous`, with all candidates kept. None is `unmapped`.
4. Ambiguous and unmapped points have null region, sub-region and zone. Never force a result.
5. Add `zoneId` only where existing data maps that sub-region to one. Otherwise the resolution is `sub_region`. Never construct an ID.
   The nine regions without zones always have `zoneId: null`.
6. Keep the raw point and mesh name so it can be reclassified later.

This may over-reject (for example a muscle listed only in a neighbouring region's map). **PR 1 must measure resolved, ambiguous and
unmapped rates on both models before any UI is built.** A mesh match is not proof the label is anatomically right.

### State

`idle`, then `drawing`, `review`, `confirmed`; `unknown` is reachable from any unfinished state.

- **Order:** stops keep drawing order. Merge only consecutive identical points within one stroke. A return to an earlier area stays.
- **Lifting the finger** starts a new stroke. A miss off the body also breaks the stroke. Never fill in or join a gap.
- **Origin and end:** the first stop is the origin; the last is where it travels.
- **Minimum:** at least two points or two list picks to confirm. One point does not mean "does not travel".
- **Limits (software policy, to tune):** sample every 12 dp or more; at most 64 points, 8 strokes, 12 stops. At a limit, stop accepting
  and say so. Never silently drop the end of the path.
- **Undo** removes the last stroke or list pick. **Clear** returns to idle.
- **Can't trace** clears the points and stores `unknown`, with empty arrays and null origin and end.
- **Review:** the path or zones are highlighted and the patient chooses Confirm or Adjust before anything is saved. Start and end have
  markers and text, not colour alone; theme colours only, no red.
- **The patient sees** only their path, the area tint and region labels: no muscle names, ambiguity candidates, patterns or advice.
- **Storage:** outside `useSession`, so the safety fingerprint and gate inputs do not change. Cleared on reset or a changed selection.
  Lost on app restart until a persistence change.

### Camera and gestures

- The picking body uses `Body3D`'s own `control` and gesture handler, not `cameraRig.ts` (that serves the movement stage). Extend `Body3D`.
- Explicit **Draw / Turn** toggle. Turn is today's behaviour. In Draw, one finger traces and rotation is locked, two fingers pinch to
  zoom, and a second finger cancels the current stroke.
- Front, Back, Left and Right buttons, at least 44pt. With reduced motion the view changes without animation.
- In Draw mode, replace the single pending tap with a sample queue processing a bounded number per frame. No view or layer change and no
  confirm until the queue is empty. Clear must also discard queued samples.
- `pickPack` tests triangles in JavaScript, so **60 fps is an unproven risk**.
- Draw the path with a capped set of markers. Markers show through the body today; check that back-side markers do not confuse.
- Disable competing sheet gestures in Draw mode.
- **Never call `setSelection`.** The default picking viewer does, and a changed selection affects the saved safety assessment. The trace
  branch must use `onRawPick`.
- **Scene reuse:** use the existing `SceneHost` and `BodyViewer`, with no extra canvas. The app already switches between the picking and
  movement viewers, and the safe screen shows no body, so transitions need a phone check.
- Add `trace` to the scene and body route sets, not to the tappable or blocked-region-open sets. The body stays hidden during red-flag
  questions.

### Accessibility fallback

- With a screen reader on, on request, or when 3D fails: ordered picks of region, side, sub-region, then Add.
- Show the numbered list with Start and End, plus Undo, Clear, Can't trace and Confirm. Announce each change.
- Build it from the registry and maps, not the shoulder-only fallback picker.
- List input stores **no points or mesh names**. Do not turn `approximatePointFor` output into patient data.

### Shape

```ts
type PainTrace = {
  state: 'answered' | 'unknown';          // key absent = not asked
  inputMethod: 'drag' | 'tap' | 'list' | null;
  bodyModel: 'male' | 'female';
  modelVersion: string;                   // gives raw points their meaning
  points: TracePoint[];                   // empty for list input and unknown
  stops: { seq: number; stroke: number; regionId: string | null; subRegionId: string | null;
           zoneId: string | null; resolution: Resolution;
           candidates?: { regionId: string; subRegionId: string }[] }[];
  origin: number | null;                  // seq of the first stop
  end: number | null;                     // seq of the last stop
};
type Resolution = 'zone' | 'sub_region' | 'ambiguous' | 'unmapped';
type TracePoint = {
  seq: number; stroke: number;
  x: number; y: number; z: number;
  meshName: string; layer: 'muscle' | 'bone';
  regionId: string | null; subRegionId: string | null;
  zoneId: string | null;                  // only from existing data
  resolution: Resolution;
  candidates?: { regionId: string; subRegionId: string }[];
};
```

The trace is a context-level object, **not an answer**. The current server stores unknown context keys without validation, so the phone
must not send it until server validation is merged.

---

## 7. Typed description: flow

`consent`, `editing`, `screening`, (on a hit) `answering the fixed question`, `review fields`, `done`.

- Offered after SAFE, in all 13 regions, only with consent and a working local detector.
- A Not sure or Skip control is allowed (this is not a red-flag question). Text already typed is kept and screened.
- The LLM only translates and may propose structured fields (onset, character, aggravating factors) as **closed choices**. Each needs its
  own patient confirmation. Unclear, rejected and untouched are all unknown, never "no". `TODO(Zaid + doctor)`: supply the choice lists.
  None are invented here; fixtures use obvious placeholders.
- The description never lowers care, never answers a red-flag question, and never writes into `session.answers`. In particular its
  `onset` must never become a gate onset input.
- Editing the text invalidates the translation, checks and confirmed fields. A late reply for older text cannot update the new draft, but
  **any hit it contains still sets the hold**.
- No verdict is shown, and nothing like "no danger found".
- The translation is doctor-only. Proposal labels come from the app's fixed strings, so no free model text reaches the patient. Anything
  that changes this must go through `server/app/text_filter.py`. Show "AI-generated, not a diagnosis" beside proposals.
- Urdu input is right-to-left.
- Maximum 500 characters (software policy), with a visible counter and no silent truncation.

### Relation to the write-in matcher

| | Matcher | Description |
|---|---|---|
| Reuses | | Detector first, instruction-text screen, strict JSON parsing, unclear fallback, patient confirmation, mock-model seam |
| Needs a server intake | Effectively yes, and it may create a **shoulder** intake if missing | The online screen needs none and creates none |
| Output | One option of one question | Translation plus optional closed-list proposals |
| Effect | A confirmed option can become an answer | Never answers a safety question |
| Retention | Keeps no copy | Stored for the doctor (C1(a)) |

The new routes must **not** copy the matcher's or chat's create-intake-if-missing behaviour (it can cause `409 REGION_MISMATCH` later).
Instruction-like text is still screened by the detector but not sent to the model.

---

## 8. Screening, mapping and the hold

### Screening

`screen(text, region)` applies the existing `chest` and `breathing` entries of `shared/red_flag_phrases.json` to every region, plus that
region's live entries (only the shoulder had any when read). It detects first, then maps. It runs on the original text and again on the
English translation. **Never rely on translation alone.** Hits are only ever combined: nothing removes a local hit.

Counted before #95 merged: `chest` 43 phrases and `breathing` 37, across English, Urdu and Roman Urdu. Urdu and Roman Urdu entries are
machine-written and not native-reviewed. **Recount after #95.** The unloaded S10 drafts stay unused unless Zaid reviews and promotes them.

**The detector is not complete.** `docs/pending.md` records ordinary danger wording that it misses, for example "I cant feel my legs"
and "my arm will not move" (as of before #95). A missed phrase cannot be fixed by translation alone.

| Region | Breathing topic | Chest topic | Doctor label |
|---|---|---|---|
| Shoulder | `breathing` | `chest` | Universal and shoulder phrase screening |
| Chest, abdomen | `breathing` | **Unmapped** | universal screening only |
| Other ten | `breathing` | `chest` | universal screening only |

Suggested longer label: **"universal screening only (chest and breathing phrases)"**, so a doctor does not assume wider coverage. The
shoulder also uses its other live mappings.

For development fixtures, apply the existing code's rule: use the same ID only when the region has that yes/no hard-stop question with
`true` as a danger answer; otherwise leave it unmapped. Do not substitute a similar-looking chest question.

### Mapping file format (for Zaid)

Proposed path `shared/description_phrase_map.json`. **Do not create it yet.** This shows the shape only; it adds no medical mapping.

```jsonc
{
  "schemaVersion": 1,
  "label": "draft, awaiting clinician review",
  "source": "<who wrote it and from what>",
  "topics": {
    "<topicId>": { "phraseEntryIds": ["<existing ID in red_flag_phrases.json>"] }
  },
  "regions": {
    "<regionKey>": {
      "screening": "universal_only | universal_and_region",
      "map": {
        "<topicId>": { "questionId": "<ID in this bank>", "value": "<its danger answer>" }
        // or: { "unmapped": true, "note": "<why>" }
      }
    }
  }
}
```

Loader rules:

- Reference phrase IDs; do not copy phrases.
- Every region lists each universal topic explicitly as mapped or unmapped.
- A mapped question must exist, support a fixed tap, and list that value as dangerous.
- A bad or missing mapping disables typed entry. It never silently drops a hit.
- Python and TypeScript use the same data and the same parity cases.
- `TODO(Zaid)`: decide whether any other chest or abdomen question handles the chest topic. Until then it stays unmapped.

### The hold

Opening the question is not enough: if the patient goes back, an earlier "No" could leave SAFE in place.

- A mapped hit opens its question. It creates no answer.
- Only a **new patient tap** releases it, including a tap on the same value. The existing gate then decides. Multiple hits need all
  their questions answered.
- The hold only adds caution. It is saved with the intake before navigation and survives Back and restart. Editing or deleting text does
  not remove it.
- `SafeGuard` and every resume, result, chat and upload path that does not pass through it must respect it.
- An **unmapped** hit also survives Back and restart. There is no question to release it, so this plan gives **no release for that
  intake**. Whether a new assessment carries it forward is open (section 17).
- A server red-flag result always takes priority.
- It is **not verified** that the current review route records a same-value tap. If it cannot meet these rules without gate-folder
  changes, stop: that is a separate approved task. Without a working hold, the description step stays unavailable.

---

## 9. Offline behaviour and upload

### Local save and screening

1. **Check the detector before enabling typing:** load phrases and mapping, compile, and run test cases for all three languages. If any
   step fails, **typed entry is disabled and the existing buttons work.** The safety questions are never disabled.
2. While the patient types, save a debounced local draft. A draft is not queued for upload.
3. On Check, **save the original before any network call**, marked `screening_pending`.
4. Run the local detector on the original.
5. In one local transaction, save the result and any hold, and queue the upload.
6. Only then try the optional online screening call.

- A restart with an unscreened draft screens it before protected screens continue. If that fails, they stay blocked and the patient is
  offered the safety buttons. How this block is released needs Zaid's and Saud's approval.
- Killing the app inside the debounce period may lose the last keystrokes. "No silent loss" applies **after a confirmed local save**.
  Also flush when the app goes to the background and on Check.
- If saving fails, keep the text on screen, say it is not saved, still run the local detector, and send nothing.
- If the detector fails after typing, keep the text, disable further typing and use buttons. Do not record a completed check.

### Unavailable is never "no hit"

```ts
type Check =
  | { status: 'run'; hitQuestionIds: string[]; unmappedTopicIds: string[] }
  | { status: 'unavailable' }      // deliberately no hit arrays
  | { status: 'not_needed' };      // only where translation is not required
```

- Offline records start with a null translation, and server-original and translation checks `unavailable`.
- Translation failure, timeout, invalid output or interrupted processing stays or becomes `unavailable`.
- A server may track processing as pending internally, but every reader treats it as unavailable until complete.
- A failed translation never changes a hit on the original.
- Offline model-proposed fields stay unknown.
- **No reassurance copy:** no "checked, no danger", green tick or "nothing found".

`TODO(Zaid)`: approve the wording. Proposal: "Online checks are unavailable. Your text is saved on this phone." A standing safety
reminder also needs approved wording.

### Ordered upload

The description has its own queued event and route, `/sync/description`. Normal order:

`safety events`, then `description`, then `later hit-question tap`

Order matters: the server releases a hit only if the question is answered **after the server records the hit**.

Uploads currently start from the result, urgent and unclear screens, then retry while the app is open. The work must check that all
later events are queued and retried, including after a restart (the retry list is in memory).

**A description failure must never block a safety answer.** Today the queue stops at its first failed event, so a broken description
route could stop a later red-flag answer reaching the server. Proposed exception:

- Try events in order.
- If the description fails, keep and defer it, then continue with safety events.
- Count unsent safety events separately from unsent descriptions when deciding whether the safety upload is complete.
- Show that the description is still unsent. Never delete it before a valid acknowledgement.

This relaxes strict order only after a failure. If the description then arrives after the patient's tap, the server may hold the case
again; the phone sets that hold and asks again. That is more cautious, and the late marker explains it. A `descriptionPending` marker on
the safety context could tell the doctor that text may exist only on the phone (owners must approve it).

The acknowledgement must not wait for translation (the app's request timeout is 15 s; the model's is 20 s). The server saves and screens
the original, acknowledges, then translates separately. Pending translation needs a durable retry or recovery; an in-memory background
task can be lost on restart.

### Server re-screening and the late-hit marker

The server **always screens the received original itself**, generates its own stored translation and screens that too. It does not trust
phone-supplied checks or translations as server results. An online preview and the stored translation may differ.

Proposed doctor-only marker:

```ts
lateHits: {
  topicId: string;
  questionId: string | null;                  // null = unmapped
  phraseEntryId: string;
  language: 'en' | 'ur' | 'roman';
  foundBy: 'server_original' | 'server_translation';
  detectedAt: string;
  reportedByPhone: boolean;
  questionStatus: 'awaiting_tap' | 'tapped_after_detection' | 'unmapped';
}[]
```

"Late" means found by the server after upload. `reportedByPhone` separates a repeat of a local hit from a new one. Only the server writes
the marker, deduplicated across retries.

- **Mapped:** use the existing server hit hold and return the opened question IDs; the phone applies the same question-first rule. For
  hits found after asynchronous translation, the phone needs a defined status fetch with retry.
- **Server CLARIFY:** today it may send the patient straight to the unclear screen. The local open-question hold must let them answer the
  fixed question first. A server red flag still wins.
- **Unmapped:** do not put a made-up or missing question ID into the existing hit table (it could create a hold nobody can answer, or an
  invalid answer). Store the unmapped marker separately; the phone applies the C9 screen when it receives it.

**Not decided (do not invent policy):** whether an unmapped hit also holds the server verdict, creates a doctor thread or notifies
anyone. A report marker alone alerts nobody. If the app never reconnects or the patient never returns, the doctor or patient may not
learn of a late hit. `docs/pending.md` (S-B) also records that red flags from sync create no doctor thread.

---

## 10. Storage and contract

Needs a new round, `schemaVersion` 3 to 4, agreed with Zaid and Saud. Until then the client uses local fixtures behind the adapters.

```ts
type TypedDescription = {
  source: 'typed-description';            // not Answer.source (those values use underscores); owners may rename
  rawText: string;
  language: 'en' | 'ur' | 'roman' | 'unknown';
  translation: string | null;             // null = unavailable
  localCheck: Check;
  serverOriginalCheck: Check;             // server-owned once stored
  serverTranslationCheck: Check;          // server-owned once stored
  hitQuestionIds: string[];
  unmappedTopicIds: string[];
  coverage: 'universal_only' | 'universal_and_region';
  fields: Record<'onset' | 'character' | 'aggravating',
    { state: 'confirmed' | 'unknown'; values: string[] }>;   // unknown => []
  consent: { version: string; agreedAt: string };
};
```

Exact field shapes are a proposal for PR 0.

- Keep the text out of answers, context events, append-only history, logs, errors, audit rows and analytics.
- `POST /description/screen` (optional, online): takes `{text, lang, region}`; returns support, original hits, translation, translation
  hits, language and proposals. Creates no intake, stores nothing.
- `POST /sync/description`: stored delivery. The server validates intake ownership, region, consent, length and idempotency.
- Both need patient sign-in and a rate limit on the screen route. "No server session" is read as **no existing server intake**.
  `/sync` delivery must not be rate-limited in a way that blocks safety events.
- The local detector and hold work without sign-in or network.
- Version 3 requires every hit to be audited with a hash and length only. How a local or pre-intake hit is queued and audited must be
  defined (section 3).
- A separate server table makes deletion **possible** but provides no deletion route or retention policy. Encryption of phone and server
  storage, and backups, are unverified. The demo configuration can allow local HTTP, so do not claim secure transport.

---

## 11. Consent

**Release-blocking and open:** retention, deletion and withdrawal.

### Files (under `mobile/src/`)

| File | Change |
|---|---|
| `description/DescriptionConsent.tsx` (new) | Separate opt-in before typing |
| `app/report/describe.tsx` | Show consent and a decline path |
| `i18n/en.ts`, `ur.ts`, `roman.ts` | Strings below and corrections |
| `i18n/nativeReview.ts` | Mark Urdu and Roman Urdu as awaiting review |
| `app/consent.tsx` | Uses the corrected strings |
| `app/about.tsx` | Uses the corrected privacy string |
| `store/settings.ts` | Versioned description consent |
| `app/(tabs)/profile.tsx` | Verify what sign-out does; add no deletion claim |

The existing consent is a yes/no setting and must not count as consent for this new use. Consent is versioned and recorded with the text.
Declining stores and sends no description, and the normal buttons continue.

The wording assumes this plan's implementation. Verify access and deletion behaviour before shipping it. Stating the retention gap does
not make it acceptable for release. Match the "Check" instruction to the final button label.

### English (`descriptionConsent`)

| Key | Wording |
|---|---|
| `title` | Before you type |
| `send` | If you type and press Check, your words will be sent to the demo server. If you are offline, they are saved on this phone and may be sent later. |
| `model` | The server may send your words to Groq, another company, for AI processing and translation. |
| `view` | A doctor can see your original words and any translation. People who manage the demo server may also be able to access them. |
| `retention` | We have not set a time limit for keeping this text, and the app cannot delete it yet. Signing out does not delete it. We have not checked how long Groq keeps it. |
| `demo` | This is a demo, not for real patients. Do not type your name or other personal details. Typing is optional. |
| `agree` | I agree, let me type |
| `decline` | No, skip typing |

### Urdu draft: machine-written, not native-reviewed

| Key | Wording |
|---|---|
| `title` | لکھنے سے پہلے |
| `send` | اگر آپ لکھ کر Check دبائیں تو آپ کے الفاظ ڈیمو سرور کو بھیجے جائیں گے۔ انٹرنیٹ نہ ہو تو وہ اس فون پر محفوظ ہوں گے اور بعد میں بھیجے جا سکتے ہیں۔ |
| `model` | سرور AI سے پروسیسنگ اور ترجمے کے لیے آپ کے الفاظ ایک دوسری کمپنی Groq کو بھیج سکتا ہے۔ |
| `view` | ڈاکٹر آپ کے اصل الفاظ اور ترجمہ دیکھ سکتا ہے۔ ڈیمو سرور چلانے والے لوگ بھی ان تک رسائی حاصل کر سکتے ہیں۔ |
| `retention` | ہم نے اس تحریر کو رکھنے کی مدت طے نہیں کی، اور ایپ سے اسے ابھی حذف نہیں کیا جا سکتا۔ سائن آؤٹ کرنے سے یہ حذف نہیں ہوتی۔ ہم نے یہ نہیں دیکھا کہ Groq اسے کتنی دیر رکھتا ہے۔ |
| `demo` | یہ ڈیمو ہے، اصل مریضوں کے لیے نہیں۔ اپنا نام یا دوسری ذاتی معلومات نہ لکھیں۔ لکھنا آپ کی مرضی ہے۔ |
| `agree` | میں متفق ہوں، مجھے لکھنے دیں |
| `decline` | نہیں، لکھنا چھوڑ دیں |

### Roman Urdu draft: machine-written, not native-reviewed

| Key | Wording |
|---|---|
| `title` | Likhne se pehle |
| `send` | Agar aap likh kar Check dabayein to aap ke alfaz demo server ko bheje jayenge. Internet na ho to woh is phone par save honge aur baad mein bheje ja sakte hain. |
| `model` | Server AI processing aur tarjume ke liye aap ke alfaz aik doosri company Groq ko bhej sakta hai. |
| `view` | Doctor aap ke asal alfaz aur tarjuma dekh sakta hai. Demo server chalane wale log bhi un tak pohanch sakte hain. |
| `retention` | Hum ne yeh text rakhne ki muddat tay nahi ki, aur app se isay abhi delete nahi kiya ja sakta. Sign out karne se yeh delete nahi hota. Hum ne yeh check nahi kiya ke Groq isay kitni der rakhta hai. |
| `demo` | Yeh demo hai, asli mareezon ke liye nahi. Apna naam ya doosri zaati maloomat na likhein. Likhna aap ki marzi hai. |
| `agree` | Main mutafiq hoon, mujhe likhne dein |
| `decline` | Nahi, likhna chhor dein |

**Open:** if consent is withdrawn after text is queued, should unsent text be cancelled? This needs a decision and a real control before
release. This plan does not promise withdrawal.

### Existing wording to correct (separate PR, not behind the flag)

These conflict with current behaviour or have no matching control that was found.

| Key | Problem | Proposed English |
|---|---|---|
| `about.privacy` | Says answers are not sent anywhere, despite automatic upload | This is a demo. Some answers are saved on this phone and may be sent to the demo server for a doctor to review. |
| `consent.p2` | Promises privacy without verification | This is a demo. Your answers may be sent to the demo server. Do not enter real patient information. |
| `consent.p3` | Promises withdrawal in Profile; sign-out was found, but no withdrawal or deletion control | You can sign out in Profile. Signing out does not delete information already sent. |

The offline-demo note (`offlineNote`, near line 81 of `i18n/en.ts`) says "nothing is sent to a server". **Check and correct it before
release:** automatic upload can sign in a demo patient. Not every offline-demo path was verified. Description upload must not use that
fallback for someone who chose offline demo mode. The Urdu and Roman Urdu replacements need drafting and native review in that PR.

---

## 12. Doctor view

Update `reports/DoctorReportScreen.tsx`, `reports/doctorReport.ts` and `reports/validation.ts`. A shared description card can later be
used in the doctor thread detail. The phone accepts the new optional keys **before** the server sends them.

Order:

1. **The patient's original words**, exactly as stored. Urdu right-to-left and right-aligned; English and Roman Urdu left-to-right.
2. **"Machine-generated translation, unverified"**, then the translation. If null, show **"translation unavailable"**.
3. Screening coverage, including **"universal screening only"** where it applies.
4. Check states; unavailable checks are shown as unavailable.
5. Late and unmapped hit markers.
6. Patient-confirmed structured fields, labelled "AI-generated, not a diagnosis".

Trace data (ordered zone IDs, raw points, origin and end) is also doctor-only. Never show reassurance for an empty hit list. Doctor
access stays behind the server-confirmed role (`RoleGate`, `useRoleApi`). Patient screens and reports expose no doctor-only fields.
Android right-to-left rendering needs a device check; do not assume a writing-direction style is enough.

---

## 13. Failure and fail-closed behaviour

### Trace

| Failure | Behaviour |
|---|---|
| Unknown or disabled selected region | Existing neutral unavailable screen |
| A path point matches no region | Kept as `unmapped`; no redirect, no guess |
| Several candidates | `ambiguous`; candidates are doctor-facing only |
| 3D fails or a screen reader is on | List input |
| Can't trace | `unknown` |
| Not shown, abandoned or unconfirmed | No saved trace; never "no radiation" |
| Offline | Works locally |
| Missing or changed model version | Do not reclassify or draw old points |
| Gate no longer SAFE, or a server stop | `SafeGuard` takes over |

### Description

| Failure | Behaviour |
|---|---|
| No usable local detector or mapping | Typed entry disabled; buttons work |
| Offline | Save and screen locally; online checks unavailable |
| Local hit offline | Hold at once and open the question, or the C9 screen |
| Sign-in, server, timeout, rate limit or translation failure | Keep text and local hits; unavailable, never no-hit |
| Malformed server reply | Do not use its proposals or translation; keep local hits |
| Local save fails | Keep text on screen, send nothing, still screen locally |
| Description upload fails | Keep and retry; safety events continue |
| App killed with an open hold | Restore it before protected content appears |
| Server finds a hit later | Mark it; open the mapped question, or apply the approved unmapped behaviour when the phone learns of it |
| Consent declined | No typed storage or sending; continue with buttons |
| Region server support missing | The server rejects the request; never treated as no-hit |
| Unfinished assessment | No new SAFE result |

---

## 14. Test plan

### Trace

- All 13 regions, both models, both sides where they apply, every sub-region: expected result and zone ID, or `sub_region` with no zone.
- Real pack-surface hits, especially upper arm, upper back, belly, thigh and every region boundary. Report ambiguous and unmapped rates.
  Box centres alone are not enough. Measure after #97.
- Every point uses mesh-aware snapping; no invented zones.
- Unknown mesh or region, off-body point, invalid coordinates.
- Order, backtracking, stroke breaks, limits, the one-point case.
- Undo, clear, adjust, confirm; queued samples cannot reappear after Clear.
- Can't trace gives `unknown`, empty arrays and null ends.
- List input gives ordered stops and no points.
- Draw never rotates or calls `setSelection`; Turn behaves as before.
- For every bank, gate output is deeply equal with no trace, an unknown trace, and a trace through chest, head or abdomen (both
  languages when version 4 lands). The safety fingerprint, answers, care level and narrowing output do not change.

### Offline and recovery

- **Airplane mode mid-typing:** the draft remains; Check saves before any attempted network call; online checks are unavailable.
- **Local hit fully offline** in English, Urdu and Roman Urdu sets the hold and opens the question.
- **Kill and restart** after the draft save, during screening, after the hit commit, with the question open and after Back: the hold
  survives.
- **No detector:** missing or invalid data and a throwing self-test disable typing; buttons work. Also a failure after text exists.
- No unavailable check serialises with empty hit arrays or displays clearance.
- A failed local save or transaction sends nothing and claims no completion.
- Offline then reconnect uploads in order, with one stored description and one set of hits after retries.
- A lost acknowledgement and a restart do not duplicate data.
- A failing `/sync/description` (404, validation error, rate limit, timeout) **does not stop a later red-flag answer**.
- A deferred description arriving after a tap creates the expected cautious hold and late marker; a new tap releases it.
- A translation hit after upload reaches the doctor marker, and the phone after its status fetch.
- Text never enters append-only phone history, context, audit or logs.

### Screening, safety and doctor view

- All 13 regions, `chest` and `breathing`, three languages, including unmapped chest hits in chest and abdomen.
- Shoulder regional phrases still work. Other regions load no drafts.
- Description screening leaves chat, matcher and check-in readiness unchanged.
- A hit found only in the original, and one found only in the translation, both work. A clean translation cannot cancel an original hit.
- Python and TypeScript parity: English, Urdu script, Roman Urdu, mixed scripts, Arabic letter variants, diacritics, zero-width
  characters, apostrophes, negation, the length limit.
- A server or model result never removes a local hit, writes an answer or lowers care.
- Going back, restarting or editing cannot bypass the hold. A fresh tap releases only that question.
- Model output cannot add a red-flag question ID, a "no", a care level or an unlisted field. Unconfirmed means unknown.
- Instruction-like text is still screened but not sent to the model.
- The online screen route creates no intake.
- The doctor view puts the original first, handles Urdu, labels the translation and shows "translation unavailable" for null.
- No patient screen or report shows doctor-only data.
- Declined consent creates and sends no text.

### Regression

- Each flag off, and both off: same routes, screens, selection, network calls and upload payloads. Corrected privacy text is a separate,
  intended change.
- With `__DEV__` false both stay off even with the variables set. The server flag is off by default.
- All flag combinations, exact and region mode, and the SOON care level.
- The shoulder flow, pain-zone step and tap picking are unchanged.
- Run the mobile and storage tests, typecheck, lint, server tests, Ruff and all `CLAUDE.md` cross-checks on current `develop`. Add a
  phrase-parity check.

---

## 15. PR 0 and delivery order

### PR 0 (minimal)

Adds **only** `docs/review/trace-and-description-change-request.md`, one decision table with separate Zaid and Saud approval boxes.
(That file is not written yet; this plan is its source.)

| Item | Decision |
|---|---|
| A: data use | C1(a), both new routes, patient sign-in, and the required `CLAUDE.md` and `formats.md` amendments |
| B: version 4 | Description and trace shapes, check states, consent fields, doctor-report fields |
| C: screening | Universal topics, mapping format, C10 risk, detect-before-map |
| D: C9 | The existing escalation (recommended), or a changed contract with neutral wording; unmapped hold and server behaviour |
| E: offline | Hold recovery, non-blocking upload, `descriptionPending`, late-hit marker, status fetch |
| F: storage and consent | Separate table, no append-only text, proposed wording; retention, deletion and withdrawal gaps |
| G: protected files | Audit approach, database and `shared/` changes, the possible gate-folder issue |

PR 0 changes no code, `shared/` or `CLAUDE.md`. Items can be approved separately, and approval is recorded before dependent work merges.
Doctor questions stay marked open: an owner's approval is not doctor approval.

### Order

**PR 0 and PR 1 can start in parallel. PRs 2 to 4 then stack without waiting for PR 0.** Normal code review and merge order still apply.

Start from a freshly updated `develop`, not the #97 branch. If PR 1 starts before #97 merges, update it afterwards and repeat the
coverage measurements. If it needs #97's code, label it as stacked.

| PR | Branch | Content | Author, reviewer | Merge dependency |
|---|---|---|---|---|
| 0 | `feature/taha-trace-desc-proposal` | Decision document | Taha, Zaid and Saud | none |
| 1 | `feature/taha-trace-snap` | Mesh-aware snapping and coverage | Taha, Zaid | no PR 0 dependency |
| 2 | `feature/taha-trace-state` | Trace state, fixtures, dev flag | Taha, Saud | 1 |
| 3 | `feature/taha-trace-draw` | Draw/Turn gestures | Taha, Saud | 2 |
| 4 | `feature/taha-trace-screen` | Trace screen and accessible list | Taha, Zaid | 3 |
| 5 | `feature/taha-description-screening` | Phone screening, runtime mapping, parity | Taha, Zaid and Saud | A, C |
| 6 | `feature/taha-description-hold` | Local storage, queue entry, hold, recovery, audit | Taha, Zaid and Saud | 5; D, E, G |
| 7 | `feature/taha-description-screen` | Description and consent UI, fixture only | Taha, Zaid | 6; C9 and F; PR 4's route helper |
| 8 | `feature/taha-doctor-description-view` | Doctor view accepts optional new fields | Taha, Saud | B |
| 9 | `feature/saud-description-server` | Routes, storage, screening, translation, late hits | Saud, Zaid | 8; A to G; split if too large |
| 10 | `feature/taha-description-upload` | Non-blocking upload and status fetch | Taha, Zaid and Saud | 6, 9 |
| 11 | `feature/taha-extras-live-adapter` | Real adapters, still dev-only | Taha, Saud | 4, 7, 10 |
| 12 | `fix/taha-privacy-wording` | Correct existing consent and privacy text | Taha, Zaid | independent; native review recorded when done |

- All PRs target `develop`, use merge commits, keep branches, and say when they are stacked.
- Where two reviewers are named, both must review.
- PRs 5 onwards may be prepared while approval is pending, but cannot merge without it.
- The mapping file and format changes go in an explicit owner-reviewed PR **before** their consumers.
- Persisting the trace server-side depends on item B and PR 9.
- Keep `demo-video.mp4`, `docs/design/chat-reference/` changes and `mobile/.maestro/` out of every PR.

---

## 16. Unverified items (include in the relevant PR descriptions)

### Code and design

- #93's current code and its effect on this plan.
- #95's phrase changes (merged, not re-read) and #97's map and geometry changes.
- Whether a same-value question review is saved and observable.
- All resume, upload and result paths that could bypass a hold.
- Upload retry after restart, the status fetch after translation, and server translation recovery.
- Support for the local hash and audit; any new dependency needs approval.
- Server request logging, storage encryption, backups, doctor access scope and Groq retention.
- Consent setting persistence, offline-demo behaviour and exact sign-out effects.
- Phone and server transaction behaviour and the new table design.
- Parts of `SceneHost`, storage, the report and server code were read only in part; `MovementStage` and the doctor report screen were
  not fully read.

### Device and build checks (none done)

- TalkBack for trace, consent, description and held questions, including switching it on mid-trace.
- Urdu and mixed-direction text on patient and doctor screens; native-speaker review of new strings.
- 200% font, 44pt targets, reduced motion, the Android keyboard covering the input.
- 60 fps while tracing on a real phone with both models; memory and scene transitions.
- Draw against orbit, pinch, sheet and system back gestures.
- Airplane mode, app kill and restart, offline local hits.
- Hermes support for Unicode normalisation and the detector's regular expressions; JavaScript and Python lower-casing can differ.
- Region boxes and camera framing, which `docs/pending.md` says have never been checked on a phone.

No tests, typecheck, lint or build were run for this plan. The 3D meshes were not opened. `docs/pending.md` says CI is not starting
because of GitHub billing (not checked); a local run is not a CI pass.

---

## 17. Open clinical questions for the orthopedic doctor

**Every item is draft, awaiting clinician review.**

1. For an unmapped hit, is the existing "see a doctor now" screen right? What should happen for typed chest pain in the chest and
   abdomen regions?
2. Is any existing fixed question right for that chest topic? No mapping is assumed.
3. Is description entry acceptable where only chest and breathing phrases are screened? Which regional dangers must be added first?
4. How long does an unmapped hold apply? Should it carry into a new assessment, and who may close it?
5. Should a late or unmapped hit create a doctor thread or notification? Who must act, and how quickly?
6. What happens if the patient never reconnects or never answers a late-opened question?
7. May the flow continue after a local check when online checks are unavailable? What safety wording should be shown?
8. Are hits from negated or past-event phrases right under the question-first rule?
9. Which closed choices should onset, character and aggravating factors use?
10. How should a description that disagrees with a fixed answer be shown, without overriding it?
11. Is "first point is the start, last is where it travels" meaningful for branches, spread areas or several separate pains? Is a
    separate "my pain does not travel" answer needed?
12. Are broad areas enough for regions without zones, and is an upper-back region needed?
13. Which cross-region, chest, jaw or abdomen trace paths should get a **doctor-only** review flag? How should ambiguous or broken paths
    be treated? None changes the care level. Under this plan the patient gets no extra advice from such a trace: is that acceptable, or
    should a fixed red-flag question change in a separate gate task? The abdomen bank does not ask about chest pain.
14. If trace evidence is ever scored, how should it compare with a confirmed tap? No scoring is planned until referral data exists.
15. How should unfinished records with a warning sign be handled and kept? (D11 in `docs/pending.md`.)

Retention, deletion and consent withdrawal also need **project and privacy decisions**; clinical review alone will not settle them.
