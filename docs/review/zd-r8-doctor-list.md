# Doctor list: fields and patient wording (ZD-R8)

Draft, awaiting clinician review. Demo only, not for real patients.

**State: the first fields and English wording were approved by Zaid (2026-11-30). On 2026-12-01 Zaid also approved the access rules of section 3 and the new `access` wording for after SD-4. The two availability strings are approved too. Saud named the availability field `available` (Saud's group message of 2026-12-01, passed on by Zaid; not recorded on GitHub); Saud's agreement to the other fields and section 3 is not recorded. No app string, format or server route is changed by this file.**
Read from `develop`: `mobile/src/handoff/` (T9, #120) and `i18n/` (`doctorList.*`). Urdu and Roman Urdu below are
machine-written and not native-reviewed.

## 1. Fields (for SD-5 and SD-4)

These keep what T9 and `trace-and-description-change-request.md` section 5 already use, plus one availability flag (agreed 2026-12-01).

| Where | Fields | Rules |
|---|---|---|
| `GET /doctors`, each entry | `id` (text), `letter` (text), `demo` (always `true`) | The phone builds the name "Demo Doctor A" from `letter`. Demo accounts only. Same list and same order for everyone. One entry without `demo: true` and the whole list is refused |
| `GET /doctors`, each entry: availability flag | `available`: true or false | A demo setting. The phone must accept the field **before** the server sends it. The server refuses an assignment to an unavailable doctor |
| `POST /intakes/{id}/assignment` | `doctorId` (text, or `null` for any available doctor) | The patient's own assessment only |
| Its reply | acknowledged or not | The phone says "sent" only after an acknowledgement. Anything else is "not sent" |

**A patient is never sent or shown:** a doctor's real name, photo, contact, sign-in email or free text; specialty, qualification,
experience, rating, distance, price, online status or waiting time (the availability flag is a demo setting, not online status); any ranking, score, match or "recommended"; anything chosen
from the patient's answers, region, symptoms or gate result.

"Any available doctor" is the agreed label (R8). The availability flag does not mean a doctor is online or will answer, and the
app must not say so. What the phone shows if the flag is missing or malformed is not decided.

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

### `doctorList.access` after SD-4 (changed and approved 2026-12-01)

**Use only after SD-4, with the section 3 rules, is built and tested on every read** (assessment list, report, audit and messages). It replaces the text above. The times are not named to the patient: they are demo placeholders.

| Language | Wording |
|---|---|
| en | After you choose a doctor, a case without a danger sign can be seen only by that doctor. If it has a danger sign and is not acknowledged or replied to in time, or your doctor becomes unavailable, other doctors can see it. Until a doctor is assigned, doctors can see your assessment. People who manage the demo server may also be able to see your answers. A reply is not guaranteed. In an emergency, do not wait: call Rescue 1122. |
| ur | جب آپ ڈاکٹر چن لیں تو خطرے کی علامت کے بغیر کیس صرف وہی ڈاکٹر دیکھ سکتا ہے۔ اگر اس میں خطرے کی علامت ہو اور وقت پر اسے دیکھنے کی تصدیق یا جواب نہ ملے، یا آپ کا ڈاکٹر دستیاب نہ رہے، تو دوسرے ڈاکٹر اسے دیکھ سکتے ہیں۔ جب تک کوئی ڈاکٹر مقرر نہ ہو، ڈاکٹر آپ کا جائزہ دیکھ سکتے ہیں۔ ڈیمو سرور چلانے والے لوگ بھی آپ کے جواب دیکھ سکتے ہیں۔ جواب کی ضمانت نہیں۔ ایمرجنسی میں انتظار نہ کریں: ریسکیو 1122 پر کال کریں۔ |
| roman | Jab aap doctor chun lein to khatre ki alamat ke baghair case sirf wohi doctor dekh sakta hai. Agar is mein khatre ki alamat ho aur waqt par ise dekhne ki tasdeeq ya jawab na mile, ya aap ka doctor dastiyab na rahe, to doosre doctor ise dekh sakte hain. Jab tak koi doctor muqarrar na ho, doctor aap ka jaiza dekh sakte hain. Demo server chalane wale log bhi aap ke jawab dekh sakte hain. Jawab ki zamanat nahin. Emergency mein intezar na karein: Rescue 1122 par call karein. |

### New: availability (approved 2026-12-01; only with the availability flag)

| Key | en | ur | roman |
|---|---|---|---|
| `doctorList.unavailable` | Not available | دستیاب نہیں | Dastiyab nahin |
| `doctorList.availability` | "Available" means you can choose this doctor. It does not mean the doctor is online now or will reply. If you need urgent help, do not wait for a doctor here. See a doctor in person or call Rescue 1122. | "دستیاب" کا مطلب ہے کہ آپ اس ڈاکٹر کو چن سکتے ہیں۔ اس کا مطلب یہ نہیں کہ ڈاکٹر ابھی آن لائن ہے یا جواب دے گا۔ اگر آپ کو فوری مدد چاہیے تو یہاں ڈاکٹر کا انتظار نہ کریں۔ خود جا کر ڈاکٹر کو دکھائیں یا ریسکیو 1122 پر کال کریں۔ | "Dastiyab" ka matlab hai ke aap is doctor ko chun sakte hain. Is ka matlab ye nahin ke doctor abhi online hai ya jawab dega. Agar aap ko fori madad chahiye to yahan doctor ka intezar na karein. Khud ja kar doctor ko dikhayein ya Rescue 1122 par call karein. |

An unavailable doctor cannot be chosen. "Any available doctor" stays.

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

## 3. Access rules for SD-4 (confirmed by Zaid and Taha, 2026-12-01, in messages; Saud's agreement not recorded; not built)

- The urgent screen and Rescue 1122 never wait for the list, a choice or any of these rules. The urgent screen and SOS do not use the list.
- The patient picks an available doctor, or "any available doctor". Unassigned cases stay as they are today. That differs from the SD-4 line in `pending.md` (logged there).
- **No danger sign, doctor assigned:** the chosen doctor only.
- **Danger sign, doctor assigned:** if the doctor does not tap **Acknowledge** within 5 minutes, every doctor sees it. After Acknowledge, with no reply within 30 minutes, every doctor sees it again. Opening or listing a case is not an acknowledgement. Both times are configurable demo placeholders for the doctor to confirm, stored with timestamps. They are not a medical response time and promise no reply.
- The first timer starts at the red flag or the assignment, whichever is later. An earlier acknowledgement does not count for a new red flag.
- **Only an approved reply made available to the patient after that red flag stops the timers.** Drafts and automatic messages do not. It does not mean the patient has read it.
- **A new red flag after a reply starts the rules again.** "New" means something entered after the reply contains a danger sign, even a repeated one, or triggers another rule. Rechecking unchanged data does not count. **Server change needed:** a replied thread does not escalate again today.
- Missing or invalid time settings or timestamps, or an unavailable assigned doctor, show the red-flag case to every doctor at once, also after Acknowledge.
- Once a case is shown to every doctor, a late Acknowledge or the doctor becoming available again does not hide it before a reply. An approved reply from any doctor then counts.
- Showing a case to every doctor notifies nobody. Not decided: who sees it after that reply.
- A red flag stays visible to every doctor until it is assigned.
- No matching by condition or symptoms in version one.
- The reply from a demo doctor is a demo reply, never described as medical advice from a real or named doctor.

## Approval

- [x] Zaid approves the first fields and English wording (2026-11-30)
- [x] Zaid approves the section 3 rules and the `access` wording after SD-4 (2026-12-01)
- [x] Zaid approves the two availability strings (2026-12-01)
- [x] Saud names the availability field: `available` (Saud's group message of 2026-12-01, passed on by Zaid; not recorded on GitHub)
- [ ] Saud agrees the fields and section 3 (SD-4, SD-5)
- [ ] Native Urdu and Roman Urdu review (not done)
- [ ] Clinician review (not done)
