# Proposal: optional "pain location" on Mode B movement answers

Status: server side IMPLEMENTED on branch `feature/saud-rag-corpora` (all inert until the two data files below are filled in).
Format still needs agreement from Taha (mobile), Zaid and the doctor (clinical numbers). `shared/formats.md` is frozen, so it is not edited until then.
Demo only, not for real patients. All clinical content is draft, awaiting clinician review.
Checked against the merged `develop` (server `session_gate.py`, `store.py`, `narrowing.py`).

Taha builds the UI as a dev-only stub until this is agreed. Nothing here changes the answer model yet.

## What the server does today (verified by tests)

| Part | Behaviour with an extra `painZones` on a movement |
|---|---|
| `/sync/context` | Accepts it and stores the whole snapshot as sent. No schema rejects it. |
| Gate (`evaluate_session_gate`) | Ignores it. It reads only `movementId`, `state`, `unableToDo` of movements (and `painful`/`weak` only to validate them). |
| Narrowing and ranking | Never see it: `store.usable_movements` rebuilds each movement with a fixed set of keys, so it is dropped. |

So the field is already safe to send. The proposal below is what is needed to make it useful.

## 1. The field

Add two optional fields to the movement result (format 3 in `shared/formats.md`, currently "frozen", so this needs agreement from A, B and C). camelCase to match the rest of that file, so `pain_zones` becomes `painZones`.

```json
{
  "movementId": "forward_raise",
  "painful": true, "weak": false, "unableToDo": false,
  "measuredAngle": 95, "state": "answered",
  "painZones": ["front_shoulder", "upper_arm"],
  "painZonesState": "answered"
}
```

| Situation | `painZones` | `painZonesState` |
|---|---|---|
| Old answer, or location not asked | absent | absent |
| Patient said "not sure where" | absent or `[]` | `"unknown"` |
| Patient picked zones | `["front_shoulder", ...]` | `"answered"` |

Zone ids come from one closed list, `shared/pain_zones_shoulder.json`, owned by Taha (the ids come from the 3D model).

Server rules (new, in `usable_movements`; a bad location is dropped and listed in `movementsNotUsed`-style output, it never blocks the movement itself, so the sync queue is never stuck):
- only kept when `painful` is `true` and `state` is `answered`;
- every id must be in the closed list; at most 5; `"unknown"` means no ids.

**Backwards compatible:** both fields are optional; old clients do not send them; old stored snapshots have neither.

### Storage, sync, audit
- **Device (SQLite):** the movement object is already stored as JSON in the context snapshot, so no new column is needed unless Taha stores movements in separate columns (then two nullable columns, additive migration).
- **Queue and sync:** travels inside the movement exactly as stored. Omit when empty (do not send `null`), so old payloads stay byte-for-byte identical.
- **Audit:** the context snapshot is stored verbatim. When location changes a ranking, the narrowing `reason` string says so, and the doctor report shows the zones.

## 2. How scoring uses it (matches `narrowing.py`)

Today: `score = matched_weight / total_weight`, and an unknown movement stays in the denominator. If location were added as another weighted item, **"unknown" would lower the score like a "no"**. So location is NOT a weighted item.

Proposed: a separate bonus applied after the ratio.

```
bonus(muscle) = 0                                   if location absent or unknown
              = min(CAP, STEP x matching zones)     if location answered
```

- Only muscles that are **already candidates** (`positiveMatch` and score >= `minConfidence`) get a bonus. Location can never create a candidate from nothing.
- **Clusters are decided on the base scores**, so location never creates or removes a cluster. It only re-orders candidates inside the result.
- **No penalty in v1.** Pain refers (a shoulder problem can hurt in the upper arm), so a non-matching zone adds nothing.
- Output confidence = `min(1.0, base + bonus)`, rounded as today.
- **`CAP` must stay below `clusterMargin` (0.1)**, so location can reorder near-ties but can never overturn a clear lead. Suggested start for discussion: `STEP = 0.02`, `CAP = 0.05`. These are Zaid and the doctor's numbers.
- Each muscle's typical zones live in a Zaid-owned file (`shared/muscle_pain_zones.json`), draft until the doctor reviews it.
- Ranking (`ranking.py`, the doctor-only differential) does not use location in v1.

## 3. Gate parity (location must not change the verdict)

