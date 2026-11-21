# 13 — Assets and licences

Method: licences read from the installed packages of a fresh `npm ci` (`mobile/node_modules/*/package.json`, field `license`) and from Python distribution metadata of a fresh venv (`importlib.metadata`), 2026-10-14. These are the licences the packages declare; they were not checked against LICENSE files or legal advice. Branch: feature/B-server-screens.

## 1. Production dependencies with licence and version

### Mobile — direct production dependencies (`mobile/package.json` `dependencies`)

| Package | Declared range | Installed version (fresh `npm ci`) | Licence (from installed package.json) |
|---|---|---|---|
| @expo/vector-icons | ^15.0.2 | 15.1.1 | MIT |
| @react-three/fiber | ^9.8.1 | 9.8.1 | MIT |
| expo | ~57.0.27 | 57.0.27 | MIT |
| expo-asset | ~57.0.19 | 57.0.19 | MIT |
| expo-constants | ~57.0.21 | 57.0.21 | MIT |
| expo-file-system | ~57.0.7 | 57.0.7 | MIT |
| expo-gl | ~57.0.2 | 57.0.2 | MIT |
| expo-linear-gradient | ~57.0.2 | 57.0.2 | MIT |
| expo-linking | ~57.0.12 | 57.0.12 | MIT |
| expo-router | ~57.0.25 | 57.0.25 | MIT |
| expo-status-bar | ~57.0.1 | 57.0.1 | MIT |
| react | 19.2.3 | 19.2.3 | MIT |
| react-native | 0.86.3 | 0.86.3 | MIT |
| react-native-gesture-handler | ~2.32.0 | 2.32.0 | MIT |
| react-native-reanimated | 4.5.1 | 4.5.1 | MIT |
| react-native-safe-area-context | ~5.7.0 | 5.7.0 | MIT |
| react-native-screens | ~4.26.0 | 4.26.2 | MIT |
| react-native-worklets | 0.10.1 | 0.10.1 | MIT |
| three | ^0.186.1 | 0.186.1 | MIT |
| zustand | ^5.0.15 | 5.0.15 | MIT |
| expo-crypto | ~57.0.3 | 57.0.3 | MIT |
| expo-sqlite | ~57.0.4 | 57.0.4 | MIT |
| react-dom | 19.2.3 | 19.2.3 | MIT |

All non-dev packages in `mobile/package-lock.json` (direct + transitive): 580. Licence field counts (SPDX string as published in each package.json): MIT: 493, ISC: 34, Apache-2.0: 11, BSD-3-Clause: 10, BlueOak-1.0.0: 6, BSD-2-Clause: 3, Unlicense: 2, 0BSD: 2, MPL-2.0: 2, (MIT OR CC0-1.0): 2, MIT AND Apache-2.0: 1, Python-2.0: 1, CC-BY-4.0: 1, (MIT OR Apache-2.0): 1, (BSD-3-Clause OR GPL-2.0): 1.
Licences matching a copyleft pattern (GPL, AGPL, LGPL, SSPL, CC-BY-SA, MPL, EPL): ['MPL-2.0', '(BSD-3-Clause OR GPL-2.0)'] — review MPL/LGPL entries by hand before relying on this.

### Mobile — development-only (not shipped): jest, ts-jest, typescript, eslint, eslint-config-expo, meshoptimizer, react-test-renderer, @types/* (see `devDependencies`).

### Server — direct dependencies (`server/requirements.txt`: unpinned, no versions declared)

| Package | Version installed in fresh venv (2026-10-14) | Licence (package metadata) |
|---|---|---|
| fastapi | 0.143.1 | MIT |
| uvicorn | 0.54.0 | BSD-3-Clause |
| pytest | 9.1.1 | MIT |
| ruff | 0.17.0 | MIT |
| httpx | 0.28.1 | BSD-3-Clause |
| langgraph | 1.2.15 | MIT |
| groq | 1.7.0 | Apache-2.0 |
| sqlalchemy | 2.1.4 | MIT |
| psycopg | 3.3.6 | LGPL-3.0-only |

