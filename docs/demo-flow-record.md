# Full-flow record of the demo build

> Demo only, not for real patients. Draft, awaiting clinician review. **Every row is Pending: nothing here has been run on a
> phone.** Fill a row only with what was seen on a real phone with the demo build. A pass is not a clinical check.

| Field | Value |
|---|---|
| Tester | Pending |
| Date | Pending |
| Phone and Android version | Pending |
| Commit | Pending |
| Started with | `mobile/scripts/start-demo.ps1` in Expo Go (profile `demo` in `mobile/eas.json`). No release APK was built (Taha, 2026-11-30) |
| Server commit and address | Pending |

## One new assessment from start to end, against the laptop server

Use invented answers only. Start with `.\scripts\start-demo.ps1 -ApiUrl http://<laptop-ip>:8000`. Expo Go runs a developer build, so keep
`EXPO_PUBLIC_DEV_ANIM` unset (the script removes it). Do rows F1 to F9 on the shoulder, then F1 to F6 on one other area.

| # | Step | Expected | Result |
|---|---|---|---|
| F1 | Open in Expo Go, choose a language, consent, sign in as patient | "Demo only" banner is shown | Pending |
| F2 | Pick a spot, "multiple muscles", confirm | No pain trace is offered later (it is off in this build) | Pending |
| F3 | Safety questions, all safe | No typing box on any safety question, no Skip, the 3D body is hidden | Pending |
| F4 | Safe screen, Continue | The description step shows consent before typing. If the patient agrees, a completed SAFE assessment can send up to 500 English characters to the demo server for authorized doctor access; the patient can delete the stored description from the server report screen. Phone check remains pending. | Pending |
| F5 | Shoulder: agree, type invented ordinary words, keep | "Nothing was sent"; Continue goes to movements or questions | Pending |
| F6 | Other area | Says typing is not available there, and why; no box | Pending |
| F7 | Shoulder, new assessment: type a listed warning phrase, keep | Its fixed question opens. Back and an app restart do not get past it | Pending |
| F8 | Answer that question No | The flow continues; the same saved words do not open it again | Pending |
| F9 | Finish: result, choices, doctor list | No ranking or score; confirming a doctor says it was not sent | Pending |
| F10 | A red-flag answer on a new assessment | Only the urgent screen's content; Rescue 1122 works; no description step | Pending |
| F11 | Doctor sign-in, open the uploaded assessments | Reports load; no description section (the server takes none yet) | Pending |
| F12 | Airplane mode, repeat F3 to F5 | Works offline; nothing claims to be sent | Pending |
| F13 | Urdu: F4, F5 and F7 | Right to left, readable, keyboard does not cover the box or buttons | Pending |
| F14 | TalkBack and 200% text on the description step | Every control is reachable and named | Pending |

## The pain trace (ZD-S7 condition 6)

Start with `-PainTrace`. The trace stays **off** in the demo build until every row passes and the other five conditions of
`docs/review/zd-s7-trace-other-regions.md` are met.

| # | Step | Expected | Result |
|---|---|---|---|
| P1 | Chosen chest, abdomen and head: trace only inside the chosen area | No outside-area warning. If one appears, note where the finger was: a point the app cannot name also shows it | Pending |
| P2 | Trace into another area | The approved warning with Rescue 1122, on the trace screen and the result screen | Pending |
| P3 | Trace along the edge of the chosen area and answer "Not sure" at review | The warning is shown | Pending |
| P4 | Read the safe screen and the warning together | They do not read as "all clear" for the other area | Pending |
| P5 | Airplane mode, repeat P2 | The same warning | Pending |
| P6 | Both bodies: tap, draw, pinch, turn, undo | The path follows the finger and nothing sticks | Pending |
