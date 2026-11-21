# 12 — 3D model and mobile app

Branch: feature/B-server-screens (HEAD b57b1e8). Sources: `docs/3d-model.md`, `docs/viewer-selection.md`, `docs/model-audit/*`, code, and measurements re-run today where stated.

## 1. 3D asset

### 1.1 Files committed in the repository (`git ls-tree -r -l HEAD mobile/assets`)

| File | Bytes | SHA-256 (re-computed 2026-10-14 in the fresh clone) |
|---|---|---|
| `mobile/assets/models/pack/body-lite.bin` | 39,219,784 | `1147afea2ccc663d0d0fe1df1a41abb58bf4a31959726d24d70ba92bd23125cd` (matches `docs/3d-model.md`) |
| `mobile/assets/models/pack/body-lite.json` | 313,165 | `439052718a24d0f751a240ff75c56f54d81120f10c2563d7d81fd9f38f432083` (matches) |
| app icons / splash (`mobile/assets/*.png`, 6 files) | 1,129 – 393,493 | not part of the model |

Local-only files on the developer's disk, **not in git** (ignored by `.gitignore:51-56`), seen in `D:\shifakinetix\ShifaKinetix\mobile\assets\models\`: `model.glb` 128,692,300 B, `model-quantized.glb` 97,452,564 B, `model.obj` 442,052,965 B, `model.bin` 160,797,228 B, `scene.gltf` 342,505 B, `scene.bin` 161,113,024 B, `Z-Anatomy-Layer1-4.mtl` 2,715 B, `sanitize-glb.cjs` 954 B, **`license.txt` 710 B** (the Sketchfab licence text). They are the original download, so a reviewer cloning the repo cannot see the original licence file.

### 1.2 Counts (from `body-lite.json` `stats`, read today; also in `docs/3d-model.md`)

| Item | Value |
|---|---|
| Source meshes (original `model.glb`) | 1,610; 5,711,831 triangles (per `docs/3d-model.md`; original not in repo, UNVERIFIED today) |
| Lite pack triangles / vertices | 1,711,830 / 1,556,472 (30% of original triangles) |
| Merged parts (draw calls) | 46 |
| Groups (layers) | bone 14 parts (453,135 triangles), superficial 17 parts (887,657), deep 15 parts (371,038) |
| Regions | parts are keyed `layer|region` (e.g. `bone|hand_fingers`); each keeps a triangle range per source mesh (1,610 ranges) so taps resolve to the original mesh name |
| Bounding box (m) | x ±0.3346, y 0.0069 – 1.7076, z −0.1302 – 0.1373 |
| Build | `mobile/scripts/build-model-pack.mjs lite`: meshoptimizer simplify (ratio 0.2; bones 0.25; rotator cuff 0.6), positions int16, normals int8, colours uint8; re-run reproduced identical hashes on 2026-10-10 (per `docs/3d-model.md`) |
| Layer labels | "superficial"/"deep" come from a geometry heuristic and are known to be wrong for some muscles (rhomboids); `body-lite.json` `note`: "layer is a render-only exposure heuristic; skin layer empty (source has no skin mesh)". The UI shows only Muscle and Bone |

### 1.3 Credit and licence

| Item | Evidence |
|---|---|
| Source | "Myology" by Z-Anatomy on Sketchfab, https://sketchfab.com/3d-models/myology-31b40fd809b14665b93773936d67c52c (URL, author and licence version marked "verify on source page" in `docs/3d-model.md`) |
| Licence | CC BY-SA 4.0 (`docs/3d-model.md`; `license.txt` local) |
| Modified | yes (decimated, merged, quantised) — adapted files are therefore also CC BY-SA 4.0 (`docs/3d-model.md` "Share-alike") |
| Credit text present in repo | `README.md:46-48` ("This work is based on "Myology" … licensed under CC-BY-SA-4.0"), `docs/3d-model.md`, `mobile/src/i18n/credit.ts:4` (English only in all languages), shown on the About screen `mobile/src/app/about.tsx` (+ `modelNote`, `i18n/en.ts:319`) |
| Licence file in the repo | **MISSING.** No `LICENSE`/`NOTICE` for the model or for the project. The only `LICENSE` is `mobile/LICENSE`, the MIT licence of Expo (© 650 Industries) copied from the app template. `license.txt` is untracked |
| Open questions recorded by the team | "TO CONFIRM": licence version, whether upstream credits are required, whether `license.txt` matches the page today, what the university needs (`docs/3d-model.md`) |

