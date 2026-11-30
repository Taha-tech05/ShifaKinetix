# Doctor list: fields and patient wording (ZD-R8)

Draft, awaiting clinician review. Demo only, not for real patients.

**State: fields and English wording approved by Zaid (2026-11-30); Saud has not agreed the fields. No app string, format or server route is changed by this file.**
Read from `develop`: `mobile/src/handoff/` (T9, #120) and `i18n/` (`doctorList.*`). Urdu and Roman Urdu below are
machine-written and not native-reviewed.

## 1. Fields (for SD-5 and SD-4)

These keep what T9 and `trace-and-description-change-request.md` section 5 already use. Nothing is added.

| Where | Fields | Rules |
|---|---|---|
| `GET /doctors`, each entry | `id` (text), `letter` (text), `demo` (always `true`) | The phone builds the name "Demo Doctor A" from `letter`. Demo accounts only. Same list and same order for everyone. One entry without `demo: true` and the whole list is refused |
| `POST /intakes/{id}/assignment` | `doctorId` (text, or `null` for any available doctor) | The patient's own assessment only |
| Its reply | acknowledged or not | The phone says "sent" only after an acknowledgement. Anything else is "not sent" |

**A patient is never sent or shown:** a doctor's real name, photo, contact, sign-in email or free text; specialty, qualification,
experience, rating, distance, price, online status or waiting time; any ranking, score, match or "recommended"; anything chosen
from the patient's answers, region, symptoms or gate result.

"Any available doctor" is the agreed label (R8). There is no availability field, so the app must not say that any doctor is
online or will answer.

## 2. Patient wording

**Unchanged:** `title`, `same`, `any`, `anySub`, `name`, `demo`, `confirm`, `urgentNote`, `notSent`.

### New: `doctorList.access`, while SD-4 is not built (needed now)

Choosing a doctor does not limit who sees a case: assessments upload on their own and every doctor account can open them. The
list does not say this today. Show it under `same`.

| Language | Wording |
|---|---|
| en | Choosing a doctor does not limit who can see your answers. Every doctor account on this demo server can open answers that have reached the server. |
| ur | ڈاکٹر چننے سے یہ حد نہیں لگتی کہ آپ کے جواب کون دیکھ سکتا ہے۔ جو جواب سرور تک پہنچ چکے ہیں، انہیں اس ڈیمو سرور کا ہر ڈاکٹر اکاؤنٹ کھول سکتا ہے۔ |
| roman | Doctor chunne se ye hadd nahin lagti ke aap ke jawab kaun dekh sakta hai. Jo jawab server tak pohanch chuke hain, unhein is demo server ka har doctor account khol sakta hai. |

### `doctorList.access` after SD-4

**Use only after SD-4 is built and tested on every read** (assessment list, report, audit and messages). It replaces the text above.

| Language | Wording |
|---|---|
| en | After you choose a doctor, other doctor accounts cannot open this assessment. Until a doctor is assigned, every doctor can see an assessment with a danger sign. People who manage the demo server may also be able to see your answers. |
| ur | جب آپ ڈاکٹر چن لیں تو دوسرے ڈاکٹر اکاؤنٹ یہ جائزہ نہیں کھول سکتے۔ جب تک کوئی ڈاکٹر مقرر نہ ہو، خطرے کی علامت والا جائزہ ہر ڈاکٹر دیکھ سکتا ہے۔ ڈیمو سرور چلانے والے لوگ بھی آپ کے جواب دیکھ سکتے ہیں۔ |
| roman | Jab aap doctor chun lein to doosre doctor account ye jaiza nahin khol sakte. Jab tak koi doctor muqarrar na ho, khatre ki alamat wala jaiza har doctor dekh sakta hai. Demo server chalane wale log bhi aap ke jawab dekh sakte hain. |

### Changed: `doctorList.sent` (no promise of a reply)

| Language | Wording |
|---|---|
| en | Your choice was sent: {{name}}. A reply may be late or may not come. Do not wait if you need help now. In an emergency call Rescue 1122. |
| ur | آپ کا انتخاب بھیج دیا گیا: {{name}}۔ جواب دیر سے آ سکتا ہے یا شاید نہ آئے۔ ابھی مدد چاہیے تو انتظار نہ کریں۔ ایمرجنسی میں ریسکیو 1122 پر کال کریں۔ |
| roman | Aap ka intikhab bhej diya gaya: {{name}}. Jawab der se aa sakta hai ya shayad na aaye. Abhi madad chahiye to intezar na karein. Emergency mein Rescue 1122 par call karein. |

### Changed: `doctorList.failed` (say what to do)

| Language | Wording |
|---|---|
| en | The list of doctors could not be loaded. If you are worried, see a doctor. In an emergency call Rescue 1122. |
| ur | ڈاکٹروں کی فہرست لوڈ نہیں ہو سکی۔ فکر ہو تو ڈاکٹر سے ملیں۔ ایمرجنسی میں ریسکیو 1122 پر کال کریں۔ |
| roman | Doctors ki fehrist load nahin ho saki. Fikar ho to doctor se milein. Emergency mein Rescue 1122 par call karein. |

## 3. Rules that stay

- Rescue 1122 and "see a doctor" never wait for the list or a choice. The urgent screen and SOS do not use the list.
- A red flag stays visible to every doctor until it is assigned (SD-4).
- No matching by condition or symptoms in version one.
- The reply from a demo doctor is a demo reply, never described as medical advice from a real or named doctor.

## Approval

- [x] Zaid approves the fields and the English wording (2026-11-30)
- [ ] Saud agrees the fields (SD-4, SD-5)
- [ ] Native Urdu and Roman Urdu review (not done)
- [ ] Clinician review (not done)
