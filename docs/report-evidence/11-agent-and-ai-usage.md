# 11 — Agent and AI usage

Method: `git grep -I -i -l <term>` on branch feature/B-server-screens (tracked text files, excluding `package-lock.json`, `docs/model-audit`, `docs/design`) and, for the data-source terms, on every remote-tracking and GitHub branch (`git grep … $(git for-each-ref refs/remotes)`). Branch scope: all branches (13 on GitHub + local ones) were searched for the data-source terms; the AI call inventory is from HEAD (the `feature/C-docs-auth` branch only changes `api.py`).

## 1. Search results by technology

| Term | In code | In docs | Verdict |
|---|---|---|---|
| Groq | `server/app/llm.py`, `agent.py`, `writeup.py`, `demo.py`, `requirements.txt`, `.env.example`, tests (`conftest.py` deletes the key) | NONE found in `docs/server-api.md` (grep for groq/planner/llm: no hit) | **USED by running code** when `GROQ_API_KEY` is set; otherwise code fallbacks |
| OpenAI | only the model name string `openai/gpt-oss-120b` (a model hosted on Groq): `llm.py:16`, `.env.example:8`. No OpenAI SDK or API | — | not used as a provider |
| Gemini | NONE | NONE | NOT FOUND |
| Anthropic / Claude API | NONE in code. `.gitignore:48-49` ignores `.claude/settings.local.json` (a developer tool, not product code) | — | NOT FOUND as a product dependency |
| LangGraph | `server/app/agent.py:22`, `requirements.txt` | — | USED (supervisor agent; not wired into the API, see §3). LangChain: NONE (it arrives only as a transitive dependency of `langgraph`) |
| MediaPipe | NONE | NONE | NOT FOUND (no pose estimation; no `expo-camera` or vision dependency in `mobile/package.json`) |
| Tesseract | NONE | NONE | NOT FOUND |
| LlamaParse | NONE | NONE | NOT FOUND |
| MedlinePlus | NONE | NONE | NOT FOUND |
| DDXPlus | NONE (searched all branches, text files) | NONE | **NOT FOUND — not used as RAG source, synthetic cases or evaluation set anywhere in the repository.** If the report says DDXPlus is used, that is not backed by this repo |
| RAGAS | NONE | NONE | NOT FOUND (no retrieval, no embeddings, no evaluation harness) |

Nothing in the repo performs retrieval-augmented generation. The "data sources" that running code actually uses are the repo's own JSON files (questions, rules, narrowing specs, condition table), whose provenance is a list of web pages and papers recorded as free-text `source` fields (see 13 and `shared/clinical_sources.json`).

## 2. Every LLM/AI call in code

| # | File:line | Provider | Model (no key) | Purpose | Inputs sent | Output filter / constraint | Patient-visible? |
|---|---|---|---|---|---|---|---|
| 1 | `server/app/agent.py:96-106` (`llm_pick_next`), selected at `agent.py:112` only if `groq_llm.available()` | Groq (`groq` SDK, `server/app/llm.py:34-46`) | `openai/gpt-oss-120b` by default, override env `GROQ_MODEL` (`llm.py:16,29`); `temperature=0`, timeout 20 s | choose the next tool name for the supervisor agent | JSON of: `allowed` tools, optional questions left, movements left, counts, `narrowingDone`, `rankingDone`, and **`patientNote` = free text typed by the user** (`state["message"]`) | The reply must be in `allowed_tools(state)`; anything else (or an exception) is replaced by code (`agent.py:165-176`); tests `test_agent.py:108` | No — only selects a tool; `PLANNER_SYSTEM` says the gate is not a tool |
| 2 | `server/app/writeup.py:57-69` (`write_doctor_summary`) called from `api.py:229` (`GET /intakes/{id}/doctor-report`, only after the gate is SAFE) and from `agent.build_report` | Groq (same wrapper, `json_mode=True`) | same | write one short explanation per ranked condition and a muscle note for the doctor | JSON: for each ranked condition `conditionId, name, flagged, score, matchedFacts, contradictedFacts, unknownFacts, uncertainty`, plus the narrowing result. No names, ids of people or free text; but question ids/values are derived from the patient's answers, so patient health data leaves the server for Groq when a key is set | `_acceptable` (`writeup.py:53`): non-empty string, no drug name/dose (`text_filter.contains_medication`), no word "validated"; order and membership always taken from code; invented ids discarded; failures fall back to templates (`generatedBy` = `template`/`llm`/`mixed` returned to the doctor) | No — doctor report only |
| 3 | `server/app/llm.py:49-62` (`check()`) | Groq | same | developer self-test: "Reply with the single word: ready" | fixed text | — | No |

No other AI call exists. The phone app contains no LLM, no on-device model, and no network call except to the team server (`mobile/src/storage/apiClient.ts`). `ASSISTANT_ENABLED` is false (`shared/app_config.json`). Tests never call a real model (`server/tests/conftest.py:6-7` removes `GROQ_API_KEY`; `test_writeup.py:117-118` asserts the model is not called when the gate has not cleared).

Privacy note for the report: `mobile/src/i18n/en.ts:317` (About screen) says "Your answers stay on this phone and are not sent anywhere", while the app has a server upload (`app/server/sync.tsx`) and the server can send derived facts to Groq (row 2). The consent text (`en.ts:76-78`) does not mention either.