## 2. Picking, layers, animation

* **Picking method:** ray-cast against the merged pack parts of the currently visible layer only. `mobile/src/screens/model3d/pick.ts` (pure, no three import, 103 lines): per part, the ray is transformed to part space, per-source-mesh bounding boxes are tested, then triangles; the hit triangle is mapped back to the original mesh name by binary search over `triStart` (`meshIndexForFace`, `pick.ts:~22-32`). A tap selects the outermost muscle in Muscle layer or the first bone in Bone layer (`docs/viewer-selection.md`). Output `onSelect({regionId, subRegionId, point, hitStructure, layer})`; `hitStructure` is "a hint, not a diagnosis". Sub-region (`top|front|back|side|scapular`) comes from the point's position relative to the shoulder joint (`regions/subregion.ts`, constants "TO CONFIRM"). Tests: `__tests__/pick.test.ts` (5, including the real pack), `selection.test.ts`, `regionMap.test.ts`.
* **Layers:** two — Muscle (default) and Bone (`docs/viewer-selection.md`). No skin layer (source has none) and no depth picker.
* **Highlighting:** `components/body3d/highlightPlan.ts`, `loadPack.ts` (`highlightMesh`, `makeOutline`).
* **Animation approach:** the arm is moved as **rigid segments about computed pivots**, driven by keyframes; no skinning or bones in the source model. `src/movement/rig.ts` (pivots and axes from `src/data/arm_rig.json` / `arm_rig_left.json`, built by `scripts/build-arm-rig.mjs` from the pack: 168 mesh names placed, 0 unplaced, 4 segments, 34 sanity checks), `split.ts` (index subsets sharing vertex buffers), `pose.ts` (ease, holds, loop), `SegmentedBody.tsx` (renders; shoulder-blade rotation rule `(elevation − 30)/3` above 30°, `movements.ts:scapulaFor`). Movement data (6 movements, test values): `src/data/movements_shoulder.json`. Fallback when 3D fails or exceeds a 25 s load timeout: a 2D mannequin labelled "Simplified diagram" (`MovementPlayer.tsx`; `docs/model-audit/ANIMATION.md` §6). Camera presets per movement, right side given, left side mirrors x. Tests: `animationRig.test.ts` (19), `handBehindBack.test.ts` (16), `movements.test.ts` (19), `viewerCamera.test.ts` (23).
* **Rig data files:** `mobile/src/data/arm_rig.json` (right, 1,625 lines, ~60 KB) and `arm_rig_left.json` (~56 KB); keys: `axes, pivots (16), signConventions, segments, segmentCounts, placed (168), unplaced (0), sanity (34), feasibility`. Rig label: "draft, awaiting clinician review".
* **Frame-rate / performance notes found in docs and data:** `docs/model-audit/ANIMATION.md` §5 (and `docs/model-audit/animation/fps.json`, 6 movements × 2 layers): on a **Pixel 7 emulator with software GL (not a phone)** mean fps 22.0 – 25.8 (min 15 – 24), `dumpsys gfxinfo` 57 – 68% janky frames, load 7 – 10 s after start (e.g. sideways_raise 10.1 s). The doc states these numbers are from an earlier build ("Update … frame-rate numbers below are from the earlier build") and "A real phone must be checked". **No real-phone fps or load-time measurement exists in the repo.** Build size: `body-lite.bin` 37.4 MiB inside the app bundle. `docs/model-audit/screens/offline/` and `screens/emulator/` hold screenshots only (97 PNGs under `docs/model-audit` in total).
* **Other model-audit artefacts:** `docs/model-audit/REPORT.md` (lite model audit, 2026-10-10; part 2: structures compared 1,074 — PASS 676, WARN 348, FAIL 50 per `part2-tables.md`), CSVs of names and picking rays.

## 3. Screens and route names (expo-router, `mobile/src/app`)

