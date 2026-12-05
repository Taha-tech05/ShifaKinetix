# RAG data: what we built and why (simple version)

Demo only, not for real patients. All clinical content is draft, awaiting clinician review.

## The idea in three lines

1. The chatbot should answer from trusted medical text, not from memory. That is RAG: first **find** the right pieces of text, then let the AI **write** from them, with a citation.
2. We do not trust every dataset the same way. Each one has a **role** and a **licence check**, and the code enforces it.
3. Only shoulder text goes in for now, because the mid-term scope is the shoulder.

## The four datasets and their roles

| Dataset | What it is | Role in our project | Status |
|---|---|---|---|
| **StatPearls** | Free medical articles from NCBI Bookshelf | **Retrieval** (the chatbot may quote it) | On. Licence is CC BY-NC-ND 4.0 (see below). Downloaded from NCBI's official FTP service, never scraped. |
| **MedRAG textbooks** | 18 general medicine textbooks | **Retrieval**, by team decision | **On, for the local demo only.** The dataset states no licence and the books are copyrighted, so this is a team decision (2026-11-23), not a licence. Chunk files are never committed. Always filtered to MSK and the region first. Ask the supervisor before any use beyond the demo. |
| **DDXPlus** | A synthetic set of patients with known diagnoses (CC-BY) | **Testing only**, never shown to the chatbot | **Allowed, but not used.** A loader exists (`load_ddxplus_cases`), and the index refuses DDXPlus as search content. No DDXPlus file is in the repo and no evaluation has been run with it (checked on every branch, 2026-12-05). Do not describe the project as validated on DDXPlus. |
| **GBD Pakistan** | Official disease-burden statistics (IHME) | **Tie-breaker only** | **Allowed, but not used.** `shared/rag/gbd_pakistan_priors.json` is partly filled and `server/app/rag/priors.py` can load it, but the ranking never calls it, so equal scores are not broken by it (checked 2026-12-05). |

"Off" is not a bug. The code refuses to load a dataset until someone confirms its licence in a reviewed PR. That is deliberate.

### What the StatPearls licence (CC BY-NC-ND 4.0) means for us

- **BY (credit)**: we always keep the article title and source with each chunk and cite StatPearls and the authors wherever the text is shown.
- **NC (non-commercial)**: fine for a final-year project demo. A commercial product would need permission.
- **ND (no derivatives)**: we may not publish changed versions. We only cut the text into chunks (no rewording), the chatbot quotes it with a citation, and the downloaded archive and chunk files are never committed to the repo (they are in `.gitignore`).

## How the pieces work

**1. Sources registry** (`server/app/rag/sources.py`)
A list of every dataset with its role, licence and "confirmed?" flag. Every loader asks it for permission first. DDXPlus can never be turned into search content, even by mistake.

**2. Loaders** (`server/app/rag/loaders.py`)
Read downloaded files from disk. No scraping. Each text is cut into small overlapping chunks (about 180 words) so the search can find the right paragraph.

**3. Two-stage filter** (`server/app/rag/msk_filter.py` and `keywords.py`)
Every dataset is full of diseases that have nothing to do with muscles or bones (malaria, diabetes, heart attacks). So each text passes two gates, in this order:

- **Stage 1, MSK filter**: is this about bones, muscles, joints, tendons or the spine at all? If not, it is thrown away. Words in `shared/rag/keywords_msk.json` plus the official ICD-10-CM chapter 13 titles in `shared/rag/msk_icd_category_titles.tsv`. Three layers:
  - **Official**: category names straight from ICD-10-CM (so we can show where each word came from), e.g. "osteoarthritis of knee", "gout".
  - **Clinical**: terms confirmed in ICD sub-codes, e.g. "sciatica", "rotator cuff".
  - **Everyday**: words ICD does not use, e.g. "tennis elbow", "slipped disc".
- **Stage 2, region filter**: which body part? Keeps only shoulder text for now (`shared/rag/keywords_shoulder.json`: official, clinical, and English plus Roman Urdu patient words such as "kandhe mein dard"). Passing `region=None` keeps all MSK text, ready for other body parts later.

Matching is whole-word, so "gout" does not fire inside "ragout".

Tricky word: **"ganglion"**. It can mean a harmless cyst on the wrist or a nerve cluster in the brain. It only counts as MSK when "cyst", "wrist", "hand" or "tendon sheath" is nearby and no nerve word is, and it never makes a chunk "shoulder" by itself.

**4. Body region to ICD-10-CM codes** (`shared/rag/region_icd10.json`)
A table linking a region on the 3D body (shoulder) to official diagnosis codes (e.g. M75.4 impingement). It is a separate file from the keywords, as the team agreed.

**5. GBD priors** (`shared/rag/gbd_pakistan_priors.json`, `server/app/rag/priors.py`)
Prevalence numbers for Pakistan, used only to break ties. Right now only low back pain (7,462 per 100,000, 2021) is filled in. The other numbers are `null` until copied from the IHME tool, because we do not guess numbers.

## How to build the StatPearls shoulder corpus

The Hugging Face copy of StatPearls is empty on purpose: its authors are not allowed to redistribute it. So we download it from NCBI ourselves.

