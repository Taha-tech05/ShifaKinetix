# Android acceptance record (gate contract v2)

Draft, awaiting clinician review. Fictional demo assessments only.

**Status of this file (read first).** First written by Person A on 2026-10-19 for the shoulder flow of gate contract v2
(content `shoulder-3`). Brought up to date on 2026-11-25 against `develop` after PRs #54 to #77: region banks, formats v3,
the region registry (only the shoulder is enabled), region on sync events, static guided movements for knee, ankle and lower
back, and the provisional red flags. Rows D1 to D22 are the shoulder flow and are unchanged in meaning. Rows D23 to D34 are
new. **Every row is still a proposal until a tester runs it on a phone, and every row stays Pending.** Where a row says
"from the code", I read the expected text from the app source and did not run the app.

Replaces the shoulder-2 checklist from `feature/A-device-testing` (commit c00e92f), which described the old
flow. Expected results below follow [gate-contract.md](gate-contract.md) v2 (content `shoulder-3`).

## Before testing

- Build: a demo APK built by Taha from the current `develop` (after PR #77 is merged). See [demo-apk.md](demo-apk.md).
  An APK built before the shoulder-3 content, or before the region changes, will not match the updated server.
- Server: Saud's server restarted with the same develop commit, run as in demo-apk.md, with the demo cases seeded.
  For the chat and report rows use `SHIFA_LLM=mock` so no outside model is called.
- Phone and laptop on the same Wi-Fi; Profile → Server (demo) points at the laptop address.
- Record for every row: APK commit, phone model and Android version, tester, date, exact answers, what the
  screen showed, pass/fail. Keep tokens and personal information out.

Expected results are not observed results. Every row stays **Pending** until it is actually run.

## Safety check: fewer, linked questions

| ID | Action | Expected result | Observed |
| --- | --- | --- | --- |
| D1 | Launch; language; demo sign-in and consent; choose the shoulder; start the safety check | Questions render without a runtime error | Pending |
| D2 | Basics: "slowly", pain 3. Safety: No to everything | Six safety questions only (chest, breathing, unable, unusual feeling, red/hot/swollen, weight loss/cancer); "Already answered earlier" line names how it started and the pain score; Routine; Continue opens the movements | Pending |
| D3 | As D2, but leave the basics pain score as Not sure | Pain score is asked once in the safety check (seven questions) | Pending |
| D4 | "Unusual feeling" Yes, then No / "Yes, but it comes and goes" / "Neither" | Only then are numbness, pins and needles and hot/cold asked; result Routine (1 point) | Pending |
| D5 | "Unusual feeling" Not sure | Its detail questions are asked; no stop | Pending |
| D6 | Chest: Not sure, then Not sure again | First tap shows the explanation on the same card (nothing saved); second tap goes to the Unclear screen; no movements | Pending |

## Care levels

| ID | Action | Expected result | Observed |
| --- | --- | --- | --- |
| D7 | Basics "after an injury", pain 4; "changed shape" No; everything else No | Soon card: "see a doctor in the next few days", reason "The pain started after an injury or accident"; Continue goes to the questions with no movements | Pending |
| D8 | Basics "after an injury", pain 9 | Urgent as soon as the pain score is filled; reasons list injury and very bad pain; no movements | Pending |
| D9 | Chest Yes | Emergency: "Call emergency help now"; the 1122 button comes before the doctor button | Pending |
| D10 | "Completely unable to move this arm" Yes | Urgent: "Cannot move the arm at all" | Pending |
| D11 | Red/hot/swollen Yes; Neither; Not swollen; red Yes | Infection-risk question in the same flow; Yes gives Urgent; No continues to fever | Pending |

## Movements and narrowing

| ID | Action | Expected result | Observed |
| --- | --- | --- | --- |
| D12 | Routine patient: mark movements painful, weak, Skip and Not sure | No safety question comes back; the flow continues | Pending |
| D13 | Mark one movement "couldn't do", then finish the other five | Nothing interrupts the set; after the sixth, one check: "Earlier you said you can move this arm. Which is closer?" with two answers | Pending |
| D14 | Answer D13's check "It moves, but it is painful or limited" | Back to the narrowing questions; the check does not come again | Pending |
| D15 | Repeat D13 and answer "I really cannot lift or move it" | Urgent | Pending |
| D16 | Narrowing questions | No question about tingling or numbness is asked | Pending |

## Saving, offline and server

| ID | Action | Expected result | Observed |
| --- | --- | --- | --- |
| D17 | While the app is loaded, airplane mode on; answer and save | In-session safety check and saving work without the server | Pending |
| D18 | Force-close, reopen, explicitly resume | Answers and context restored; the gate is recomputed; prefilled answers are not asked again | Pending |
| D19 | Installed APK: airplane mode, force-close, cold start, resume | Launch and saved assessment work without Metro or the server | Pending |
| D20 | Connectivity on; upload; interrupt and retry | No lost or duplicate events; server verdict and level match the phone | Pending |
| D21 | Doctor account opens the uploaded case; patient account tries the doctor report | Doctor sees the gate with its level and reasons; patient is denied | Pending |
| D22 | Movement, Back, restart and resume, upload | Superseded history and snapshots kept; doctor audit matches | Pending |

## Regions and scope (new, from the code)

Only the shoulder is enabled in the region registry. Every other area must stop safely. Source: `mobile/src/regions/registry.ts`,
`messages.ts`, `guard.ts` and the English strings in `mobile/src/i18n/en.ts`.

| ID | Action | Expected result | Observed |
| --- | --- | --- | --- |
| D23 | Body picker: tap an area that is not the shoulder (for example the knee, then the neck) | The message "This area is part of the full project. The demo covers the shoulder only." No safety check starts for that area | Pending |
| D24 | Open the flow with a non-shoulder region by any other route (dev seed or a saved intake from another region) | Stop screen "This area is not available in the demo yet", with the emergency line and "Choose another area". No narrowing, movements or chat | Pending |
| D25 | Walk the shoulder flow and watch the screens | The line "Draft, awaiting clinician review" appears on the flow screens (the shoulder is enabled and still draft). If it is missing, record it as a defect against T1 | Pending |
| D26 | On the stop screen of D24, tap "Choose another area" | Returns to the body picker; nothing from the stopped area was saved as a shoulder answer | Pending |

## Language and wording

| ID | Action | Expected result | Observed |
| --- | --- | --- | --- |
| D27 | Switch to Urdu and walk the shoulder safety check | Right-to-left layout, every question and button in Urdu, no English left over. The Urdu is machine-written and **not reviewed by a native speaker**: record every awkward or wrong line | Pending |
| D28 | Switch to Roman Urdu and repeat | Every question and button in Roman Urdu. Same native-review note | Pending |
| D29 | Red-flag question: look for Skip | There is no Skip button on any red-flag question; "Not sure" is the only way out, and it never counts as No | Pending |
| D30 | Any movement step (shoulder) | The line "Move only as far as comfortable. Stop if pain is sharp or severe." is shown on every movement step | Pending |
| D31 | Settings: reduce motion on, open a movement | No looping animation; the step is still readable | Pending |

## Report and the patient's view

| ID | Action | Expected result | Observed |
| --- | --- | --- | --- |
| D32 | Finish a routine shoulder intake as the patient | The patient sees "muscles that may be involved". No ranked list, no scores or confidence numbers, and none of the words "injured", "torn" or "diagnosed" | Pending |
| D33 | Doctor account opens the same intake | The doctor sees the gate, the reasons, the narrowing and the ranked differential (doctor only) | Pending |
| D34 | Any screen with AI text (when the chat exists) | The label "AI-generated, not a diagnosis" is on it | Pending |

## Not built yet: add rows when each one merges

| Waiting for | Rows to add |
| --- | --- |
| T3 (wire each region in the UI) and the doctor review that lets Zaid and Saud enable a region | Safety check, narrowing and movements for knee, ankle and lower back (the new red-flag questions, the question banks, the static movement screens from PR #65) |
| T5 (pain-zone step) | Chips, then pointing on the body; the "elsewhere" and unknown paths |
| T7 (login and register on the real server) | Sign-in per role, token kept in memory only |
| T8 (chat on the real API) | Chat with mock mode, doctor reply signal, the fixed first safety question |
| T9 (doctor report per region) | The differential for each region from `server/data/conditions_<region>.json` (provisional until the doctor reviews) |

Expo Go or Metro loading errors during a cold start are not proof of a storage failure. D19 needs an installed
APK; do not mark offline cold start passed from Expo Go alone. Clinician review of the questions, points and
wording is a separate acceptance item and stays pending.