- The gate never reads `painZones`. Rule for everyone: never put a location in an answer's `value`, and never add a gate rule keyed on it.
- Tests in `server/tests/test_gate_ignores_pain_zones.py` (256 cases) prove, with the real `evaluate_session_gate`: location on answers, on movements (including with a failed movement) and an unknown location all give the identical verdict, and a real `/sync/context` round trip keeps the verdict while storing the field.
- Taha adds the same check in TypeScript (`sessionAdapter.ts`) so the parity script covers it.

## 4. Movement-triggered numbness or tingling

It goes through the **same canonical questions and the same `/sync/answers` + gate path** as every other answer. There is no second path, no movement field and no pain zone for it. Real ids (`shared/questions_shoulder.json`): `sensation` (gateway), `numb` (yes/no, hard stop), `tingling` (choice, hard stop).

What the gate does today (verified by tests in `test_pain_zones.py`):
- `numb` / `tingling` are only **asked** when the gateway `sensation` is yes or "not sure". An unasked question fires nothing.
- So when the patient reports numbness during a movement, the app must **re-answer `sensation` = yes** (and then `numb` / `tingling`). The gate then asks the detail questions (`M_numb`, `M_tingling`, so CLARIFY), "not sure" on them can never be SAFE (`U_numb`), and "yes" fires the hard stop. The latest answer to a question wins, so re-answering is allowed.
- A lone `numb` = yes is also enough to fire the hard stop (RED_FLAG), whatever `sensation` says.
- **Edge to decide (Zaid / A):** a lone `numb` = "not sure" after `sensation` = No stays SAFE, because `numb` is not asked. That is the existing frozen design, not changed here. The app should therefore re-answer `sensation`, as above, instead of sending only `numb` = not sure.
- **Not done on purpose:** making narrowing-phase numbness a re-opening signal. The team already decided the opposite (`structure_numb_tingle_not_signals` in `shared/app_signal_test_cases.json`: Q_ST_NUMB / Q_ST_TINGLE do not re-open safety questions). Changing that edits the frozen `session_gate.py` and needs A and C.
- Optional `"source": "movement:forward_raise"` on that answer for the audit log waits for the pending answer-format change. Tests show an answer tagged this way gets the same verdict.

## Who decides what

| Who | Decision |
|---|---|
| Taha | Accept the fields; replace the placeholder `shared/pain_zones_shoulder.json` with the 3D model ids; mirror in TypeScript: the same bonus in `mobile/src/narrowing/scoring.ts`, the same validation, a parity case in `scripts/check_gate_parity.py`/`check_app_signal_parity.py`; re-answer `sensation` when numbness is reported mid-movement. |
| Zaid + doctor | Fill `shared/muscle_pain_zones.json` (muscle to typical zones; empty on purpose until then), confirm `step` 0.02 and `cap` 0.05 (the server refuses to start if cap >= clusterMargin), decide the `numb` "not sure" edge above. |
| Saud | DONE on the server: `app/pain_zones.py` (validation), `store.usable_movements` carries it, `narrowing.py` applies the capped bonus, doctor facts show it, 28 tests + 256 gate-parity cases. |

## 5. Other regions and `not_asked` (server, after Zaid's #28)

Draft, awaiting clinician review. Nothing here changes `shared/formats.md` or the gate.

- **One zone list per region.** The shoulder keeps `pain_zones_shoulder.json` and its ids (`front_shoulder`). Knee, ankle and lumbar read `pain_zones_<region>.json` (ids start with the region: `knee.front_thigh`), listed in `muscle_pain_zones.json` under `regions`. A location is checked against the list of ITS region only, so a knee id is never accepted as a shoulder or ankle location, and no id may belong to two regions (checked when the server starts).
- **`painZonesState` has a third value, `not_asked`.** It behaves exactly like `unknown`: it keeps no zones, scores nothing, and never lowers a muscle. Zones sent together with `unknown` or `not_asked` are dropped. (Agreed by Zaid and Saud; Taha still to confirm.)
- **Narrowing is region-aware.** `narrow(results, region="shoulder")` reads `narrowing_<region>.json` for every region that has one (13 regions today) with the same scoring code. An unknown region, or a movement id from another region, is a `ValueError`. The default is the shoulder, so every existing caller is unchanged.
- **The cap still holds for every region:** the bonus (step 0.02, cap 0.05) stays below each region's `clusterMargin`, is added after the ratio, and only to muscles already chosen. A test checks that the chosen set and the cluster flag are identical with and without location in every region.
- **Not yet reachable end to end:** the server's gate and answer sync are still the shoulder bank only, so a knee intake fails closed at the gate before it reaches narrowing. Making the gate path region-aware is a separate, safety-critical change (it touches the frozen core) and needs both A and C to approve.
