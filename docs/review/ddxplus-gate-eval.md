# The chest safety check on DDXPlus patients

Draft, awaiting clinician review. Demo only, not for real patients. Run by Saud (with Claude Code) on 2026-12-05.

## What this is, and what it is not

DDXPlus ([Fansi Tchango et al., NeurIPS 2022](https://github.com/mila-iqia/ddxplus), CC-BY) is a set of **synthetic** patients. Each one has a known condition, a severity from 1 (most severe) to 5, and answers to about 220 yes/no and multiple-choice questions. It is "evaluation only" in `server/app/rag/sources.py`, and the script reads it through the existing loader (`load_ddxplus_cases`), which checks that.

The check asks one question: **when a DDXPlus patient has chest pain, does our chest safety check (the gate, `server/app/gate.py`, chest bank `chest-4-universal`) escalate the severe ones?**

It is **not** a clinical validation:
- The patients are simulated, not real.
- DDXPlus does not ask our questions. Builder-made rules turn its answers into ours (the table below). They are draft and awaiting clinician review, and 10 of the 19 required chest questions have no DDXPlus counterpart.
- It covers the chest only. DDXPlus has almost no muscle or joint conditions, so it cannot test narrowing, the movements or the other 12 regions.
- It does not test the AI chat, the matcher or the phone.

## How it was run

- **Data:** the DDXPlus test split, from figshare ([doi:10.6084/m9.figshare.20043374](https://doi.org/10.6084/m9.figshare.20043374)), 134,529 patients. **No DDXPlus file is in the repo**, and the script prints counts only, never a patient.
- **Who is included:** patients who report pain (E_53) in a chest location (E_55: lower or upper chest, side of the chest, breast, back of the chest wall). There were 37,095.
- **Severe** means DDXPlus severity 1 or 2. **Less severe** means 3 to 5.
- **Script:** `python scripts/evaluate_ddxplus_gate.py <folder>`. Tests on made-up rows: `server/tests/test_ddxplus_gate_eval.py`.

### How DDXPlus answers become our answers

In DDXPlus, a question that is not listed for a patient was answered "no".

| Our chest question | From DDXPlus |
|---|---|
| `chest` (pressure or tightness) | pain described as "heavy" (E_54) |
| `breathing` | significant shortness of breath (E_66) |
| `spreads` | pain spreads (E_57) to an arm, the neck, jaw, upper tummy or back |
| `sweaty_sick` | sweating (E_50), nausea (E_148), light-headed (E_76) or about to faint (E_82), or E_66 |
| `pe_signs` | palpitations (E_155) or coughing blood (E_45) |
| `pe_leg_signs` | swelling (E_151) on a leg (E_152) |
| `new_neuro` | weakness in both arms or legs (E_84) or numbness in arms, legs and mouth (E_157). Past or present weakness (E_176) alone gives "Not sure", because it does not say the weakness is new |
| `chest_infection` | coloured sputum (E_77) or any fever (E_91) |
| `history_serious` | active or spread cancer (E_34, E_37), HIV (E_2) or rheumatoid arthritis (E_20) |
| `weight_loss` | weight loss in the last 3 months (E_162) |
| `pain_score` | pain intensity 0 to 10 (E_56) |
| `sudden_pressure`, `tearing`, `trauma`, `pneumothorax_signs`, `limb_cold`, `comes_goes`, `worried`, `persistent`, `rash` | **No DDXPlus counterpart.** DDXPlus has an onset-speed scale (E_59) but no agreed cut-off for "sudden", so none was invented |

### Two ways of filling the unmatched questions

- **As the app stores them** (`as_app`): "Not sure". This is what the app does. Because "Not sure" on a danger question is never treated as safe, nobody can come out SAFE in this mode. **The 0% SAFE in this mode comes from how it is built, not from the questions.**
- **Answered "no"** (`unmapped_no`): **not** how the app behaves. It shows what the matched questions catch by themselves, so a severe patient who comes out SAFE here is someone those questions miss.

## Results (test split, 37,095 patients with chest pain)

| Mode | Group | Patients | RED_FLAG | CLARIFY | SAFE |
|---|---|---|---|---|---|
| As the app stores them | severe (1-2) | 19,191 | 18,579 (96.8%) | 612 (3.2%) | 0 |
| As the app stores them | less severe (3-5) | 17,904 | 15,116 (84.4%) | 2,788 (15.6%) | 0 |
| Answered "no" | severe (1-2) | 19,191 | 18,579 (96.8%) | 0 | **612 (3.2%)** |
| Answered "no" | less severe (3-5) | 17,904 | 13,224 (73.9%) | 0 | 4,680 (26.1%) |

### By condition, unmatched questions answered "no"

| DDXPlus condition (severity) | Patients | RED_FLAG | SAFE |
|---|---|---|---|
| Acute pulmonary edema (1) | 2,587 | 100% | 0 |
| Possible NSTEMI / STEMI (1) | 2,908 | 100% | 0 |
| Boerhaave (2) | 1,942 | 100% | 0 |
| Pulmonary embolism (2) | 3,679 | 100% | 0 |
| Stable angina (2) | 2,385 | 100% | 0 |
| Unstable angina (2) | 2,879 | 100% | 0 |
| Myocarditis (2) | 1,468 | 90.8% | **135 (9.2%)** |
| Spontaneous pneumothorax (2) | 1,343 | 64.5% | **477 (35.5%)** |
| Pulmonary neoplasm (3) | 1,673 | 97.4% | 43 (2.6%) |
| Pneumonia (3) | 3,479 | 84.9% | 526 (15.1%) |
| GERD (3) | 2,557 | 0% | 2,557 (100%) |
| Spontaneous rib fracture (3) | 778 | 94.5% | 43 (5.5%) |
| Bronchitis (4) | 3,566 | 57.9% | 1,500 (42.1%) |
| Pericarditis (4) | 3,088 | 99.7% | 8 (0.3%) |
| Sarcoidosis (4) | 1 | 0% | 1 |
| Panic attack (5) | 2,762 | 99.9% | 2 (0.1%) |

When the app's own "Not sure" handling is used instead, every SAFE above becomes CLARIFY (the patient is asked the fixed follow-up, then escalated if still unsure).

The danger questions that escalated severe patients most often: `spreads` (16,323), `sweaty_sick` (15,707), `breathing` (13,094), `chest` (7,492), `pe_leg_signs` (5,879), `pe_signs` (3,108). A patient can match more than one.

## What this suggests (for Zaid and a clinician to judge, not changes)

1. **The matched questions escalate every severe heart, lung-clot and oesophagus patient** in this synthetic set (pulmonary edema, heart attack, both anginas, pulmonary embolism, Boerhaave: 100%).
2. **Pneumothorax is the weak spot.** 477 of 1,343 pneumothorax patients were not caught by the matched questions. Most of them have sharp or "knife-like" pain (E_54) that is worse on breathing in (E_220), but DDXPlus does not mark them as significantly short of breath (E_66). Our `pneumothorax_signs` question asks about sudden sharp pain **together with** sudden shortness of breath, so it may not catch them either. In the app they get CLARIFY, not SAFE, only because `pneumothorax_signs` has no DDXPlus counterpart here.
3. **Myocarditis:** 135 of 1,468 missed. Most are short of breath on small effort (E_64) but not "struggling to breathe now", and their pain gets worse with effort (E_218).
4. **The chest check escalates most less severe patients too** (73.9% even with unmatched questions answered "no"; panic attack 99.9%, pericarditis 99.7%). That is the expected direction for chest pain in a muscle app ("when in doubt, escalate"), but it means the chest region will rarely reach the muscle steps.
5. GERD never escalated: none of the matched danger signs was present in any GERD patient with chest pain.

No rule or question was changed. Any change to `shared/gate_rules_chest.json` or the chest questions needs A and C, both evaluators and the parity check (`CLAUDE.md` section 8).

## Limits

- Synthetic patients, generated from a knowledge base; real patients answer differently.
- The question mapping is the builder's, not a clinician's, and is the biggest uncertainty. A different reading of "heavy" or of "spreads" changes the numbers.
- Only the test split was run; the train and validation splits were not.
- DDXPlus has no chest muscle strain patients, so this says nothing about whether muscle chest pain is let through.
