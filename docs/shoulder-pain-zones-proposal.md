# Shoulder pain zones per muscle: proposal for the doctor

Draft, awaiting clinician review. Proposal by Person A. Nothing here is doctor-validated, and nothing here is loaded by the app.
Demo only, not for real patients.

This is the content for `shared/muscle_pain_zones.json` (Saud's file, empty on purpose). It is **not** written into that file until the doctor has answered the questions below.

## What this does and does not do

- After a painful movement the patient may say where it hurt (`painZones`). Each muscle below lists the zones where pain is typical for it.
- Location only adds a small bonus to a muscle that narrowing **already** picked. It cannot create a candidate, change a cluster or touch the gate. "Not sure" gives no bonus and no penalty. A zone that does not match gives nothing, because pain can refer.
- Scoring numbers (engineering settings, not medical facts): `step` 0.02 per matching zone, `cap` 0.05. The cap stays below the cluster margin of 0.1, so location can reorder a near tie but never overturn a clear lead.

## Zones available (current placeholder list, `shared/pain_zones_shoulder.json`)

Taha will replace this list with the zone ids from the 3D model. The mapping below must be rechecked when he does.

| id | Label |
|---|---|
| `front_shoulder` | front of the shoulder |
| `side_shoulder` | side of the shoulder |
| `back_shoulder` | back of the shoulder |
| `shoulder_blade` | shoulder blade |
| `upper_arm` | upper arm |
| `neck_side` | side of the neck |

## Sources: what was found and what was not

Searched: AAOS OrthoInfo (rotator cuff tears), NHS shoulder pain, and four StatPearls pages (which could not be read: they showed a browser check instead of the article).

| Statement | Source | Covers |
|---|---|---|
| "Typically, you will feel pain in the front or side of your shoulder that radiates (travels) down the side of your arm." | AAOS OrthoInfo, Rotator Cuff Tears (https://www.orthoinfo.org/en/diseases--conditions/rotator-cuff-tears/) | The rotator cuff as a whole, not one muscle |
| "Most tears occur in the supraspinatus tendon" | same page | Frequency only, not location |
| Pain on top of the shoulder is attributed to the acromioclavicular joint | NHS, Shoulder pain (https://www.nhs.uk/symptoms/shoulder-pain/) | Not a rotator cuff statement |

No free official page found says where pain from **supraspinatus, infraspinatus, teres minor or subscapularis** is felt, individually. Back of the shoulder, shoulder blade and neck are not mentioned for the cuff on the pages that could be read. Every muscle-specific line below is therefore an anatomy-based proposal marked **"unsourced, doctor to confirm"**.

## Proposal

| Muscle | Proposed typical zones | Basis |
|---|---|---|
| supraspinatus | `side_shoulder`, `front_shoulder`, `upper_arm` | Front or side, travelling down the arm: OrthoInfo (whole cuff). The muscle lies on top of the shoulder. Unsourced for the muscle itself. |
| infraspinatus | `back_shoulder`, `shoulder_blade` | The muscle lies on the back of the shoulder blade. Unsourced, doctor to confirm. |
| teres_minor | `back_shoulder`, `upper_arm` | Small muscle on the back of the shoulder; may be felt at the back of the upper arm. Unsourced, doctor to confirm. |
| subscapularis | `front_shoulder`, `shoulder_blade` | Lies against the front of the shoulder blade. Unsourced, doctor to confirm. |

`neck_side` is not proposed for any muscle. Neck pain with arm symptoms can come from the neck itself, so a cuff muscle should not gain score for it.

Copy-ready content for the file, once the doctor agrees:

```json
{
  "schemaVersion": 1,
  "label": "draft, awaiting clinician review",
  "source": "Person A proposal from anatomy; AAOS OrthoInfo (rotator cuff tears) for front or side shoulder pain radiating down the arm. Muscle-specific zones: unsourced, doctor to confirm.",
  "scoring": { "step": 0.02, "cap": 0.05 },
  "muscles": {
    "supraspinatus": ["side_shoulder", "front_shoulder", "upper_arm"],
    "infraspinatus": ["back_shoulder", "shoulder_blade"],
    "teres_minor": ["back_shoulder", "upper_arm"],
    "subscapularis": ["front_shoulder", "shoulder_blade"]
  }
}
```

## Questions for the doctor

1. Is each muscle's zone list right? Please add, remove or correct zones, and give a source if you have one.
2. OrthoInfo says cuff pain is typically front or side and travels down the arm. That is true of every cuff muscle, so `front_shoulder`, `side_shoulder` and `upper_arm` do not separate them. Is that acceptable, or should only the clearer zones (back of the shoulder, shoulder blade) count?
3. Should `neck_side` ever count for a muscle? The proposal says no.
4. Is a bonus of 0.02 per matching zone, up to 0.05, a sensible size? It is a scoring setting, so you may change it.
5. Should a patient who picks five zones (very widespread pain) get the same bonus as one who picks one? Today the bonus is capped, so it cannot exceed 0.05.

## Open items

- Replace the placeholder zone list with Taha's 3D model ids, then recheck the mapping above.
- A named clinician must review this before it is called approved. Record the review in `docs/review-log.md`.
