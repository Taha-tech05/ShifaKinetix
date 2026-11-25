# Does the reference-text search find the right chapter?

Draft, awaiting clinician review. Demo only, not for real patients. Owner: Saud (server). **This measures the search, not medicine.**

`python -m app.rag.retrieval_eval` asks the keyword index (BM25) and the pgvector store the same 20 shoulder questions and checks whether a
passage about the right topic comes back near the top. The questions and the expected words are in `server/data/rag_eval_set.json`.

## How to run it

```
cd server
set DATABASE_URL=postgresql+psycopg://postgres:postgres@127.0.0.1:5433/shifakinetix   (the Docker database, see docs/rag-pgvector.md)
python -m app.rag.retrieval_eval --chunks C:\path\to\rag_shoulder_all.jsonl
python -m app.rag.retrieval_eval --backend keyword --chunks ...     (keyword only: needs no database and no model)
```
The chunk file is local and never in git (StatPearls is CC BY-NC-ND). The report lists every question that missed in the top 3, with what came back.

## What counts as a hit

- **Strict:** the passage TITLE contains an expected word. StatPearls titles read "Condition -- Section", so this is a fair test of "is this the right chapter".
  A textbook chunk has only the book's name as title, so it can never be a strict hit.
- **Lenient:** the title OR the passage text contains an expected word. This is the fairer rate when textbooks are in the index, but it is looser:
  a passage can mention a word in passing.
- A question is **answerable** when some chunk title in the corpus contains an expected word. The strict rate uses answerable questions only.
  (Here all 20 were answerable by this loose test, so the test did not set any aside.)

## Result (2026-11-25, 2,605 shoulder chunks, model BAAI/bge-small-en-v1.5, top 5)

| | hit@1 | hit@3 | hit@5 | mean reciprocal rank |
|---|---|---|---|---|
| keyword, strict | 35% | 55% | 65% | 0.47 |
| **pgvector, strict** | **45%** | **60%** | **70%** | **0.54** |
| keyword, lenient | 50% | 80% | 85% | 0.64 |
| pgvector, lenient | 55% | 75% | 85% | 0.66 |

By kind of question (hit@3):

| | questions | keyword strict / lenient | pgvector strict / lenient |
|---|---|---|---|
| **condition name** (what the server searches today) | 8 | 75% / 88% | **88% / 100%** |
| symptom wording (a starter set) | 12 | 42% / 75% | 42% / 58% |

## What this does and does not show

- **The sample is small.** 8 and 12 questions: one question is 12% and 8%. A gap of one or two questions is not evidence that one search is better.
- On the **condition names**, which is what the doctor report really sends (`app/evidence.py` uses the condition's name), pgvector found the right
  chapter in the top 3 for 7 of 8, the keyword index for 6 of 8.
- On **symptom sentences** the two tie on strict hits, and the keyword index is ahead on lenient hits. They fail on **different** questions, so using
  both together (hybrid search) might beat either. That is a guess until it is tested; it is not built.
- **Strict undercounts a fair answer.** For "Rotator cuff related shoulder pain" pgvector returned "Supraspinatus Tendonitis" first: a rotator cuff
  tendon, but the title lacks the words "rotator cuff", so it counts as a miss.
- **They miss different questions.** In the top 3 the keyword index missed 9 of 20 and pgvector 8 of 20, but only **4 questions were missed by both**:
  "cannot rotate the arm outward and the stiffness is slowly getting worse", "fall onto the point of the shoulder with a bump on top", "hot swollen
  painful shoulder joint with a fever" and "chest pain spreading to the left arm and shoulder". The keyword index alone missed the condition names
  "Possible joint infection" and "Possible referred pain from a neck nerve" (pgvector found both) and three symptom questions; pgvector alone missed the
  "Rotator cuff related shoulder pain" name (see the next point) and three symptom questions. So even a perfect combination of the two reaches at most 16 of
  20 (80%) on strict hits at 3.
- **The shared misses are search misses, not a missing corpus.** The corpus does hold chapters on those topics (checked against the chunk titles: for
  example "Posterior Myocardial Ischemia -- History and Physical" and "Septic Arthritis of the Acromioclavicular Joint"), but only a few among 2,605
  chunks (5 titles with a heart word, 10 with an infection word), and a symptom sentence does not land on them. These are the dangerous topics, so
  they are the ones to watch if the search is changed. Whether the corpus covers them well enough is a question for the team and the doctor.
- **The expected words are retrieval labels, not clinical statements.** The 8 condition-name questions are copied from `conditions_shoulder.json` (a test
  keeps them in step). The 12 symptom questions were written by Saud's assistant as a starter set for Zaid to review and extend. No clinician has
  reviewed any of it.
- **A good score does not make a passage correct or safe to show.** The doctor report still shows only a quoted sentence that passes the citation check,
  only to the doctor, labelled as reference text and not a diagnosis.

## To extend it

Add a question to `server/data/rag_eval_set.json`: an `id`, the `query`, `expectTitleAny` (words that should be in the title of a good chapter), and an
`origin`. A test fails if a condition name in the set drifts from `conditions_shoulder.json`, and the loader refuses a set that is not labelled as a
draft. Zaid is the right owner for a bigger, reviewed set.
