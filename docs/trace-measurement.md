# Pain trace: how well the snapping labels the body (first step of TA-9)

Draft, awaiting clinician review. Demo only, not for real patients. Measured 2026-11-29.

The code is `mobile/src/trace/snap.ts` (rules: `docs/trace-and-description-plan.md` section 6). **Nothing calls it.** There is no
trace state, drawing or screen.

## How it was measured
Rays on a 2 cm grid, straight from the front and straight from the back, on both body packs. The first soft-tissue surface each ray
meets is one point. All 13 regions, the app's own picker and maps. Run it again with `TRACE_MEASURE=1 npx jest traceSnap` in
`mobile/` (several minutes; the normal test run uses a coarse grid, so its numbers differ a little).

**What this does not show:** these are not finger taps; no phone was used; side views were not sampled; and a matching mesh is not
proof that the label is anatomically right.

## Results

| Body, view | Points | One area | of which with a zone id | Several areas | No area |
|---|---|---|---|---|---|
| male, front | 1181 | 54.0% | 22.0% | 35.1% | 10.9% |
| male, back | 1179 | 49.7% | 41.4% | 26.2% | 24.1% |
| female, front | 1020 | 51.3% | 20.8% | 39.3% | 9.4% |
| female, back | 1020 | 51.6% | 41.9% | 26.6% | 21.9% |

"with a zone id" is a share of all points. The plan's earlier male-model sample (about 51 / 35 / 14 from the front and 50 / 25 / 25
from the back, with the maps of #97) is close.

## Why points get no area
**In every one of these points, a region's geometry covers the spot, but that region's map does not list the muscle that was hit.**
None was outside all regions. The muscles hit most often (from the printed top ten of each view):

| Where | Muscles (mesh names, shortened) |
|---|---|
| Back, both bodies | **latissimus dorsi** (more than half of the unmapped back points on each body), epicranial aponeurosis, long head of biceps brachii |
| Front, both bodies | platysma (both sides), long and short heads of biceps brachii, epicranial aponeurosis, latissimus dorsi |

So the "no area" share is a map-coverage question. **Which region's map should list each of these is an anatomy decision (Zaid
reviews); no map was changed here.** The plan also records that there is no upper-back region.

## Pass mark: proposed, **not agreed**
`docs/pending.md` says to agree a pass mark before the screen is built. This is a proposal (software policy, not a medical measure):

1. On both bodies, front and back, at most **10%** of these points have no area. The other points have one area, or several that
   the patient chooses between at review.
2. On a set of points labelled by hand by someone who did not write the maps (for example 50 per body), the right body area is the
   one given, or among those offered, for at least **95%**. Every miss is listed.

**Today:** point 1 is met only for the female front (9.4%). The male front is just over (10.9%); both backs are far over. Point 2 is
not measured: no labelled set exists.

The share with one area is left out on purpose: about half. The plan's answer is that the patient chooses between body areas at
review, with "Not sure" kept unresolved. That changes "candidates are doctor-only", so **the team has to agree it** too.

## Next, in the plan's order
1. Team: agree the pass mark and the choose-at-review change.
2. Map coverage for the muscles above (Taha edits `mobile/scripts/region-defs.mjs`, Zaid reviews), then measure again.
3. Only then state, drawing, the screen and the accessible list. The trace stays on the phone until the server checks the field.
