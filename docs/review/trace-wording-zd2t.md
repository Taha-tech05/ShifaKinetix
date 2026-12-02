# Pain trace and offline wording (ZD-2T)

Draft, awaiting clinician review. Demo only, not for real patients.

**State: English wording approved by Zaid (2026-11-30). No app string is changed by this file.** The current strings are in #124
(`mobile/src/i18n/`, `trace.*`, read at commit `d129ad7`). Urdu and Roman Urdu are machine-written and not native-reviewed.
None of this wording changes a care level, and the safety check never reads the trace.

## 1. Trace guidance (replaces the three draft strings in #124)

### `trace.guidanceOther`

| Language | Wording |
|---|---|
| en | Part of your pain path may be outside the area you chose. The safety questions were chosen for that area only, so they may miss warning signs for other places. Please see a doctor about those places too. If it feels urgent, see a doctor now or call Rescue 1122. |
| ur | آپ کے درد کے راستے کا کچھ حصہ آپ کی چنی ہوئی جگہ سے باہر ہو سکتا ہے۔ حفاظتی سوالات صرف اسی جگہ کے لیے تھے، اس لیے دوسری جگہوں کی خطرے کی علامات کا پتا نہیں چل سکتا۔ ان جگہوں کے بارے میں بھی ڈاکٹر کو دکھائیں۔ اگر معاملہ فوری لگے تو ابھی ڈاکٹر کو دکھائیں یا ریسکیو 1122 پر کال کریں۔ |
| roman | Aap ke dard ke raste ka kuch hissa aap ki chuni hui jagah se bahar ho sakta hai. Hifazati sawal sirf usi jagah ke liye thay, is liye doosri jagahon ki khatre ki alamat ka pata nahi chal sakta. Un jagahon ke bare mein bhi doctor ko dikhayein. Agar mamla fori lage to abhi doctor ko dikhayein ya Rescue 1122 par call karein. |

Changes from the #124 draft:
- It no longer names `{{area}}`. That value can be the tapped sub-region, while the safety questions belong to the whole region.
- "May be outside": an unresolved stop can raise the flag without being certainly outside.
- It does not say that nothing else was checked: every region asks the chest and breathing questions.

### `trace.guidanceMany`

| Language | Wording |
|---|---|
| en | Your pain path covers many muscles, so these questions may not narrow them down. Please see a doctor so they can check. |
| ur | آپ کے درد کے راستے میں بہت سے پٹھے آتے ہیں، اس لیے یہ سوالات شاید ان میں فرق نہ کر سکیں۔ ڈاکٹر کو دکھائیں تاکہ وہ معائنہ کر سکیں۔ |
| roman | Aap ke dard ke raste mein bohat se pathay aate hain, is liye ye sawal shayad in mein farq na kar sakein. Doctor ko dikhayein taake woh muaina kar sakein. |

### `trace.cannotTellApart`

| Language | Wording |
|---|---|
| en | These questions cannot tell these muscles apart: {{names}} |
| ur | یہ سوالات ان پٹھوں میں فرق نہیں کر سکتے: {{names}} |
| roman | Ye sawal in pathon mein farq nahin kar sakte: {{names}} |

### A fix #124 needed before `guidanceOther` was true (done in `c4359ff`, merged)

The text below describes the code before that fix.

`mobile/src/trace/candidates.ts` raises `touches_chest_jaw_abdomen` for **any** stop in the chest, abdomen or head, including
the region the patient chose, and `TraceGuidance.tsx` shows `guidanceOther` for that flag. So a patient who chose the chest and
traced only inside it would be told the path goes outside. Found by reading the code; not run.

- Keep the doctor-facing flag as it is if wanted.
- Show `guidanceOther` only when a stop is, or may be, outside the chosen region.
- Tests: a path wholly inside a chosen chest, abdomen and head shows nothing; a path into another region shows it.

## 2. Depth question

**Not asked: no cited source. No wording is proposed.** Saud agrees the wording task can close without it (Saud's group message of 2026-12-01, passed on by Zaid; not recorded on GitHub). The only text is the placeholder `Q_DEPTH_PLACEHOLDER`, with no source, and the
findings docs say it never changed the ranking (`docs/movement-ux-findings.md`). I found no source for it in the repository and
did not search outside it. A depth question needs a cited source for what each answer means before any weight uses it.

## 3. Offline text

- **Trace:** no new string. It works offline, and `trace.draft` already says it is kept on the phone.
- **Typing is off:** no change here. The existing `care.typedOff*` strings and #126's `typedOffArea` give the reason.
- **For T17, when typed words are checked on the phone only** (proposed key `care.typedPhoneOnly`; not in any PR seen):

| Language | Wording |
|---|---|
| en | You are offline. Your words were checked on this phone only, against a fixed list of warning phrases. The list can miss things. Please answer with the buttons too. If it feels urgent, see a doctor now or call Rescue 1122. |
| ur | آپ آف لائن ہیں۔ آپ کے الفاظ صرف اسی فون پر خطرے کے جملوں کی ایک مقررہ فہرست سے ملائے گئے ہیں۔ فہرست سے کچھ باتیں رہ سکتی ہیں۔ بٹنوں سے بھی جواب دیں۔ اگر معاملہ فوری لگے تو ابھی ڈاکٹر کو دکھائیں یا ریسکیو 1122 پر کال کریں۔ |
| roman | Aap offline hain. Aap ke alfaz sirf isi phone par khatre ke jumlon ki aik muqarrar fehrist se milaye gaye hain. Fehrist se kuch baatein reh sakti hain. Buttons se bhi jawab dein. Agar mamla fori lage to abhi doctor ko dikhayein ya Rescue 1122 par call karein. |

  It must be shown whether or not a phrase matched, and never as a result: "not checked" or "no match" is never "no danger".
  It does not replace the hold or the fixed escalation when a phrase does match.

## Approval

- [x] Zaid approves the English wording (2026-11-30)
- [x] Taha agrees to close without a depth question. The offline "checked on this phone only" message moves to T17 (Taha's group message of 2026-12-01)
- [x] Saud agrees to close without a depth question (Saud's group message of 2026-12-01, passed on by Zaid; not recorded on GitHub)
- [ ] Native Urdu and Roman Urdu review (not done)
- [ ] Clinician review (not done)
