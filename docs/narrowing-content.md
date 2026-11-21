# Region narrowing content (Person A)

Draft, awaiting clinician review. Demo only: the output is "muscles that may be involved", never a diagnosis.

One file per region: `shared/narrowing_knee.json`, `shared/narrowing_lumbar.json`, `shared/narrowing_ankle.json`.
The shoulder keeps its existing files (`narrowing_shoulder.json`, `narrowing_bank_shoulder.json`).

## What each file holds

| Part | Content | For |
| --- | --- | --- |
| `questions` | 10–12 yes / no / not sure discriminator questions; `supports` lists the muscles for which Yes is expected | Phone narrowing (Taha), server narrowing (Saud) |
| `muscles` | One record per muscle: `subRegion`, `depth`, `action` (quoted from OpenStax), `expectedAnswers` (the muscle-by-question matrix), `profile` (expected response per movement, same shape as `narrowing_shoulder.json`), `structureIds` (3D model ids, left and right), `linkedConditions`, `visceralMimic`, `referralZone` | Both; `structureIds` drive the 3D highlight |
| `movements` | 5–6 self-administered movements with `positiveWhen` and an `adaptation` note | Taha's animations; Saud's movement scoring |
| `clusters` | Muscles no question or movement can separate, reported as one labelled group | Both |
| `scoring` | Same constants as the shoulder (`minConfidence`, `clusterMargin`, `maxCandidates`) | Saud |

"Not sure" adds no evidence and never counts as No. Question text is English only; Urdu and Roman Urdu are Taha's
translation task.

## Sources and limits

- Every expected answer follows a muscle action quoted from OpenStax Anatomy and Physiology 2e (sections 11.3, 11.4
  and 11.6), or textbook location. Weights are engineering choices, not clinical measurements.
- Movements are self-administered adaptations of manual muscle tests and are **not validated**.
- `referralZone` (Travell and Simons) is left empty until it is entered with the clinician.
- `subRegion` and `depth` are textbook values; Taha's model script generates the geometric skeleton, and the two are
  to be reconciled.
- No region here has a visceral mimic yet (`visceralMimic: false`); chest wall, diaphragm and intercostals will set it.
- The Straight Leg Raise (lumbar) is a nerve-root tension test, not a muscle test, so it sits in a separate `nerveTests`
  entry in `narrowing_lumbar.json`: the traditional supine form, done by an examiner, not self-administered and not run by
  the app. Only what three PubMed abstracts state is recorded (positive = pain during the test; accuracy); the lifting
  angle and exact criterion are an open item for the clinician.

## Checks

`server/tests/test_narrowing_content.py` runs on every region file. It checks that each muscle a question names
exists, that every 3D structure id exists in the model (`docs/model-audit/part1-names.csv`), that every question
separates at least one muscle, that the matrix matches the questions, and that muscles with identical answers to
every question and movement are in a labelled cluster.

| Region | Questions | Movements | Muscles | Clusters |
| --- | --- | --- | --- | --- |
| Knee | 12 | 6 | 12 | quadriceps, medial hamstrings |
| Lumbar spine | 10 | 6 | 9 | paraspinal extensors, iliopsoas |
| Ankle and foot | 12 | 6 | 10 | fibularis |
| Neck | 10 | 6 | 5 | posterior neck extensors (splenius and longissimus capitis) |
| Hip and groin | 12 | 6 | 15 | iliopsoas, lateral rotators (piriformis and deep rotators), adductor longus and brevis |
| Elbow | 12 | 6 | 14 | wrist flexors (three), extensor carpi radialis longus and ulnaris |
| Wrist and hand | 12 | 6 | 16 | wrist flexors (FCR and palmaris longus), thumb extensors |
| Chest wall | 10 | 6 | 8 | internal and innermost intercostals |
| Abdominal wall | 9 | 5 | 4 | external and internal obliques |
| Calf | 11 | 6 | 8 | fibularis longus and brevis |
| Forearm | 12 | 6 | 18 | pronators, flexor carpi radialis with palmaris longus, radial wrist extensors, thumb extensors, extensor digiti minimi with indicis |
| Head and jaw | 12 | 6 | 12 | digastric and geniohyoid |

Neck: semispinalis capitis is not in the 3D model and levator scapulae has no OpenStax action, so both are left out.

Hip: the OpenStax table gives gluteus minimus the adductors' wording ('brings the thighs back together'), which looks like a copy error, so its action is taken from Elsevier Complete Anatomy instead ('medially rotates and abducts thigh at hip joint').

Elbow: the model has only the lateral head of the triceps, so the triceps record names only that head. The OpenStax supinator figure description contradicts its body text; the body text is used.

Wrist and hand: the abductor pollicis longus and the adductor pollicis are left out because the model stores them under unclear names ('adductor pollicis longus', 'transverse head of adductor pollicis brevis'). The thenar muscles, the hypothenar muscles and the two interossei groups are each one record that lists several model structures.

Chest wall (visceral mimics): the diaphragm, the three intercostal groups and the pectoralis major and minor are flagged
`visceralMimic: true` with `routeToDoctor: true` and a `visceralReason`, because chest pain can come from the heart or
lungs and the NHS says unexplained chest pain that does not go away always needs medical advice. The loaders must show
"see a doctor" for these muscles and never list them as muscle candidates. The serratus anterior and subclavius are not
flagged; a clinician should confirm that. The diaphragm is a single midline structure, so its `structureIds` use the same
name for left and right. The internal intercostal muscles have no mesh in the model (only a membrane plane), so their
`structureIds` are empty. The transversus thoracis is left out because OpenStax gives it no action.

Abdominal wall (visceral mimics): the four muscles are all flagged `visceralMimic` with `routeToDoctor`, because the NHS lists many
non-muscle causes of stomach ache. The transversus abdominis is not in the 3D model, so its `structureIds` are empty. With only
four muscles there are 9 questions and 5 movements, and each question names a muscle OpenStax gives an action for.

Calf: plantaris is not in the 3D model and OpenStax gives it no separate action, so it is left out. Tibialis anterior and the extensors of the shin are not calf muscles and belong to the ankle bank. Several deep muscles share one location and action, so the questions separate them only by where the pain is and which toe or foot movement hurts.

Forearm: the abductor pollicis longus is left out (the model stores no matching structure). The OpenStax actions for the forearm muscles come from the Figure 11.26 and 11.27 image descriptions, not from a table, and the supinator description there conflicts with the body text (the body text is used). Wrist and finger muscles repeat the wrist bank on purpose, because forearm pain is often felt over them.

Head and jaw (visceral mimics): the temporalis, frontalis, corrugator supercilii, orbicularis oculi and occipitalis are flagged `visceralMimic` with `routeToDoctor`, because headache can come from the brain, its blood vessels or the eyes, and pain at the temple or scalp can be temporal arteritis (NHS). The masseter, pterygoids and the muscles under the chin are narrowed as jaw (TMD) muscles. The temporalis is also a jaw muscle, so a clinician should confirm that flag. Platysma, zygomaticus minor and depressor labii are left out: OpenStax gives them no action, and the facial-expression muscles of the lips are not pain sources in the NHS pages. The OpenStax actions for the facial muscles come from figure image descriptions, not HTML tables. The suprahyoid muscles (digastric, geniohyoid, mylohyoid, stylohyoid) have no self-test for the stylohyoid or the mylohyoid beyond tongue pressure and swallowing.

Server and phone loaders for these files are not written yet (Saud and Taha); the shoulder code is unchanged.
