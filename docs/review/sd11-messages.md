# SD-11 design: text messages between the patient and the doctor

Draft, awaiting clinician review. Demo only, not for real patients. **A proposal. Nothing in it is built or agreed.**

Covers the text part of SD-11 (`docs/pending.md`), which T21, the patient's message box, waits on. Images and voice are out of
scope (section 9).

## 1. What happens today

Tried on a temporary server with fictional users and no model, on `develop` at `2b62620`:

| Case | Server today |
|---|---|
| Patient writes on an escalated shoulder thread | Stored through `POST /intakes/{id}/chat` |
| Doctor sends a second message after the first reply | **Works:** edit the draft (`PUT .../draft`), then approve. The patient's thread holds both |
| Patient writes after the doctor replied | Stored; fixed notice; thread stays `doctor_replied`. The doctor's thread list has no field that says a message is waiting |
| **Patient writes "my arm has gone numb" after the reply** | **The gate says `RED_FLAG`, but the patient only reads "Please wait for their reply". No referral; the thread stays `doctor_replied`** |
| The same message sent twice (a retry) | Stored twice |
| Doctor's second reply to a sent safe case | `409 ALREADY_REPLIED` |
| Patient writes on a sent safe case | Goes to the **AI chat**, which asked its next question. It is not a message to the doctor |
| Patient writes on an escalated knee thread | `409 REGION_NOT_ENABLED` (no phrase list). The doctor can still send |

From reading the phone code (not run): the doctor's message box and Approve work only while the thread is `escalated`. My Care
shows no `assistant` messages, so the server's fixed notice and referral do not appear there.

**The fourth row is a gap in what is on `develop` now.** PR #142 (SD-4) changes it: a new danger phrase after a reply escalates
the thread again with the fixed referral, with a server test. Whether a patient can reach this from today's phone screens was
not checked; the phone also runs its own phrase check.

## 2. Rules the design keeps

- A patient's typed words go only to `POST /answers/match` or the chat route (`CLAUDE.md`). **So there is no new route for the
  patient's words.**
- The deterministic phrase detector and the gate run on every message. A model never reads or answers a message to the doctor.
- Where typed words cannot be checked, typing is off and the reason is shown. A failed check never means "no danger".
- The urgent screen and Rescue 1122 never wait for a message, a doctor or the network.
- No wording says a doctor has seen a message or will reply.
- The phone accepts a new key before the server sends it. Chat history is append-only.

## 3. When the patient can type to a doctor

Shoulder only, until another region has a checked phrase list (ZD-3). Elsewhere the box is off with the reason; the doctor can
still send.

| State of the case | Patient's box | How it is sent |
|---|---|---|
| Not sent to a doctor | No doctor box | AI chat as today |
| Safe or unclear, sent or replied | Yes | Chat route with `to: "doctor"` (step 3 below) |
| `escalated` | Yes, **inside the doctor thread only**, under the urgent message and Rescue 1122 | Chat route, as today |
| `doctor_replied` | Yes, same place | Chat route, as today |

The urgent screen itself gets no box.

## 4. Build order

### Step 1: merge the danger-sign fix first (#142)

**Do not add a patient box before a danger phrase after a reply escalates.** If #142 has to wait for phone work, move only this
fix into a small server PR of its own. It changes `doctor_replied` back to `escalated`, so the phone should be checked with it.

### Step 2: escalated and replied threads

Server (new keys: the phone accepts them first):

| Change | Why |
|---|---|
| `awaitingDoctor` (true or false) and `lastPatientMessageAt` on the doctor's thread list and thread | A waiting message can be seen. `awaitingDoctor` is true when a patient message is newer than the last approved reply. Opening a thread does not clear it |
| Optional `clientMessageId` on `POST /intakes/{id}/chat` | A retry stores nothing twice. The same id with other words is refused |
| A limit on messages per case per hour | Abuse and storage guard. Proposed 30, as the write-in matcher has; not a medical value. `429` means "not sent" |
| A fixed notice for a message to a doctor | The present notice says a doctor "has been asked to look at your messages". Nobody is notified of a later message |

Proposed notice (English draft; needs approval, then Urdu and Roman Urdu with native review):

> Your message was saved. A doctor may read it late, or not at all. If you need help now, do not wait: see a doctor or call Rescue 1122.

A message with a danger sign gets the fixed referral instead. A plain message changes no thread status and no SD-4 clock.

The doctor needs no new route here: edit, then approve, already works, and the text filter still blocks a flagged reply (SD-1).

Phone (T21):
- The patient box under the doctor thread. The phone's phrase check runs **first**, before anything is sent.
- Not acknowledged by the server means "Not sent": keep the words in the box, in memory only, and never write them to a log.
- Show the server's fixed notice and referral in this view (My Care hides `assistant` messages today).
- Enable the doctor's box and Approve on `doctor_replied` too, and show which threads are waiting.

### Step 3: sent safe and unclear cases

**Patient.** Add `to: "doctor"` to `POST /intakes/{id}/chat`. With it: the phrase check, the gate, store, the fixed notice. **No
agent and no model.** A danger sign escalates with the fixed referral. `409` if the case was not sent. Without it, the AI chat
works as today.

**Built as a proposal in PR for SD-11 (server only).** **Compatibility risk:** today's server ignores unknown keys, so an older server would hand a `to: "doctor"` message to the AI
chat. The phone must send it **only when the server has said it supports it**: add `doctorMessaging: {"canSend", "reason"}` to
`GET /intakes/{id}/chat`. The phone's chat parser refuses unknown keys, so the server adds the key **only when asked** (`GET /intakes/{id}/chat?include=messaging`), and
the phone asks only once it accepts it. No key means no box.