1. Licence already checked on the book page (https://www.ncbi.nlm.nih.gov/books/NBK430685/): CC BY-NC-ND 4.0, recorded in `server/app/rag/sources.py`. Mention it in the PR.
2. Download the 1.9 GB archive from the official NCBI FTP: https://ftp.ncbi.nlm.nih.gov/pub/litarch/3d/12/statpearls_NBK430685.tar.gz
3. From the `server/` folder run: `python -m app.rag.statpearls_nxml statpearls_NBK430685.tar.gz out/statpearls_shoulder.jsonl`

The script reads the archive directly (nothing is unpacked to disk), cuts each article into paragraph-sized snippets with their headings as the title, and keeps only the shoulder ones. A broken file is skipped, and files that try XML tricks are rejected. Do not commit the downloaded archive or the output file.

## What to say in the demo

- "Before using any dataset we checked its licence. Two are enabled, two stay off until confirmed."
- "DDXPlus is used only to test us. The chatbot never sees it."
- "The code enforces this. If someone tries to use a dataset the wrong way, it raises an error, and there is a test for it."
- "Before anything else, every text goes through an MSK filter based on the official ICD-10-CM list, so malaria or diabetes text never reaches the chatbot. Then we narrow to the shoulder."
- "We handle confusing words like ganglion, which can mean a wrist cyst or a brain structure."
- "Population statistics only break ties. They never decide a diagnosis."

## Still to do (open items)

- Ask the supervisor whether quoting StatPearls text in chatbot answers (with citation) is acceptable under the no-derivatives term.
- Ask the supervisor to confirm that using the MedRAG textbooks (no stated licence, copyrighted books) for the demo is acceptable.
- Zaid and the doctor validate the ICD-10 table and the keyword lists. Note that ICD chapter M also includes connective-tissue diseases (lupus, scleroderma, vasculitis, M30-M36) that are not strictly bones or muscles. Taha's list keeps them; the doctor decides if they stay.
- Taha's full code list (`msk_icd_codes_full_8592.txt`, 8,592 codes) is not copied into the repo. The filter only needs the 76 category titles.
- Fill the remaining GBD numbers from IHME.
- Connect the chunks to the pgvector store: **built**, see `docs/rag-pgvector.md` (optional; the keyword index stays the default).

## Sources

- NCBI Bookshelf FTP and distribution policy: https://www.ncbi.nlm.nih.gov/books/about/ftp/
- MedRAG textbooks: https://huggingface.co/datasets/MedRAG/textbooks
- DDXPlus (CC-BY): https://github.com/mila-iqia/ddxplus
- GBD low back pain, Pakistan: https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12553505/

## Retrieval and citation checking (`server/app/rag/retrieval.py`)

In simple words: when the doctor-side write-up quotes a book, code checks the quote. The model never gets to invent a source.

- **Region-scoped.** `search(query, region)` only returns chunks of that one region (a shoulder question can never get a knee chunk). A chunk with no region is never indexed.
- **Only allowed sources.** The index refuses anything that is not a licence-confirmed retrieval source (DDXPlus and the GBD priors are refused; textbooks are allowed by the team decision recorded in `sources.py`).
- **Attribution travels with the text.** Every passage carries its source credit (StatPearls is CC BY-NC-ND: credit it, quote it word for word, never reword it).
- **Citations are checked by code.** `check_citations` accepts a citation only if (1) its chunk id was retrieved for that question and (2) its quote appears word for word in that chunk (case, punctuation and spacing ignored; quotes under 4 words prove nothing). An invented id, a paraphrase, or a quote from a chunk that was not retrieved is reported. `check_markers` does the same for `[[chunk-id]]` markers in a write-up.
- **Local corpus only.** The chunk file is read from the path in `RAG_CHUNKS_PATH` and is never committed. With no file configured, retrieval is simply absent (no error).
- **BM25 by default, pgvector optional.** The keyword index is lexical and needs no new dependency. The pgvector store answers the same `search(query, region, k)` call and is switched on with `RAG_BACKEND=pgvector` (PostgreSQL with the `vector` extension and the optional `fastembed` package): see `docs/rag-pgvector.md`.

Not wired into the write-up yet: connecting retrieval to `writeup.py` is a separate change, because it alters what the doctor sees.

### Try it (local only)

```
python -m app.rag.retrieval build statpearls_msk.jsonl statpearls_shoulder_chunks.jsonl shoulder
python -m app.rag.retrieval search statpearls_shoulder_chunks.jsonl shoulder painful arc test
set RAG_CHUNKS_PATH=statpearls_shoulder_chunks.jsonl     (PowerShell: $env:RAG_CHUNKS_PATH = "...")
```

On the real MSK extract (12,883 records) the shoulder filter keeps 2,402 chunks. "painful arc test" returns the Shoulder Impingement chapter first; a knee query on the shoulder index returns nothing. The output files stay out of git (CC BY-NC-ND).

### Adding the textbooks (local only)

```
# download the .jsonl books you want from https://huggingface.co/datasets/MedRAG/textbooks (folder "chunk")
python -m app.rag.retrieval build Anatomy_Gray.jsonl anatomy_chunks.jsonl shoulder textbooks     (once per book)
python -m app.rag.retrieval merge rag_shoulder_all.jsonl statpearls_shoulder_chunks.jsonl anatomy_chunks.jsonl ...
set RAG_CHUNKS_PATH=rag_shoulder_all.jsonl
```

With 8 books (Gray's Anatomy, Harrison's, Schwartz's Surgery, Adams' Neurology, Robbins, Pathoma, First Aid 1 and 2) the shoulder filter keeps 203 textbook chunks; with StatPearls that is 2,605 chunks in total. In the doctor report each condition shows one passage per source when both have a relevant sentence, and each source's credit line is shown. A sentence is shown only if it contains a distinctive word of the condition's name (not just "shoulder" or "pain").