All 57 distributions in the fresh venv (incl. pip/setuptools and transitive deps). Licence counts: MIT: 25, BSD-3-Clause: 12, Apache-2.0: 5, LGPL-3.0-only: 2, BSD-2-Clause: 2, MPL-2.0: 1, BSD License: 1, Apache License, Version 2.0: 1, Modified BSD License: 1, MPL-2.0 AND (Apache-2.0 OR MIT): 1, Apache-2.0 OR MIT: 1, Apache-2.0 OR BSD-2-Clause: 1, Apache 2.0: 1, MIT License: 1, MIT OR Apache-2.0: 1, PSF-2.0: 1.
Notes:
* Mobile: 580 non-dev packages (direct + transitive) from `mobile/package-lock.json`. Non-permissive-pattern entries, found by a second script: `lightningcss` 1.33.0 and `lightningcss-win32-x64-msvc` 1.33.0 (MPL-2.0, Expo/Metro CSS tooling), `node-forge` 1.4.0 (`BSD-3-Clause OR GPL-2.0`, choose BSD), `caniuse-lite` 1.0.30001815 (CC-BY-4.0, data), `argparse` 2.0.1 (Python-2.0), `big-integer` and `stream-buffers` (Unlicense). No GPL-only, AGPL or LGPL package appears in the mobile production tree (`dev` flag from the lock file; whether each ends up inside the shipped app bundle was not checked).
* Server: `psycopg` (and `psycopg-binary`) are `LGPL-3.0-only`. LGPL permits use as a library without making the application LGPL, but the report should state that the dependency is LGPL. `pytest`, `ruff`, `httpx` are in `requirements.txt` although they are test/lint tools (so they also end up in the Docker image).
* `server/requirements.txt` has no version pins; versions shown are those resolved on 2026-10-14.
* The project's own licence: **NOT FOUND** (no top-level `LICENSE`; `mobile/LICENSE` is the Expo template's MIT licence, "Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)").

## 2. Non-code assets and datasets present in the repository

| Item | Where | Source | Licence | Evidence / status |
|---|---|---|---|---|
| 3D body pack (adapted) | `mobile/assets/models/pack/body-lite.bin`, `body-lite.json` | Z-Anatomy "Myology" on Sketchfab (decimated/merged/quantised by the team) | CC BY-SA 4.0; adapted files must carry the same licence | `docs/3d-model.md`; hashes verified (12). Licence version, author URL and upstream credits are marked "TO CONFIRM" by the team |
| Derived data from model names | `shared/regions_shoulder.json` (98 structures with mesh names), `docs/region-map-report.md` | generated from the pack's structure names by `mobile/scripts/build-region-map.mjs` | derived from the CC BY-SA model's names; licence of the derived list not stated | UNVERIFIED how the share-alike applies; flag for the report |
| Audit images and tables | `docs/model-audit/**` (97 PNG screenshots of the model, CSV/JSON listings of mesh names) | generated by the team's audit scripts from the model | contain renderings of the CC BY-SA model; licence not stated | UNVERIFIED |
| App icons, splash, favicon | `mobile/assets/*.png` (6 files) | created by the Expo project template on 2026-10-09 (`git log` dd2b5d7) — whether they are Expo's default placeholder artwork or custom: UNVERIFIED | not stated | |
| UI design export | `docs/design/ShifaKinetix-Unified.html` | the team's own design export (title "ShifaKinetix - Unified Demo") | not stated | |
| Icon font | `@expo/vector-icons` (Ionicons and others) pulled in as a dependency | npm package | package declares MIT (the bundled icon sets have their own licences: NOT CHECKED) | |
| Clinical content | `shared/questions_shoulder.json`, `gate_rules.json`, `clinical_sources.json`, `server/data/conditions_shoulder.json`, `shared/narrowing_*.json` | written by the team as "draft adaptations" citing NHS, Leicestershire Partnership NHS Trust, StatPearls, papers | the cited sources' licences are not recorded in the repo; `clinical_sources.json` says per source "No source text copied" (StatPearls) / "Not a validated questionnaire" (NHS) | wording was adapted, not copied, per those notes; NOT VERIFIED independently |
| Datasets | none | — | — | no external clinical dataset is in the repo (DDXPlus, MedlinePlus etc. NOT FOUND, see 11). `shared/gate_test_cases.json` and `app_signal_test_cases.json` are synthetic ("not patient data") |
| Translations | `mobile/src/i18n/*`, per-item `ur`/`roman` fields in JSON | machine-written (stated in files) | n/a | native review pending |

## 3. Attribution / credit status for CC BY-SA assets

| Requirement of CC BY-SA 4.0 | Status | Evidence |
|---|---|---|
| Credit to the author and link to the source | EXISTS | credit line in `README.md:48`, `mobile/src/i18n/credit.ts:4`, `docs/3d-model.md` |
| Credit visible to app users | EXISTS | About screen (`mobile/src/app/about.tsx`), reachable from Profile → About and privacy (`app/(tabs)/profile.tsx:37`); English text in every language; i18n key `about.credit` |
| Link to the licence | EXISTS (inside the credit string: http://creativecommons.org/licenses/by-sa/4.0/) | `credit.ts` |
| Indicate that changes were made | EXISTS | `README.md:46` "simplified (decimated, merged, quantized) version"; `i18n/en.ts:319` `modelNote` |
| Licence the adapted material under the same licence | PARTIAL | stated in `docs/3d-model.md` ("also CC BY-SA 4.0") and README; **no licence file** accompanies `body-lite.*` in the repo and the rest of the project has no licence |
| Original licence text kept | PARTIAL | `license.txt` exists only on the developer's disk (untracked) |
| Credit appears for the Android build / store listing | UNVERIFIED (no build artefact; the CD APK step has never run, see 04) | — |
