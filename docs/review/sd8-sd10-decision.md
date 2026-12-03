# SD-8 and SD-10: Taha's go-ahead, and the limits built in

Draft, awaiting clinician review. Demo only, not for real patients.

## What happened

Saud asked Taha (message of 2026-12-02, `docs/pending.md` SD-8 and SD-10) whether the description and trace on the server (SD-8) and an
AI-suggested draft for red-flag cases (SD-10) are wanted. **Taha confirmed on 2026-12-03 that he wants SD-10 and approved the SD-10
exception below, including sending the reported answers (label/value pairs, no identifier) to Groq for the demo.** The original request
was relayed by Saud and is recorded as Taha's decision under the decision rule in `CLAUDE.md` section 1. Zaid's and Saud's agreement is
not recorded. No clinician reviewed anything. The SD-8 description route was not approved by this decision and is not built.

## Two hard rules are involved

| Task | Rule in `CLAUDE.md` | What the build needs |
|---|---|---|
| SD-10 | Section 6: "Do NOT add LLM calls ... in the red-flag path" (one exception: the write-in matcher) | A new exception (applied in `CLAUDE.md` section 6) |
| SD-8 description | Section 3: "A patient's typed words go only to `POST /answers/match` or the chat route" | A third route for typed words (not applied) |

**`CLAUDE.md` section 6 now carries the SD-10 exception.** The SD-8 description rule is unchanged. Both features stay **off by default
in code**, so nothing runs unless someone switches it on.

### Applied wording (SD-10)

> **SD-10 exception (decision by Taha, 2026-12-03):** a model may draft wording for the doctor's reply to a case the gate has already
> referred, only when a doctor asks, only from structured facts (region, care level, fixed rule reasons, and the reported answers as
> label/value pairs; never the patient's own words, name or email), with output checked by code and a fallback to the code-built draft.
> It never decides, changes or questions a safety result, never ranks or diagnoses, and is labelled "AI-generated, not a diagnosis".
> Off unless `SHIFA_AI_DRAFT=1`. Taha approved sending the reported answers to Groq for the demo; no identifier is sent.

### Not applied (SD-8 description)

`POST /sync/description` is still only a proposal for a third route for a patient's typed words. The rule in `CLAUDE.md` section 3 is
unchanged and this route is not built.

## SD-10: what is built

`POST /doctor/threads/{id}/suggestion` (`server/app/ai_draft.py`). Details: `docs/server-api.md`.

- **Off by default**; `409 AI_DRAFT_OFF` unless `SHIFA_AI_DRAFT=1`. The access check comes first.
- **Only when a doctor asks**, on a thread that is already escalated, after the safety gate has run again (audited, cause `ai_draft`) and
  said RED_FLAG. It never runs automatically, so it can never delay an escalation; the model call is made outside the database transaction.
- **What the model receives**: the region, the care level, the rules' fixed reasons, and the reported answers as label and value pairs.
  **Never** the patient's typed words, name, email or id. A test fails if any of them reaches the model.
- **What it may return**: exactly `{"doctorNote", "replyText"}`, each short. Code rejects anything else, anything the patient-text
  filter blocks (drugs, doses, definite diagnoses, injury wording), and anything that reassures ("do not worry", "minor", "can wait").
  Code always appends the fixed urgent advice as the last sentence.
- **Any failure** (no model, error, invalid or blocked output) gives today's code-built draft; the response says why.
- **Only a draft**: the doctor edits and approves it, and approval still refuses flagged text (SD-1). The note is the first line of the
  draft's plan, labelled "AI-generated, not a diagnosis".

### Decided (Taha)

- **The hosted model may receive the reported answers** (a health fact for each question). No identifier goes with them, but they leave
  the server for Groq. Taha approved this for the demo on 2026-12-03. Retention at the provider is not recorded here.

### Still to do

- Zaid: approve the prompt (`SYSTEM_PROMPT`) and the reassurance list (`REASSURING`) in `ai_draft.py`.
- The phone has no button for it yet; the normal "regenerate draft" is unchanged and never calls a model.
