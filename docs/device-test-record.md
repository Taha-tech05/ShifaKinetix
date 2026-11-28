# Android acceptance record (gate contract v2)

> **Update 2026-11-28:** all 13 regions are enabled. D23 to D26 are rewritten for that and D35 to D46 are new. Every row is Pending.

Draft, awaiting clinician review. Fictional demo assessments only.

**Status of this file (read first).** First written by Person A on 2026-10-19 for the shoulder flow of gate contract v2
(content `shoulder-3`). Brought up to date on 2026-11-25 against `develop` after PRs #54 to #77: region banks, formats v3,
the region registry (then shoulder only), region on sync events, static guided movements for knee, ankle and lower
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

All 13 regions are enabled in the region registry (`mobile/src/regions/registry.ts`). Guided movements exist for the shoulder, knee,
ankle and lower back only.

| ID | Action | Expected result | Observed |
| --- | --- | --- | --- |
| D23 | Body picker: tap each of the 13 body areas, then tap somewhere that is none of them | Each area is selected and named correctly (side included; the lower back, neck, chest, abdomen and head have no side). A tap elsewhere asks for a tap on the painful area | Pending |
| D24 | For knee, lower back and neck: walk the safety check | Every question, its answer choices and its help text are about THAT area. No question mentions the shoulder or arm. The chat history above shows the same wording | Pending |
| D25 | Walk any region's flow and watch the screens | The line "Draft, awaiting clinician review" appears on the flow screens. If it is missing, record a defect | Pending |
| D26 | Give a danger answer for a knee, then look at the red-flag screen | Only "Please see a doctor now", Connect to a doctor, 1122 and the review buttons. The review buttons show the knee wording | Pending |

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

## All regions, pain location and care screens (added 2026-11-28, from the code)

| ID | Action | Expected result | Observed |
| --- | --- | --- | --- |
| D35 | Knee, ankle and lower back: finish the safety check with SAFE | The guided movements appear on a still body framed on the area, each with the safety line. The lower back shows three movements; no back arch, bridge or side-lying leg lift | Pending |
| D36 | Neck, hip, elbow, wrist, chest, abdomen, calf, forearm, head: finish with SAFE | Questions only. The app never asks the patient to perform a movement | Pending |
| D37 | After "Pain" in a knee movement: point on the body, then repeat and use the list | The tapped area lights up and can be confirmed or adjusted; "I cannot point to it" and Not sure are accepted. Repeat for the shoulder, ankle and lower back | Pending |
| D38 | Finish D37, upload, open the doctor report | The report's reasons mention the location where it matches a muscle | Pending |
| D39 | Every region: read the result screen and look at the highlights | "Muscles that may be involved", no scores or numbers. Note every muscle that is named but not highlighted | Pending |
| D40 | Turn 3D off (or let it fail) and choose a spot from the list | Every area is listed; opening one shows its places; the choice is the same as a tap on the body | Pending |
| D41 | Switch region mid-flow, and force-close and resume a knee assessment | A new region starts a new assessment; the resumed one keeps its own region and wording | Pending |
| D42 | Red-flag shoulder: Connect to a doctor, then "Send my answers to the doctor" | 1122 is on the screen; after sending, the doctor's Messages (Escalated) shows the conversation; no AI text on the patient's screen | Pending |
| D43 | The same for a red-flag knee | A plain message that sending is not available for this area yet; 1122 stays | Pending |
| D44 | My Care before and after the doctor approves a reply | "No reply from a doctor yet" (not an error), then the approved reply | Pending |
| D45 | Doctor: sign in on Login, and separately with the demo button under Profile, Server | Both reach the doctor dashboard; Messages and the case list open | Pending |
| D46 | After the result: See advice, then the AI assistant (shoulder, then knee) | Shoulder: replies carry "AI-generated, not a diagnosis". Knee: "not available for this area yet" | Pending |

Expo Go or Metro loading errors during a cold start are not proof of a storage failure. D19 needs an installed
APK; do not mark offline cold start passed from Expo Go alone. Clinician review of the questions, points and
wording is a separate acceptance item and stays pending.
