# SA-11: checking what typed words mean, not only exact phrases (options and a first measurement)

Draft, awaiting clinician review. Demo only, not for real patients. **Taha chose option A on 2026-12-03.** It is implemented on
`feature/complete-region-wiring`; Zaid's and Saud's agreement is not recorded. The independent-evaluation runner is
`scripts/evaluate_sa11.py`; no independent sentence set or evaluation result is recorded yet.

## The problem

Today a typed danger is found only if the patient's words contain a listed phrase, word for word and in order. On made-up sentences
the lists catch a minority of dangers (below), and the shoulder's earlier trial caught 2 of 26. A missed phrase is not "no danger":
the fixed safety questions are still asked and the patient taps. But typed words alone then do not stop the patient.

## The rules that limit the choice

From `CLAUDE.md` section 3 and 6 and `docs/pending.md` SA-11:

- Only the deterministic gate decides RED_FLAG or SAFE. A method may **only open a fixed question or escalate, never answer or clear
  one**, and it runs **on top of** the phrase list, never instead of it.
- If it cannot run, the words are reported as **not checked**, never as "no danger".
- **No model call on the red-flag path.** The one exception today is the write-in matcher proposing a listed option, after the
  phrase check (Taha, 2026-11-30). A model that reads typed words to look for a danger sign would need that rule changed.
- Where it runs matters: an outside service would receive the patient's words (DEC-6).
- Done only when measured on sentences written by someone who did not build it, with caught, missed and false alarms recorded.

## Options

| | Option | Rule change? | Words leave the device? | Both detectors (Python and TypeScript) | Evidence |
|---|---|---|---|---|---|
| A | **A looser rule-based match**: every meaningful word of a listed phrase appears in the text, in any order, within a few words, after light stemming | No | No | Yes: both must agree (the parity test already exists) | **Measured below** |
| B | A small similarity model that runs on the server or the phone, comparing the words with the listed phrases | Probably a decision (it is a model, though not a hosted one) | Not if it runs locally | Hard: the two detectors would have to agree on a model | Not measured |
| C | A hosted language model that reads the words | **Yes**: `CLAUDE.md` section 6 | **Yes** | One call from the server | Not measured, not built |

## A first measurement of option A

A throw-away prototype (`scripts/sa11_trial/loose_matching_trial.py`, not used by the app) on the 9 regions whose phrases I measured. It
only decides whether a fixed question would open. **I wrote the sentences (`sentences.json`) and had seen the lists, so this is not
independent and not a real-world catch rate.** English with a few Roman Urdu.

| Region | Danger sentences | Exact catches | Looser catches | Ordinary sentences | Exact false alarms | Looser false alarms |
|---|---|---|---|---|---|---|
| lumbar | 24 | 10 | 15 | 16 | 0 | 0 |
| neck | 20 | 8 | 11 | 12 | 0 | 0 |
| head | 22 | 13 | 16 | 14 | 0 | 1 |
| chest | 17 | 9 | 13 | 10 | 0 | 1 |
| abdomen | 18 | 6 | 9 | 10 | 1 | 1 |
| hip | 16 | 5 | 7 | 10 | 0 | 0 |
| calf | 12 | 2 | 7 | 10 | 0 | 1 |
| knee | 34 | 15 | 18 | 20 | 0 | 0 |
| ankle | 29 | 6 | 11 | 18 | 0 | 0 |
| **all** | **192** | **74 (39%)** | **107 (56%)** | **120** | **1** | **4** |

The extra false alarms: "my neck is a bit stiff" (opens a head question about a stiff neck), "seene mein halka dard hai" (opens a chest
question), "my calf is a bit tight after running". An opened question only asks the patient to tap an answer.

**What it shows.** A simple rule, with no model and no outside service, found about 17 percentage points more of the made-up dangers
and added about 2.5 percentage points of false alarms. It still misses 44%. It does not understand meaning ("i cannot control my
bladder" still needs a listed phrase), so it is a step, not a solution.

## Decision by Taha (2026-12-03)

**Option A is chosen as the direction.** Keep today's exact match and add the looser rule-based match beside it. It needs no rule
change, keeps every word on the device, can be measured, and cannot clear anything. Options B and C are not chosen. The matcher is
implemented on `feature/complete-region-wiring`; Zaid's and Saud's agreement is not recorded.

## What I suggest

1. Keep today's exact match and the additive looser match together; either can only open a fixed question.
2. **Someone who did not build the detector writes new sentences** for the measurement, and the phrase lists get the wordings in the miss lists of
   `docs/review/*-typing-check.md`. That adds more than any matcher.
3. **Decide on B and C separately**, after A is measured. C needs Taha to change a hard rule and the privacy question answered first.

## What A would need if it is built

Both detectors changed together, the shared fixture and parity tests extended, a test that nothing it finds can answer or clear a
question, the same "not checked" behaviour when the phrase list is missing, an independent sentence set, and the review by Zaid AND Saud
that a detector change needs. The prototype's window (6 words), stop words and stemming are untuned guesses.

## Not done

The option-A matcher is built, but no independent measurement exists. A person other than the detector implementer must author the
case set and label expected question ids, including ordinary sentences. Urdu and Roman Urdu are not measured. Options B and C are
not measured and remain unchosen.