**Doctor.** Keep `POST /doctor/sent/{id}/reply` as it is, one first reply. Add `POST /doctor/sent/{id}/followups`
`{replyText, lastSeenMessageId}`: the gate first, then the same filter. `409 STALE_THREAD` if the patient wrote since the doctor
looked, `409 CASE_ESCALATED` if there is now a danger sign, and `409` before the first reply. A repeat with the same
`lastSeenMessageId` and text should store once. A separate route leaves the SD-3 tests as they are.

`awaitingDoctor` and `lastPatientMessageAt` go on `GET /doctor/sent` too. The doctor must be able to read the patient's messages
there; `GET /intakes/{id}/chat` already returns them.

## 5. Who may read and send

SD-4's rule stays the only access rule (`server/app/visibility.py`, in #142): the assigned doctor; every doctor for an
unassigned case, or for a red-flag case that has been shown to all. The patient reads and writes only their own case. A
physiotherapist gets nothing.

## 6. Privacy

- Messages are the patient's own words, kept in `chat_messages`, which is append-only. **There is no way to delete them**
  (SA-10, open). Free messaging stores more of them.
- The code-built doctor draft copies the patient's latest messages. I found no model that is given stored messages. A test
  must keep it so for `to: "doctor"`.
- Never in logs or error messages. The patient is told not to type names or other personal details.

## 7. Tests needed before it is done

- A danger phrase in a patient message escalates in every state, also after a reply, and returns the fixed referral.
- With a model configured that fails the test if called: no call for any message to a doctor.
- A region with no phrase list: refused, nothing stored.
- A retry stores once. The limit returns `429` and stores nothing.
- Every new route is covered by the walk over `{intake_id}` routes (SD-4 access).
- A flagged doctor text is never delivered, as a first reply or a follow-up.
- `awaitingDoctor` follows approved replies only, never reads or drafts.
- Phone: offline and unacknowledged sends say "Not sent"; the phrase check runs before sending; the urgent screen never waits.

## 8. Decisions needed

Under `CLAUDE.md` section 1, Taha's agreement settles a decision. It changes no safety rule in section 3.

| # | Question | Proposed |
|---|---|---|
| 1 | May an escalated thread have a patient box, given that a red flag shows only "see a doctor now", Connect to a doctor and Rescue 1122? | Yes, only inside the doctor thread reached through Connect to a doctor. Never on the urgent screen. If this is not clearly allowed by section 3, leave the box off for red flags |
| 2 | Regions without a phrase list | Patient box off, with the reason, until ZD-3 |
| 3 | The notice wording | The draft in step 2 |
| 4 | `to: "doctor"`, `doctorMessaging` and the follow-up route | As in step 3 |
| 5 | The hourly limit | 30 per case |

## 8a. Decision (Taha, 2026-12-02)

Recorded under the decision rule in `CLAUDE.md` section 1. Zaid's and Saud's agreement is not recorded. No clinician reviewed this. No safety rule in section 3 changes.

1. **Box on an escalated thread: yes, with limits.** Only inside the doctor thread, never on the urgent or unclear takeover screen, which stays "call 1122 / Connect to a doctor" only. **No box at all at the Emergency care level** (for example chest pressure or breathing); the only action there is calling 1122. Free text is never safety evidence: it never changes, clears or lowers a gate result. Only the structured follow-up route changes evidence.
2. **Box off without a phrase list: yes, and also per language.** With no phrase list for the region, or none for the patient's language (Urdu and Roman Urdu are still pending), the box stays off. A phrase list may only add a warning ("this sounds urgent, call 1122"), never reassure or clear.
3. **Notice: approved, with two changes.** It is shown persistently next to the composer **before** sending, not only after. It says "saved", never "sent" or "delivered". The text stays: "Your message was saved. A doctor may read it late, or not at all. If you need help now, do not wait: see a doctor or call Rescue 1122." Urdu and Roman Urdu need native review.
4. **`to: "doctor"`, `doctorMessaging` and the follow-up route: approved with conditions.** `doctorMessaging` is off by default and on per region and language only where a phrase list exists. The route does not feed the gate and is not an answer or movement event. A patient posts only to their own intake, with the same 403 for another patient's intake and for a missing one. Messages keep the original text, go through the ordered outbox with stable idempotency keys, and write an audit row. A length cap of about 1,000 characters. Doctor screens escape patient text. No gate rule, evaluator or fixture changes; parity is rerun.
5. **30 messages an hour per case: approved, with handling.** The server answers 429 with an error code. The phone then shows a clear message that repeats the 1122 advice, never fails silently, keeps the message in the outbox and retries with backoff (no tight loop). The limit never disables "call 1122" or "Connect to a doctor".

**Open after merging #152** (checked against the server code at merge time):
- ~~Per-language switch~~, ~~Emergency care level~~, ~~missing intake~~ and ~~length cap~~: **built for `to: "doctor"` messages** (Saud, draft change on top of #152; `docs/server-api.md`). The language switch is `READY_LANGUAGES` (English only today). **Not changed:** a message without `to`, so an urgent message to an escalated thread is never refused, and the chat route still creates a missing intake for it (as before).
- Phone side (T21): composer, notice before sending, outbox with backoff, 429 message with 1122, no box on the urgent screen.

## 9. Not in this design

- **Images and voice.** The buttons stay disabled. Before any design: what may be uploaded, where it is stored, who may see it,
  how it is deleted, the patient's consent, and how a danger in it would be handled when nothing can check it.
- Push notifications, "read" receipts, online status and reply-time promises.
- Messages without a connection: nothing is queued; the phone says "Not sent".
