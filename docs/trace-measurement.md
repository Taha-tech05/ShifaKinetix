# Pain trace: how well the snapping labels the body (first step of TA-9)

Draft, awaiting clinician review. Demo only, not for real patients. Measured 2026-11-29.

The code is `mobile/src/trace/snap.ts` (rules: `docs/trace-and-description-plan.md` section 6). The state, the drawing, the screen
and the list are built on top of it (`mobile/src/trace/`, `app/report/trace.tsx`). The screen is off unless the build sets
`EXPO_PUBLIC_PAIN_TRACE=1`. The confirmed trace is stored in the local context queue, validated by the server and shown only in the
doctor report. It never affects the safety check. **None of it has been tried on a phone.**

## How it was measured
Rays on a 2 cm grid, straight from the front and straight from the back, on both body packs. The first soft-tissue surface each ray
meets is one point. All 13 regions, the app's own picker and maps. Run it again with `TRACE_MEASURE=1 npx jest traceSnap` in
`mobile/` (several minutes; the normal test run uses a coarse grid, so its numbers differ a little).

**What this does not show:** these are not finger taps; no phone was used; side views were not sampled; and a matching mesh is not
proof that the label is anatomically right.

## Results

First measurement (before the map changes below):

| Body, view | Points | One area | of which with a zone id | Several areas | No area |
|---|---|---|---|---|---|
| male, front | 1181 | 54.0% | 22.0% | 35.1% | 10.9% |
| male, back | 1179 | 49.7% | 41.4% | 26.2% | 24.1% |
| female, front | 1020 | 51.3% | 20.8% | 39.3% | 9.4% |
| female, back | 1020 | 51.6% | 41.9% | 26.6% | 21.9% |

In every point with no area, a region's geometry covered the spot but that region's map did not list the muscle that was hit.

**After the map changes (same points):**

| Body, view | One area | Several areas | No area |
|---|---|---|---|
| male, front | 59.8% | 37.1% | **3.1%** |
| male, back | 60.2% | 35.4% | **4.4%** |
| female, front | 56.3% | 41.1% | **2.6%** |
| female, back | 58.8% | 38.0% | **3.1%** |

## The map changes (`mobile/scripts/region-defs.mjs`). Zaid reviews the placements
| Region | Added | Where | Why |
|---|---|---|---|
| elbow | biceps brachii, triceps brachii, pronator teres (all heads), extensor digitorum | front, back, front and inner, outer | **A fault:** the elbow's own muscle list names them; the rule only matched names that start with the muscle's name |
| neck | upper (descending) trapezius | back, top | **A fault:** on the neck's own list (`back_top`) |
| neck | platysma, nuchal ligament | front and sides; back | in no map before |
| lumbar | latissimus dorsi | lower back, side | reaches the lower back; it is not on the lower back's ranked list, so no ranking uses it |
| hip | fascia lata | outer | the sheet over the outer thigh |
| head | epicranial aponeurosis | top, back | the tendon sheet over the skull, in no map before |

These also change which structures light up when an area is tapped. In the elbow and neck the ranked muscles now count for the
tapped part of the area (a small starting value), which they could not before.

**Not changed, for Zaid:** muscles named by a region's list but still not in its own map: calf `flexor_hallucis_longus` (its
mesh reaches just past the calf radius, which a test forbids); the head's `mylohyoid`, `geniohyoid` and `stylohyoid`; ten forearm
muscles on the wrist list (their bellies are far from the wrist). They still highlight, from the map that holds them. Most points
with no area now are the lower part of the trapezius and the small ligaments and muscles of the hands and feet.

## Pass mark
Taha recorded on 2026-11-29 that the proposal below is agreed, with the patient choosing between possible areas at review
(Zaid's and Saud's own record not seen). Software policy, not a medical measure.

1. On both bodies, front and back, at most **10%** of these points have no area. **Met** (2.6% to 4.4%).
2. On a set of points labelled by hand by someone who did not write the maps (for example 50 per body), the right body area is the
   one given, or among those offered, for at least **95%**. Every miss is listed. **Not measured: no labelled set exists.**

## Still to do
1. Label the hand-checked set and measure point 2.
2. Phone checks: drawing, turning, pinch, 60 frames a second while drawing, TalkBack and the list, 44pt targets, Urdu.
3. Phone checks remain pending. The server-side shape validation and doctor-only report display are implemented on this branch;
   trace flags and extra pinpoint fields are not included.