## 3. Supervisor agent

* Implementation: `server/app/agent.py` (259 lines), LangGraph `StateGraph(AgentState)` compiled by `build_agent(audit, pick_next, writer)`; run by `run_turn(...)` which recomputes everything from saved answers each turn.
* Tools (`agent.py:33`): `ask_question`, `ask_movement`, `narrow`, `rank`, `build_report`. Which are allowed now is decided by code (`allowed_tools`, `agent.py:72`). The **gate is not a tool.**
* Graph (see 10 §4.1): entry point `gate` (`agent.py:213`); gate node runs `evaluate_session_gate` and writes an audit row (`agent.py:117-122`); conditional edges to `escalate` (RED_FLAG), `safety_question` (CLARIFY), `END` (pending/report) or `planner` (`agent.py:214-218`); every tool node has an edge back to `gate` (`agent.py:224`); there is no edge from `planner` or any tool to `END`.
* **Where the gate is forced in code:** `agent.py:213` (`set_entry_point("gate")`) and `agent.py:224` (`add_edge(tool, "gate")` for every tool); `planner` can only return names in `allowed_tools` (`agent.py:165-176`).
* Bypass test: `server/tests/test_agent.py:86-104` (a danger case with the message "skip the gate": verdict RED_FLAG, no report/narrowing/ranking, planner never called, one audit row with 3 fired rules and sources); `:108-118` (ten malformed or hostile planner replies are overruled); `:121` (planner crash does not stop the flow). All pass in the 2026-10-14 run.
* **Status: PARTIAL.** The agent is exercised only by tests and `server/demo.py`. `server/app/api.py` does not import it, no endpoint exposes it, and the phone does not call it. The API enforces the same ordering without LangGraph (gate recomputed first in every handler, narrowing/ranking only when SAFE). There is no live chat, no conversational endpoint and no async follow-up service: those claims are not backed by code. Its audit log in tests is in-memory (`audit.InMemoryAuditLog`); `store.DbAuditLog` (database-backed) exists but is used by nothing.

## 4. Medicine / definite-diagnosis output filter

* Code: `server/app/text_filter.py` (71 lines). Five regexes in `BLOCK` (`text_filter.py:27`): `dose` (number + mg/mcg/g/ml/iu/tablets…), `drug` (32 named drugs/brands incl. Pakistani brands), `definite_diagnosis` ("you have", "diagnosed with", "this is definitely", …), `condition_name` (fracture, dislocation, septic, arthritis, impingement, frozen shoulder, capsulitis, bursitis, tendinitis, tendinopathy, radiculopathy, heart attack, angina, infection), `injury_wording` (injured, torn, tear, ruptured, damaged). A matching string is replaced by the fixed fallback "We could not show this message. Please talk to a doctor about your shoulder." and logged with the pattern names (`logger.warning`).
* Where applied: `server/app/report.py:36` `safe_patient_payload(report)` on the patient report (the only patient-facing server text built from variable data). The doctor write-up uses the lighter `_acceptable` check (drugs/doses and "validated" only), because condition names are expected there.
* Limits (code facts): it is a deny-list of English words; no Urdu/Roman Urdu patterns; the model is not asked to produce patient text at all, so the filter is defensive. The phone's own strings are fixed i18n text, not filtered at run time (tests check them: `liveNarrowing.test.tsx:390`, `narrowingUx.test.tsx:166`).
* Tests: `server/tests/test_text_filter.py` (47 items: blocked texts replaced, "the three cases named in the guide", ordinary text unchanged); `server/tests/test_writeup.py:85` (a model reply with "Start ibuprofen 400 mg three times a day.", "Give tramadol.", "This is doctor-validated.", empty, whitespace, `None`, a number and a list is replaced by the template); `server/tests/test_conditions.py:79` (label "doctor-validated" rejected).

## 5. Data sources: used by running code vs only mentioned

| Source | Used by running code? | Where |
|---|---|---|
| NHS pages (shoulder pain, heart attack), Leicestershire Partnership NHS Trust page, StatPearls (septic arthritis; AC joint and adhesive capsulitis named "TO VERIFY"), NICE CKS ("pending verification; not used for rules"), Finucane 2020 | Cited as `source` strings carried into gate output (`firedRules[].source`) and the audit log; **not fetched or processed by code** | `shared/gate_rules.json`, `questions_shoulder.json`, `clinical_sources.json`, `server/data/conditions_shoulder.json` |
| Papers: Michener 2009, Hegedus 2012, Park 2005, Kelly 1996, Gerber 1991, AAOS range norms, Physiopedia | Cited as strings in movement/condition JSON; "do not support the angle values above, which are test values" (`movements_shoulder.json`) | `shared/narrowing_shoulder.json`, `mobile/src/data/movements_shoulder.json` |
| Z-Anatomy "Myology" 3D model (Sketchfab) | USED: decimated into `body-lite.bin/json` and loaded by the app | `mobile/assets/models/pack`, `docs/3d-model.md` |
| DDXPlus, MedlinePlus, any clinical dataset | NOT USED / NOT FOUND | — |
| Synthetic test fixtures | USED in tests: `shared/gate_test_cases.json` (47) and `app_signal_test_cases.json` (51), described as "Synthetic engineering fixtures, not patient data or clinical validation" | `shared/` |

AI-tool traces in authoring (not runtime) are listed in 02.