| Route | File | What it is |
|---|---|---|
| `/` | `index.tsx` | redirect: language → login → consent → home |
| `/language`, `/login`, `/consent` | same names | onboarding; login is a UI form (see below), consent text 3 short points |
| `/home`, `/exercises`, `/my-care`, `/profile` | `(tabs)/*.tsx` | tab screens; `exercises` and `my-care` are STUB (placeholder) |
| `/about` | `about.tsx` | privacy note + 3D credit |
| `/book`, `/help` | `book.tsx`, `help.tsx` | STUB placeholders |
| `/report/intro`, `/fork`, `/body`, `/confirm`, `/basics` | `report/*.tsx` | start, exact-vs-region fork, 3D body tap, confirm region, basics (onset, pain score) |
| `/report/danger`, `/reask`, `/unclear`, `/urgent`, `/safe` | `report/*.tsx` | safety questionnaire (`SafetyQuestionnaire`), re-ask, unclear stop, urgent stop (call 1122), safe |
| `/report/movement`, `/feel`, `/followup` | `report/*.tsx` | live screen (movements + questions + narrowing strip); `feel` and `followup` redirect to `movement` |
| `/report/result`, `/choice`, `/doctor`, `/assistant` | `report/*.tsx` | result; choice of doctor or AI assistant; `doctor` and `assistant` are STUB |
| `/questions`, `/result` | `questions.tsx`, `result.tsx` | older standalone safety demo screens (English-only text) |
| `/server`, `/server/sync`, `/server/report` | `server/*.tsx` | connection and sign-in to the team server, upload of the saved assessment, patient report from the server |
| `/server/doctor`, `/server/doctor/report`, `/server/doctor/audit` | `server/doctor/*.tsx` | doctor-only: assessment lookup, report, audit trail |
| `/dev/anim`, `/dev/seed` | `dev/*.tsx` | developer screens (animation fps readout, seeding) — enabled only when `EXPO_PUBLIC_DEV_ANIM=1` (`app/dev/anim.tsx:22`, `app/dev/seed.tsx:20`) |

`login.tsx` is a **UI stub**: the password field is pre-filled with `demo-password` (`login.tsx:18`) and the button just calls `signIn()` (`login.tsx:26-27`) with no check. The real role and token come from the server screens (`/auth/me`); the Home tab shows hard-coded demo text such as "Dr. Demo A is reviewing your report" (`i18n/en.ts:97`).

## 4. i18n coverage

Counted with the TypeScript compiler API over `mobile/src/i18n/{en,ur,roman}.ts` (script kept outside the repo):

| Language | Leaf keys | Missing vs English | Extra vs English | Values identical to English |
|---|---|---|---|---|
| en | 258 | — | — | — |
| ur (Urdu) | 258 | 0 | 0 | 4 (`language.en/ur/roman`, `about.credit`) |
| roman (Roman Urdu) | 258 | 0 | 0 | 19 (e.g. `appName`, `sos.label`, `tabs.home`, `tabs.profile`, `home.hello`, `profile.title`, `login.password`, `about.credit` — mostly intentional loanwords) |

`mobile/__tests__/i18n.test.ts` (4 tests) checks per-language lookup and RTL only for Urdu.

**Strings marked "needs native review":** `mobile/src/i18n/ur.ts:4` and `roman.ts:4` ("NEEDS NATIVE SPEAKER REVIEW: machine-written text"); `shared/regions_shoulder.json` (`urduNeedsNativeReview: true`, 7 occurrences); `mobile/src/data/movements_shoulder.json` `note`; `mobile/src/dev/followUpQuestionsStub.json` `note`; `shared/narrowing_bank_shoulder.json` and `structure_type_bank_shoulder.json` `note` ("Urdu and Roman Urdu are machine-written and need a native speaker's review"). Nothing indicates any review has happened.

**Coverage gaps (not captured by key counts):**
* The **20 safety questions have English wording only** (`shared/questions_shoulder.json` has no `ur`/`roman` fields; `mobile/src/flow/dangerQuestions.ts:7` uses `q.wording`).
* Screens with **no `t()` calls** (English literals): `app/server/*.tsx` (6 files), `gate/SafetyStopNotice.tsx`, `app/questions.tsx`, `app/result.tsx`; `gate/SafetyQuestionnaire.tsx` and `gate/AssessmentSync.tsx` only partly use i18n.
* Structure names from the 3D model are English only ("TO CONFIRM how to present them in Urdu and Roman Urdu", `docs/viewer-selection.md`).
* The model credit text stays English in every language by design (`credit.ts`).
