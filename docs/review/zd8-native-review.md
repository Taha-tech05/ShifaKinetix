# Native Urdu and Roman Urdu review (ZD-8)

Draft, awaiting clinician review. Demo only, not for real patients. **Nothing here is reviewed until a batch below is ticked by the person who read it.** Batches 1 to 6 are ticked (Zaid). Batches 7 to 23 are not checked.

For each row check the Urdu and the Roman Urdu against the English: same meaning, natural wording, nothing missing or added. Safety text must tell the patient what to do just as clearly as the English.

Not in this sheet: the 12 draft phrase lists (`s10-region-phrases.md`). The safety question banks hold no Urdu or Roman Urdu fields.

## A. Safety-related app text: 127 rows

### Batch 1

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 1 | Describe your pain | اپنا درد بیان کریں | Apna dard bayan karein | `describe.title` |
| 2 | Draft, awaiting clinician review. Demo only. Nothing on this step is sent. | مسودہ، ڈاکٹر کے جائزے کا منتظر۔ صرف ڈیمو۔ اس مرحلے پر کچھ نہیں بھیجا جاتا۔ | Draft, doctor ke jaaize ka muntazir. Sirf demo. Is qadam par kuch nahi bheja jata. | `describe.draft` |
| 3 | Before you type | لکھنے سے پہلے | Likhne se pehle | `describe.consentTitle` |
| 4 | What you type here is not sent anywhere, and no doctor can see it. | آپ جو یہاں لکھیں گے وہ کہیں نہیں بھیجا جاتا، اور کوئی ڈاکٹر اسے نہیں دیکھ سکتا۔ | Aap yahan jo likhein ge woh kahin nahi bheja jata, aur koi doctor usay nahi dekh sakta. | `describe.consentStays` |
| 5 | This phone compares your words with a short list of warning phrases. If one matches, the app asks you a fixed safety question. It keeps which question, how long your text was and a code made from it. It does not keep your words. The list misses many ways of saying things. | یہ فون آپ کے الفاظ کا خطرے کے چند جملوں کی ایک مختصر فہرست سے موازنہ کرتا ہے۔ اگر کوئی جملہ مل جائے تو ایپ آپ سے ایک مقررہ حفاظتی سوال پوچھتی ہے۔ فون یہ رکھتا ہے کہ کون سا سوال تھا، آپ کی تحریر کتنی لمبی تھی اور اس سے بنا ایک کوڈ۔ آپ کے الفاظ نہیں رکھے جاتے۔ یہ فہرست بات کہنے کے بہت سے طریقے نہیں پکڑتی۔ | Yeh phone aap ke alfaz ka khatre ke jumlon ki aik mukhtasar fehrist se muqabla karta hai. Agar koi jumla mil jaye to app aap se aik muqarrar hifazati sawal poochti hai. Phone yeh rakhta hai ke kaun sa sawal tha, aap ki tehreer kitni lambi thi aur us se bana aik code. Aap ke alfaz nahi rakhe jate. Yeh fehrist baat kehne ke bohat se tareeqe nahi pakarti. | `describe.consentPhrases` |
| 6 | Your words are kept only while the app is open. | آپ کے الفاظ صرف اس وقت تک رہتے ہیں جب تک ایپ کھلی ہے۔ | Aap ke alfaz sirf tab tak rehte hain jab tak app khuli hai. | `describe.consentKept` |
| 7 | This is a demo, not for real patients. Do not type your name or other personal details. Typing is optional. | یہ ڈیمو ہے، اصل مریضوں کے لیے نہیں۔ اپنا نام یا دوسری ذاتی معلومات نہ لکھیں۔ لکھنا آپ کی مرضی ہے۔ | Yeh demo hai, asli mareezon ke liye nahi. Apna naam ya doosri zaati maloomat na likhein. Likhna aap ki marzi hai. | `describe.consentDemo` |
| 8 | I agree, let me type | میں متفق ہوں، مجھے لکھنے دیں | Main mutafiq hoon, mujhe likhne dein | `describe.agree` |
| 9 | No, skip typing | نہیں، لکھنا چھوڑ دیں | Nahi, likhna chhor dein | `describe.decline` |
| 10 | In your own words, what does the pain feel like and when did it start? This does not replace the safety questions. If it feels urgent, call 1122. | اپنے الفاظ میں بتائیں کہ درد کیسا لگتا ہے اور کب شروع ہوا؟ یہ حفاظتی سوالات کی جگہ نہیں لیتا۔ اگر معاملہ فوری لگے تو 1122 پر کال کریں۔ | Apne alfaz mein batayein ke dard kaisa lagta hai aur kab shuru hua? Yeh hifazati sawalon ki jagah nahi leta. Agar mamla fori lage to 1122 par call karein. | `describe.prompt` |
| 11 | Describe your pain | اپنا درد بیان کریں | Apna dard bayan karein | `describe.inputLabel` |
| 12 | {{n}} of {{max}} characters | {{max}} میں سے {{n}} حروف | {{max}} mein se {{n}} huroof | `describe.count` |
| 13 | That is too long. Shorten it to keep it. Nothing has been cut off. | تحریر بہت لمبی ہے۔ رکھنے کے لیے اسے مختصر کریں۔ کچھ بھی کاٹا نہیں گیا۔ | Tehreer bohat lambi hai. Rakhne ke liye isay mukhtasar karein. Kuch bhi kaata nahi gaya. | `describe.tooLong` |
| 14 | Keep my words | میرے الفاظ رکھیں | Mere alfaz rakhein | `describe.keep` |
| 15 | Skip this step | یہ مرحلہ چھوڑ دیں | Yeh qadam chhor dein | `describe.skip` |
| 16 | Your words are kept on this phone while the app is open. Nothing was sent, and no doctor can see them. If you are worried, see a doctor. In an emergency call 1122. | جب تک ایپ کھلی ہے آپ کے الفاظ اس فون پر رہیں گے۔ کچھ نہیں بھیجا گیا، اور کوئی ڈاکٹر انہیں نہیں دیکھ سکتا۔ اگر آپ فکرمند ہیں تو ڈاکٹر کو دکھائیں۔ ہنگامی صورت میں 1122 پر کال کریں۔ | Jab tak app khuli hai aap ke alfaz is phone par rahein ge. Kuch nahi bheja gaya, aur koi doctor unhein nahi dekh sakta. Agar aap fikarmand hain to doctor ko dikhayein. Hangami soorat mein 1122 par call karein. | `describe.noted` |
| 17 | Change it | تبدیل کریں | Tabdeel karein | `describe.change` |
| 18 | Typing is not available for this area yet, because warning signs cannot be checked in typed words here. If you are worried, see a doctor. If it feels urgent, call 1122. | اس حصے کے لیے لکھنا ابھی دستیاب نہیں، کیونکہ یہاں لکھے ہوئے الفاظ میں خطرے کی علامات نہیں دیکھی جا سکتیں۔ اگر آپ فکرمند ہیں تو ڈاکٹر کو دکھائیں۔ اگر معاملہ فوری لگے تو 1122 پر کال کریں۔ | Is hissay ke liye likhna abhi dastiyab nahi, kyun ke yahan likhe hue alfaz mein khatre ki alamaat nahi dekhi ja saktin. Agar aap fikarmand hain to doctor ko dikhayein. Agar mamla fori lage to 1122 par call karein. | `describe.offArea` |
| 19 | Typing is not available because this assessment could not be found on this phone. If you are worried, see a doctor. If it feels urgent, call 1122. | لکھنا دستیاب نہیں کیونکہ یہ جائزہ اس فون پر نہیں ملا۔ اگر آپ فکرمند ہیں تو ڈاکٹر کو دکھائیں۔ اگر معاملہ فوری لگے تو 1122 پر کال کریں۔ | Likhna dastiyab nahi kyun ke yeh jaiza is phone par nahi mila. Agar aap fikarmand hain to doctor ko dikhayein. Agar mamla fori lage to 1122 par call karein. | `describe.offNoRecord` |
| 20 | Choose a doctor | ڈاکٹر چنیں | Doctor chunein | `doctorList.title` |
| 21 | Everyone is shown the same list. It is not matched to your symptoms. | سب کو یہی فہرست دکھائی جاتی ہے۔ یہ آپ کی علامات کے مطابق نہیں بنائی گئی۔ | Sab ko yehi fehrist dikhai jati hai. Ye aap ki alamaat ke mutabiq nahin banai gayi. | `doctorList.same` |
| 22 | Choosing a doctor does not limit who can see your answers. Every doctor account on this demo server can open answers that have reached the server. | ڈاکٹر چننے سے یہ حد نہیں لگتی کہ آپ کے جواب کون دیکھ سکتا ہے۔ جو جواب سرور تک پہنچ چکے ہیں، انہیں اس ڈیمو سرور کا ہر ڈاکٹر اکاؤنٹ کھول سکتا ہے۔ | Doctor chunne se ye hadd nahin lagti ke aap ke jawab kaun dekh sakta hai. Jo jawab server tak pohanch chuke hain, unhein is demo server ka har doctor account khol sakta hai. | `doctorList.access` |
| 23 | Any available doctor | کوئی بھی دستیاب ڈاکٹر | Koi bhi dastiyab doctor | `doctorList.any` |
| 24 | Selected unless you pick someone | کسی کو نہ چنیں تو یہی منتخب ہے | Kisi ko na chunein to yehi muntakhib hai | `doctorList.anySub` |
| 25 | Demo Doctor {{letter}} | ڈیمو ڈاکٹر {{letter}} | Demo doctor {{letter}} | `doctorList.name` |
| 26 | Demo, not a real doctor | ڈیمو، اصلی ڈاکٹر نہیں | Demo, asli doctor nahin | `doctorList.demo` |
| 27 | Confirm my choice | میرا انتخاب پکا کریں | Mera intikhab pakka karein | `doctorList.confirm` |
| 28 | Do not wait to choose a doctor. If you need help now, call 1122 or see a doctor. | ڈاکٹر چننے کا انتظار نہ کریں۔ ابھی مدد چاہیے تو 1122 پر کال کریں یا ڈاکٹر سے ملیں۔ | Doctor chunne ka intezar na karein. Abhi madad chahiye to 1122 par call karein ya doctor se milein. | `doctorList.urgentNote` |
| 29 | Your choice was sent: {{name}}. A reply may be late or may not come. Do not wait if you need help now. In an emergency call Rescue 1122. | آپ کا انتخاب بھیج دیا گیا: {{name}}۔ جواب دیر سے آ سکتا ہے یا شاید نہ آئے۔ ابھی مدد چاہیے تو انتظار نہ کریں۔ ایمرجنسی میں ریسکیو 1122 پر کال کریں۔ | Aap ka intikhab bhej diya gaya: {{name}}. Jawab der se aa sakta hai ya shayad na aaye. Abhi madad chahiye to intezar na karein. Emergency mein Rescue 1122 par call karein. | `doctorList.sent` |
| 30 | Not sent. Choosing a doctor is not connected yet, so no doctor has been asked to reply because of your choice. If you are worried, see a doctor. In an emergency call 1122. | نہیں بھیجا گیا۔ ڈاکٹر چننے کا رابطہ ابھی موجود نہیں، اس لیے آپ کے انتخاب کی وجہ سے کسی ڈاکٹر سے جواب دینے کو نہیں کہا گیا۔ فکر ہو تو ڈاکٹر سے ملیں۔ ایمرجنسی میں 1122 پر کال کریں۔ | Nahin bheja gaya. Doctor chunne ka rabta abhi mojood nahin, is liye aap ke intikhab ki wajah se kisi doctor se jawab dene ko nahin kaha gaya. Fikar ho to doctor se milein. Emergency mein 1122 par call karein. | `doctorList.notSent` |
| 31 | The list of doctors could not be loaded. If you are worried, see a doctor. In an emergency call Rescue 1122. | ڈاکٹروں کی فہرست لوڈ نہیں ہو سکی۔ فکر ہو تو ڈاکٹر سے ملیں۔ ایمرجنسی میں ریسکیو 1122 پر کال کریں۔ | Doctors ki fehrist load nahin ho saki. Fikar ho to doctor se milein. Emergency mein Rescue 1122 par call karein. | `doctorList.failed` |
| 32 | Would you like to talk to the AI assistant or to a doctor? | کیا آپ اے آئی اسسٹنٹ سے بات کرنا چاہیں گے یا ڈاکٹر سے؟ | Kya aap AI assistant se baat karna chahein ge ya doctor se? | `handoff.question` |
| 33 | AI assistant | اے آئی اسسٹنٹ | AI Assistant | `handoff.ai` |
| 34 | Is the pain in one point, or in more than one muscle? | کیا درد ایک جگہ پر ہے، یا ایک سے زیادہ پٹھوں میں؟ | Kya dard ek jagah par hai, ya ek se zyada pathon mein? | `trace.howMany` |
| 35 | One point | ایک جگہ | Ek jagah | `trace.onePoint` |
| 36 | It stays in one spot | درد ایک ہی جگہ رہتا ہے | Dard ek hi jagah rehta hai | `trace.onePointSub` |
| 37 | Multiple muscles | ایک سے زیادہ پٹھے | Ek se zyada pathay | `trace.several` |
| 38 | It spreads or travels; you can trace it after the safety questions | درد پھیلتا یا آگے جاتا ہے؛ حفاظتی سوالات کے بعد آپ اس کا راستہ بنا سکتے ہیں | Dard phailta ya aage jata hai; hifazati sawalon ke baad aap is ka rasta bana sakte hain | `trace.severalSub` |
| 39 | Part of your pain path may be outside the area you chose. The safety questions were chosen for that area only, so they may miss warning signs for other places. Please see a doctor about those places too. If it feels urgent, see a doctor now or call Rescue 1122. | آپ کے درد کے راستے کا کچھ حصہ آپ کی چنی ہوئی جگہ سے باہر ہو سکتا ہے۔ حفاظتی سوالات صرف اسی جگہ کے لیے تھے، اس لیے دوسری جگہوں کی خطرے کی علامات کا پتا نہیں چل سکتا۔ ان جگہوں کے بارے میں بھی ڈاکٹر کو دکھائیں۔ اگر معاملہ فوری لگے تو ابھی ڈاکٹر کو دکھائیں یا ریسکیو 1122 پر کال کریں۔ | Aap ke dard ke raste ka kuch hissa aap ki chuni hui jagah se bahar ho sakta hai. Hifazati sawal sirf usi jagah ke liye thay, is liye doosri jagahon ki khatre ki alamat ka pata nahi chal sakta. Un jagahon ke bare mein bhi doctor ko dikhayein. Agar mamla fori lage to abhi doctor ko dikhayein ya Rescue 1122 par call karein. | `trace.guidanceOther` |
| 40 | Your pain path covers many muscles, so these questions may not narrow them down. Please see a doctor so they can check. | آپ کے درد کے راستے میں بہت سے پٹھے آتے ہیں، اس لیے یہ سوالات شاید ان میں فرق نہ کر سکیں۔ ڈاکٹر کو دکھائیں تاکہ وہ معائنہ کر سکیں۔ | Aap ke dard ke raste mein bohat se pathay aate hain, is liye ye sawal shayad in mein farq na kar sakein. Doctor ko dikhayein taake woh muaina kar sakein. | `trace.guidanceMany` |

- [x] Batch 1 checked by Zaid, native Urdu speaker, in Urdu and Roman Urdu (2026-12-02; Zaid states they read every row). Applied: #25 Roman, #32 Urdu and Roman, #39 Urdu and Roman, plus the matching button label and the left-side label. #12 kept as is.

### Batch 2

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 41 | These questions cannot tell these muscles apart: {{names}} | یہ سوالات ان پٹھوں میں فرق نہیں کر سکتے: {{names}} | Ye sawal in pathon mein farq nahin kar sakte: {{names}} | `trace.cannotTellApart` |
| 42 | Typing is not available for this area yet, because warning signs cannot be checked in typed words here. Nothing you might type would be sent. Use the answer buttons or choose a doctor. If it feels urgent, call 1122. | اس حصے کے لیے ابھی لکھنے کی سہولت نہیں، کیونکہ یہاں لکھے ہوئے الفاظ میں خطرے کی علامات نہیں جانچی جا سکتیں۔ جواب کے بٹن استعمال کریں یا ڈاکٹر چنیں۔ فوری لگے تو 1122 پر کال کریں۔ | Is hisse ke liye abhi likhne ki sahulat nahin, kyun ke yahan likhe hue alfaz mein khatre ki alamaat nahin jaanchi ja saktin. Jawab ke button istemal karein ya doctor chunein. Fori lage to 1122 par call karein. | `care.typedOffArea` |
| 43 | Send my answers to the doctor | میرے جوابات ڈاکٹر کو بھیجیں | Mere jawabat doctor ko bhejein | `connectDoctor.send` |
| 44 | Sent. A doctor can now see your answers. Do not wait for a reply if you need help now. | بھیج دیا گیا۔ اب ڈاکٹر آپ کے جوابات دیکھ سکتا ہے۔ اگر آپ کو ابھی مدد چاہیے تو جواب کا انتظار نہ کریں۔ | Bhej diya gaya. Ab doctor aap ke jawabat dekh sakta hai. Agar aap ko abhi madad chahiye to jawab ka intezar na karein. | `connectDoctor.sent` |
| 45 | Your message was saved, but it was not added to the doctor's urgent list. Please see a doctor. | آپ کا پیغام محفوظ ہو گیا، لیکن ڈاکٹر کی فوری فہرست میں شامل نہیں ہوا۔ براہ کرم ڈاکٹر سے ملیں۔ | Aap ka paighaam mehfooz ho gaya, lekin doctor ki fori fehrist mein shamil nahi hua. Baraye meherbani doctor se milein. | `connectDoctor.notListed` |
| 46 | Sending to the doctor's list is not available for this body area yet. Please see a doctor. | جسم کے اس حصے کے لیے ڈاکٹر کی فہرست میں بھیجنا ابھی دستیاب نہیں۔ براہ کرم ڈاکٹر سے ملیں۔ | Jism ke is hisse ke liye doctor ki fehrist mein bhejna abhi dastiyab nahi. Baraye meherbani doctor se milein. | `connectDoctor.areaNotAvailable` |
| 47 | These answers have not reached the server yet, so a doctor cannot see them. Please see a doctor now. In an emergency call 1122. | یہ جوابات ابھی سرور تک نہیں پہنچے، اس لیے ڈاکٹر انہیں نہیں دیکھ سکتا۔ براہ کرم ابھی ڈاکٹر سے ملیں۔ ایمرجنسی میں 1122 پر کال کریں۔ | Ye jawabat abhi server tak nahi pohanche, is liye doctor inhein nahi dekh sakta. Baraye meherbani abhi doctor se milein. Emergency mein 1122 par call karein. | `connectDoctor.notUploaded` |
| 48 | Your check-in has not reached the server, so a doctor cannot see it. Go back and send it again. If it feels urgent, call 1122. | آپ کا بتایا ہوا حال سرور تک نہیں پہنچا، اس لیے ڈاکٹر اسے نہیں دیکھ سکتا۔ واپس جا کر دوبارہ بھیجیں۔ فوری لگے تو 1122 پر کال کریں۔ | Aap ka bataya hua haal server tak nahin pohancha, is liye doctor isay nahin dekh sakta. Wapas ja kar dobara bhejein. Fori lage to 1122 par call karein. | `connectDoctor.checkInNotSent` |
| 49 | This check-in result could not be saved on this phone. Do not rely on an older result. See a doctor. In an emergency call 1122. | حال کا یہ نتیجہ اس فون پر محفوظ نہیں ہو سکا۔ پرانے نتیجے پر بھروسا نہ کریں۔ ڈاکٹر سے ملیں۔ ایمرجنسی میں 1122 پر کال کریں۔ | Haal ka ye nateeja is phone par mehfooz nahin ho saka. Purane nateeje par bharosa na karein. Doctor se milein. Emergency mein 1122 par call karein. | `checkIn.notSaved` |
| 50 | Where does the pain travel? | درد کہاں تک جاتا ہے؟ | Dard kahan tak jata hai? | `trace.title` |
| 51 | Draft, awaiting clinician review. Kept on this phone only. | مسودہ، معالج کے جائزے کا منتظر۔ صرف اسی فون پر رکھا جاتا ہے۔ | Musawwada, doctor ke jaaize ka muntazir. Sirf isi phone par rakha jata hai. | `trace.draft` |
| 52 | With one finger, draw from where the pain starts to where it goes. Use two fingers to zoom. If it does not travel, skip this step. | ایک انگلی سے وہاں سے لکیر کھینچیں جہاں درد شروع ہوتا ہے، وہاں تک جہاں وہ جاتا ہے۔ زوم کے لیے دو انگلیاں استعمال کریں۔ اگر درد کہیں نہیں جاتا تو یہ مرحلہ چھوڑ دیں۔ | Ek ungli se wahan se lakeer khainchein jahan dard shuru hota hai, wahan tak jahan wo jata hai. Zoom karne ke liye do ungliyan istemal karein. Agar dard kahin nahin jata to ye marhala chhor dein. | `trace.drawHelp` |
| 53 | Add the areas in order, from where the pain starts to where it goes. | حصے ترتیب سے شامل کریں، جہاں درد شروع ہوتا ہے وہاں سے جہاں تک جاتا ہے۔ | Hisse tarteeb se shamil karein, jahan dard shuru hota hai wahan se jahan tak jata hai. | `trace.listHelp` |
| 54 | Draw | لکیر کھینچیں | Lakeer khainchein | `trace.draw` |
| 55 | Turn the body | جسم گھمائیں | Jism ghumayein | `trace.turn` |
| 56 | Front view | سامنے کا منظر | Saamne ka manzar | `trace.front` |
| 57 | Back view | پیچھے کا منظر | Peeche ka manzar | `trace.back` |
| 58 | My right side | میری دائیں جانب | Meri dayin taraf | `trace.rightSide` |
| 59 | My left side | میری بائیں جانب | Meri bayin taraf | `trace.leftSide` |
| 60 | Choose an area | حصہ منتخب کریں | Hissa chunein | `trace.pickArea` |
| 61 | Added: | شامل کیا: | Shamil kiya: | `trace.added` |
| 62 | start | آغاز | aaghaz | `trace.start` |
| 63 | end | اختتام | ikhtitam | `trace.end` |
| 64 | An area we could not name | ایسا حصہ جس کا نام ہم نہیں بتا سکے | Aisa hissa jis ka naam hum nahin bata sake | `trace.unresolved` |
| 65 | We could not name that part. Draw a little further, or use the list. | ہم اس حصے کا نام نہیں بتا سکے۔ تھوڑا آگے تک کھینچیں، یا فہرست استعمال کریں۔ | Hum is hisse ka naam nahin bata sake. Thora aage tak khainchein, ya fehrist istemal karein. | `trace.noArea` |
| 66 | That is as much as we can record. Undo a part to change it. | ہم اس سے زیادہ درج نہیں کر سکتے۔ تبدیلی کے لیے ایک حصہ واپس لیں۔ | Hum is se zyada darj nahin kar sakte. Tabdeeli ke liye ek hissa wapas lein. | `trace.full` |
| 67 | Undo | واپس لیں | Wapas lein | `trace.undo` |
| 68 | Clear | صاف کریں | Saaf karein | `trace.clear` |
| 69 | Check my path | میرے راستے کا جائزہ لیں | Mere raste ka jaiza lein | `trace.review` |
| 70 | Use a list instead | اس کے بجائے فہرست استعمال کریں | Is ke bajaye fehrist istemal karein | `trace.listInstead` |
| 71 | Draw on the body instead | اس کے بجائے جسم پر کھینچیں | Is ke bajaye jism par khainchein | `trace.drawInstead` |
| 72 | I cannot trace it | میں درد کا راستہ نہیں بنا سکتا/سکتی | Main dard ka rasta nahin bana sakta/sakti | `trace.cannot` |
| 73 | Skip this step | یہ مرحلہ چھوڑیں | Ye marhala chhorein | `trace.skip` |
| 74 | Is this your path? | کیا یہی آپ کا راستہ ہے؟ | Kya yehi aap ka rasta hai? | `trace.reviewTitle` |
| 75 | Place {{n}}: which area is it? | جگہ {{n}}: یہ کون سا حصہ ہے؟ | Jagah {{n}}: ye kaun sa hissa hai? | `trace.which` |
| 76 | Yes, that is it | ہاں، یہی ہے | Haan, yehi hai | `trace.confirm` |
| 77 | Change it | تبدیل کریں | Tabdeel karein | `trace.adjust` |
| 78 | Noted on this phone. It does not change the safety check. | اس فون پر درج کر لیا گیا۔ اس سے حفاظتی جانچ نہیں بدلتی۔ | Is phone par darj kar liya gaya. Is se hifazati jaanch nahin badalti. | `trace.saved` |
| 79 | Noted that you could not trace it. | درج کر لیا کہ آپ اسے نہیں کھینچ سکے۔ | Darj kar liya ke aap isay nahin khainch sake. | `trace.savedUnknown` |
| 80 | Change it | تبدیل کریں | Tabdeel karein | `trace.startAgain` |

- [x] Batch 2 checked by Zaid, native Urdu speaker, in Urdu and Roman Urdu (2026-12-02; Zaid states they read every row). Applied: #52 Roman, #58 Urdu (and the matching left-side label), #69 Urdu and Roman, #72 Urdu and Roman.

### Batch 3

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 81 | Check in | حال بتائیں | Haal batayein | `checkIn.title` |
| 82 | How are you now? Check in | اب آپ کیسے ہیں؟ حال بتائیں | Ab aap kaise hain? Haal batayein | `checkIn.open` |
| 83 | Draft, awaiting clinician review | مسودہ، معالج کے جائزے کا منتظر | Musawwada, doctor ke jaaize ka muntazir | `checkIn.draft` |
| 84 | Compared with before, how are you now? | پہلے کے مقابلے میں اب آپ کیسے ہیں؟ | Pehle ke muqable mein ab aap kaise hain? | `checkIn.how` |
| 85 | Better | بہتر | Behtar | `checkIn.better` |
| 86 | About the same | تقریباً ویسا ہی | Taqreeban waisa hi | `checkIn.same` |
| 87 | Worse | زیادہ خراب | Zyada kharab | `checkIn.worse` |
| 88 | Safety question {{n}} of {{total}} | حفاظتی سوال {{n}} از {{total}} | Hifazati sawal {{n}} / {{total}} | `checkIn.step` |
| 89 | No warning sign was reported to these questions. This is not a diagnosis. See a doctor if it gets worse. | ان سوالات میں کوئی خطرے کی علامت نہیں بتائی گئی۔ یہ تشخیص نہیں ہے۔ حالت خراب ہو تو ڈاکٹر سے ملیں۔ | In sawalat mein koi khatre ki alamat nahin batayi gayi. Ye tashkhees nahin hai. Halat kharab ho to doctor se milein. | `checkIn.noWarning` |
| 90 | Please see a doctor about this area. | براہ کرم اس حصے کے لیے ڈاکٹر سے ملیں۔ | Baraye meherbani is hisse ke liye doctor se milein. | `checkIn.worseResult` |
| 91 | We could not rule out a warning sign. Please have a doctor check this soon. If it feels urgent, call 1122. | ہم یہ یقین سے نہیں کہہ سکتے کہ خطرے کی کوئی علامت موجود نہیں ہے۔ براہ کرم جلد ڈاکٹر سے معائنہ کروائیں۔ فوری لگے تو 1122 پر کال کریں۔ | Hum yaqeen se nahi keh sakte ke khatre ki koi alamat mojood nahi hai. Baraye meherbani jald doctor se muaina karwayein. Fori lage to 1122 par call karein. | `checkIn.unclear` |
| 92 | This check-in has not reached the server, so a doctor cannot see it. If you feel worse or are worried, see a doctor. In an emergency call 1122. | یہ حال سرور تک نہیں پہنچا، اس لیے ڈاکٹر اسے نہیں دیکھ سکتا۔ حالت خراب ہو یا فکر ہو تو ڈاکٹر سے ملیں۔ ایمرجنسی میں 1122 پر کال کریں۔ | Ye haal server tak nahin pohancha, is liye doctor isay nahin dekh sakta. Halat kharab ho ya fikar ho to doctor se milein. Emergency mein 1122 par call karein. | `checkIn.notSent` |
| 93 | Check-in cannot be sent for this body area yet. | جسم کے اس حصے کے لیے ابھی حال نہیں بھیجا جا سکتا۔ | Jism ke is hisse ke liye abhi haal nahin bheja ja sakta. | `checkIn.areaNotAvailable` |
| 94 | Send again | دوبارہ بھیجیں | Dobara bhejein | `checkIn.retry` |
| 95 | This phone cannot tell which body area this assessment is about, so it cannot check in here. If you are worried, see a doctor or call 1122. | یہ فون نہیں بتا سکتا کہ یہ معائنہ جسم کے کس حصے کا ہے، اس لیے یہاں حال نہیں لیا جا سکتا۔ فکر ہو تو ڈاکٹر سے ملیں یا 1122 پر کال کریں۔ | Ye phone nahin bata sakta ke ye jaaiza jism ke kis hisse ka hai, is liye yahan haal nahin liya ja sakta. Fikar ho to doctor se milein ya 1122 par call karein. | `checkIn.unknownArea` |
| 96 | Nothing needs emergency care, but a doctor should check this area soon. If it gets worse or you feel very unwell, get urgent help. | ایمرجنسی کی ضرورت نہیں، لیکن ڈاکٹر کو جلد یہ حصہ دیکھنا چاہیے۔ اگر تکلیف بڑھ جائے یا طبیعت بہت خراب ہو تو فوری مدد لیں۔ | Emergency ki zaroorat nahi, lekin doctor ko jald yeh hissa dekhna chahiye. Agar takleef barh jaye ya tabiyat bohat kharab ho to foran madad lein. | `triage.soonBody` |
| 97 | Your server session has expired. Sign in again. | آپ کا سرور سیشن ختم ہو گیا ہے۔ دوبارہ سائن اِن کریں۔ | Aap ka server session khatam ho gaya hai. Dobara sign in karein. | `care.errSession` |
| 98 | This account is not allowed to open this conversation. | اس اکاؤنٹ کو یہ گفتگو کھولنے کی اجازت نہیں ہے۔ | Is account ko yeh guftagu kholne ki ijazat nahin hai. | `care.errForbidden` |
| 99 | The server could not accept this right now. Please try again. | سرور ابھی اسے قبول نہیں کر سکا۔ براہ کرم دوبارہ کوشش کریں۔ | Server abhi isay qabool nahin kar saka. Baraye meherbani dobara koshish karein. | `care.errConflict` |
| 100 | That message could not be sent. Check it is not empty or too long. | یہ پیغام بھیجا نہیں جا سکا۔ دیکھیں کہ وہ خالی یا بہت لمبا نہ ہو۔ | Yeh paigham bheja nahin ja saka. Dekhein ke woh khali ya bohat lamba na ho. | `care.errInvalid` |
| 101 | Too many messages in a short time. Please wait a little. | تھوڑی دیر میں بہت زیادہ پیغامات۔ براہ کرم کچھ انتظار کریں۔ | Thori der mein bohat ziyada paighamat. Baraye meherbani thora intezar karein. | `care.errRate` |
| 102 | The server could not be reached. Please try again. | سرور تک رسائی نہیں ہو سکی۔ براہ کرم دوبارہ کوشش کریں۔ | Server tak rasai nahin ho saki. Baraye meherbani dobara koshish karein. | `care.errNetwork` |
| 103 | The server answer was not in the expected form, so it is not shown. | سرور کا جواب متوقع شکل میں نہیں تھا، اس لیے نہیں دکھایا گیا۔ | Server ka jawab mutawaqqa shakal mein nahin tha, is liye nahin dikhaya gaya. | `care.errShape` |
| 104 | My Care | میری نگہداشت | Meri Nigehdasht | `care.threadTitle` |
| 105 | Replies from your doctor appear here once the doctor has approved them. | ڈاکٹر کے منظور شدہ جوابات ڈاکٹر کی منظوری کے بعد یہاں نظر آئیں گے۔ | Doctor ke manzoor shuda jawabat doctor ki manzoori ke baad yahan nazar aayenge. | `care.threadIntro` |
| 106 | No reply from a doctor yet. | ڈاکٹر کی طرف سے ابھی کوئی جواب نہیں آیا۔ | Doctor ki taraf se abhi koi jawab nahin aaya. | `care.threadEmpty` |
| 107 | There is no saved assessment sent to the server yet. | سرور کو ابھی کوئی محفوظ جائزہ نہیں بھیجا گیا۔ | Server ko abhi koi mehfooz jaiza nahin bheja gaya. | `care.threadNoIntake` |
| 108 | Not connected to the server. Sign in to see replies from your doctor. | سرور سے رابطہ نہیں ہے۔ ڈاکٹر کے جوابات دیکھنے کے لیے سائن اِن کریں۔ | Server se rabta nahin hai. Doctor ke jawabat dekhne ke liye sign in karein. | `care.threadNotConnected` |
| 109 | Your doctor has replied. | آپ کے ڈاکٹر نے جواب دیا ہے۔ | Aap ke doctor ne jawab diya hai. | `care.threadDoctorReplied` |
| 110 | A new warning sign was recorded. The doctor replies below were written before it and do not answer it. See a doctor now or call Rescue 1122. Do not wait for a reply here. | خطرے کی ایک نئی علامت درج ہوئی ہے۔ نیچے ڈاکٹر کے جواب اس سے پہلے لکھے گئے تھے اور اس کا جواب نہیں ہیں۔ ابھی ڈاکٹر کو دکھائیں یا ریسکیو 1122 پر کال کریں۔ یہاں جواب کا انتظار نہ کریں۔ | Khatre ki aik nayi alamat darj hui hai. Neeche doctor ke jawab is se pehle likhe gaye thay aur is ka jawab nahin hain. Abhi doctor ko dikhayein ya Rescue 1122 par call karein. Yahan jawab ka intezar na karein. | `care.threadEarlierReply` |
| 111 | We could not match your words to an answer. Please choose an answer. | ہم آپ کے الفاظ کو کسی جواب سے نہیں ملا سکے۔ براہ کرم ایک جواب منتخب کریں۔ | Hum aap ke alfaaz ko kisi jawab se nahin mila sake. Baraye meherbani ek jawab chunein. | `care.matchNone` |
| 112 | The app is not signed in to the demo server as a patient, so your words were not checked for warning signs. | ایپ مریض کے طور پر ڈیمو سرور میں سائن اِن نہیں ہے، اس لیے آپ کے الفاظ میں خطرے کی علامات کی جانچ نہیں ہوئی۔ | App mareez ke taur par demo server mein sign in nahin hai, is liye aap ke alfaaz mein khatre ki alamaat ki jaanch nahin hui. | `care.matchOffline` |
| 113 | Something went wrong while checking your words. Treat them as not checked for warning signs. | آپ کے الفاظ کی جانچ کے دوران کوئی خرابی ہوئی۔ سمجھیں کہ ان میں خطرے کی علامات کی جانچ نہیں ہوئی۔ | Aap ke alfaaz ki jaanch ke dauran koi kharabi hui. Samjhein ke un mein khatre ki alamaat ki jaanch nahin hui. | `care.matchFailed` |
| 114 | Okay. Your words were not used as an answer. Please choose an answer with the buttons. | ٹھیک ہے۔ آپ کے الفاظ کو جواب کے طور پر استعمال نہیں کیا گیا۔ براہ کرم بٹنوں سے جواب منتخب کریں۔ | Theek hai. Aap ke alfaaz ko jawab ke taur par istemal nahin kiya gaya. Baraye meherbani buttons se jawab chunein. | `care.matchDeclined` |
| 115 | Okay. Please choose your answer with the buttons. | ٹھیک ہے۔ براہ کرم بٹنوں سے اپنا جواب منتخب کریں۔ | Theek hai. Baraye meherbani buttons se apna jawab chunein. | `care.matchChanged` |
| 116 | This question cannot take typed words, so they were not checked for warning signs. | اس سوال کے لیے لکھے ہوئے الفاظ استعمال نہیں ہو سکتے، اس لیے ان میں خطرے کی علامات کی جانچ نہیں ہوئی۔ | Is sawal ke liye likhe hue alfaaz istemal nahin ho sakte, is liye un mein khatre ki alamaat ki jaanch nahin hui. | `care.matchNotForThis` |
| 117 | Checking your words... | آپ کے الفاظ کی جانچ ہو رہی ہے... | Aap ke alfaaz ki jaanch ho rahi hai... | `care.matchWorking` |
| 118 | The server does not have this assessment yet, so your words were not checked for warning signs. | سرور کے پاس ابھی یہ جائزہ موجود نہیں، اس لیے آپ کے الفاظ میں خطرے کی علامات کی جانچ نہیں ہوئی۔ | Server ke paas abhi yeh jaiza mojood nahin, is liye aap ke alfaaz mein khatre ki alamaat ki jaanch nahin hui. | `care.matchNoRecord` |
| 119 | The app could not reach the server, so your words were not checked for warning signs. | ایپ سرور تک نہیں پہنچ سکی، اس لیے آپ کے الفاظ میں خطرے کی علامات کی جانچ نہیں ہوئی۔ | App server tak nahin pohanch saki, is liye aap ke alfaaz mein khatre ki alamaat ki jaanch nahin hui. | `care.matchUnreachable` |
| 120 | The server could not confirm your choice, so it was not used. | سرور آپ کے انتخاب کی تصدیق نہیں کر سکا، اس لیے اسے استعمال نہیں کیا گیا۔ | Server aap ke intikhab ki tasdeeq nahin kar saka, is liye usay istemal nahin kiya gaya. | `care.matchNotConfirmed` |

- [x] Batch 3 checked by Zaid, native Urdu speaker, in Urdu and Roman Urdu (2026-12-02; Zaid states they read every row). Applied: #91 Urdu and Roman. #96 kept unchanged: the suggested wording changes how the advice is expressed and needs a separate decision. The note on #107 did not match the row and was not applied.

### Batch 4

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 121 | Nothing was saved. Please tap an answer. If it feels urgent, see a doctor now or call Rescue 1122. | کچھ محفوظ نہیں ہوا۔ براہ کرم کسی جواب کو دبائیں۔ اگر معاملہ فوری لگے تو ابھی ڈاکٹر سے ملیں یا ریسکیو 1122 کو کال کریں۔ | Kuch save nahin hua. Baraye meherbani kisi jawab ko dabayein. Agar muamla fori lage to abhi doctor se milein ya Rescue 1122 ko call karein. | `care.matchNext` |
| 122 | Typing is off: this question cannot take typed words, so they cannot be checked for warning signs. Please tap an answer. If it feels urgent, see a doctor now or call Rescue 1122. | لکھنا بند ہے: اس سوال میں لکھے ہوئے الفاظ استعمال نہیں ہو سکتے، اس لیے ان میں خطرے کی علامات کی جانچ نہیں ہو سکتی۔ براہ کرم کسی جواب کو دبائیں۔ اگر معاملہ فوری لگے تو ابھی ڈاکٹر سے ملیں یا ریسکیو 1122 کو کال کریں۔ | Likhna band hai: is sawal mein likhe hue alfaaz istemal nahin ho sakte, is liye un mein khatre ki alamaat ki jaanch nahin ho sakti. Baraye meherbani kisi jawab ko dabayein. Agar muamla fori lage to abhi doctor se milein ya Rescue 1122 ko call karein. | `care.typedOffNotForThis` |
| 123 | Typing is off: the app is not signed in to the demo server as a patient, so typed words cannot be checked for warning signs. Answer with the buttons. If it feels urgent, see a doctor now or call Rescue 1122. | لکھنا بند ہے: ایپ مریض کے طور پر ڈیمو سرور میں سائن اِن نہیں ہے، اس لیے لکھے ہوئے الفاظ میں خطرے کی علامات کی جانچ نہیں ہو سکتی۔ بٹنوں سے جواب دیں۔ اگر معاملہ فوری لگے تو ابھی ڈاکٹر سے ملیں یا ریسکیو 1122 کو کال کریں۔ | Likhna band hai: app mareez ke taur par demo server mein sign in nahin hai, is liye likhe hue alfaaz mein khatre ki alamaat ki jaanch nahin ho sakti. Buttons se jawab dein. Agar muamla fori lage to abhi doctor se milein ya Rescue 1122 ko call karein. | `care.typedOffNotConnected` |
| 124 | Typing is off: the server does not have this assessment yet, so typed words cannot be checked for warning signs. Answer with the buttons. If it feels urgent, see a doctor now or call Rescue 1122. | لکھنا بند ہے: سرور کے پاس ابھی یہ جائزہ موجود نہیں، اس لیے لکھے ہوئے الفاظ میں خطرے کی علامات کی جانچ نہیں ہو سکتی۔ بٹنوں سے جواب دیں۔ اگر معاملہ فوری لگے تو ابھی ڈاکٹر سے ملیں یا ریسکیو 1122 کو کال کریں۔ | Likhna band hai: server ke paas abhi yeh jaiza mojood nahin, is liye likhe hue alfaaz mein khatre ki alamaat ki jaanch nahin ho sakti. Buttons se jawab dein. Agar muamla fori lage to abhi doctor se milein ya Rescue 1122 ko call karein. | `care.typedOffNoRecord` |
| 125 | Typing is off: the app cannot reach the server, so typed words cannot be checked for warning signs. Answer with the buttons. If it feels urgent, see a doctor now or call Rescue 1122. | لکھنا بند ہے: ایپ سرور تک نہیں پہنچ پا رہی، اس لیے لکھے ہوئے الفاظ میں خطرے کی علامات کی جانچ نہیں ہو سکتی۔ بٹنوں سے جواب دیں۔ اگر معاملہ فوری لگے تو ابھی ڈاکٹر سے ملیں یا ریسکیو 1122 کو کال کریں۔ | Likhna band hai: app server tak nahin pohanch pa rahi, is liye likhe hue alfaaz mein khatre ki alamaat ki jaanch nahin ho sakti. Buttons se jawab dein. Agar muamla fori lage to abhi doctor se milein ya Rescue 1122 ko call karein. | `care.typedOffUnreachable` |
| 126 | If it feels urgent, see a doctor now or call Rescue 1122. Do not type first. | اگر معاملہ فوری لگے تو ابھی ڈاکٹر کو دکھائیں یا ریسکیو 1122 پر کال کریں۔ پہلے لکھنے نہ بیٹھیں۔ | Agar mamla fori lage to abhi doctor ko dikhayein ya Rescue 1122 par call karein. Pehle likhne na baithein. | `describe.consentUrgent` |
| 127 | Your words are checked even if you skip this step or go back. | اگر آپ یہ مرحلہ چھوڑ دیں یا واپس جائیں تو بھی آپ کے الفاظ کی جانچ ہوتی ہے۔ | Agar aap yeh qadam chhor dein ya wapas jayein to bhi aap ke alfaz check hote hain. | `describe.consentSkip` |

- [x] Batch 4 checked by Zaid, native Urdu speaker, in Urdu and Roman Urdu (2026-12-02; Zaid states they read every row). No changes.

## B. Warning phrases in the live list (shoulder, chest, breathing): 16 rows

### Batch 5

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 128 | warning phrases for: chest |  | seene mein dard; seene me dard; seenay mein dard; seene mein jakran; seene par bojh; chhati mein dard; chaati mein dard; dil mein dard; dil me dard; seene mein bhaari pan; seene mein dabao; seene par dabao; seene mein takleef; seena dard kar raha; chhati par bojh; seene me jakran | `chest_roman` |
| 129 | warning phrases for: chest | سینے میں درد؛ سینے میں جکڑن؛ سینے پر بوجھ؛ دل میں درد؛ سینے میں دباؤ؛ سینے پر دباؤ؛ سینے میں بھاری پن؛ سینے میں تکلیف؛ چھاتی میں درد؛ سینے پر وزن |  | `chest_ur` |
| 130 | warning phrases for: breathing |  | saans nahi aa rahi; saans nahi aati; saans lene mein takleef; saans phoolna; saans phool rahi; saans ruk; saans lene mein dikkat; saans lena mushkil; saans phool gayi; dam ghut raha; saans nahi le pa raha; saans nahin aa rahi | `breathing_roman` |
| 131 | warning phrases for: breathing | سانس نہیں آ رہی؛ سانس لینے میں تکلیف؛ سانس پھول؛ سانس لینا مشکل؛ سانس نہیں لے سکتا؛ دم گھٹ رہا؛ سانس پھولنا؛ سانس لینے میں دشواری |  | `breathing_ur` |
| 132 | warning phrases for: unable |  | bazu nahi hil raha; bazu hil nahi sakta; bazu nahi utha sakta; haath nahi hil raha; bazu nahi hilta; bazu utha nahi sakta; bazu hila nahi sakta; haath utha nahi sakta; bazu nahi uth raha; kandha nahi hil raha; bazu nahi hil sakta; bazu uthta nahi; bazu nahi uthta; bazu nahi chal raha; haath nahi hilta; haath nahi uth raha; kandha nahi uthta; kandha nahi hilta; bazu hilta nahi | `unable_roman` |
| 133 | warning phrases for: unable | بازو نہیں ہل رہا؛ بازو نہیں اٹھا سکتا؛ بازو ہلا نہیں سکتا؛ بازو نہیں اٹھتا؛ ہاتھ نہیں اٹھا سکتا؛ کندھا نہیں ہل رہا؛ بازو اٹھا نہیں سکتا؛ بازو نہیں ہلتا؛ بازو ہل نہیں رہا؛ بازو نہیں اٹھ رہا؛ ہاتھ نہیں ہلتا؛ ہاتھ نہیں اٹھ رہا؛ کندھا نہیں ہلتا؛ کندھا نہیں اٹھتا |  | `unable_ur` |
| 134 | warning phrases for: numb |  | sunn ho gaya; sunn ho gayi; sun ho gaya; sun ho gayi; sunn pan; sun pan; bazu sunn; haath sunn; sunn pad gaya; sunn hai; ungliyan sunn; unglian sunn; bazu mehsoos nahi; mehsoos nahi ho raha; bazu so gaya; haath so gaya; bazu mein kuch mehsoos nahi; haath mein kuch mehsoos nahi | `numb_roman` |
| 135 | warning phrases for: numb | سن ہو گیا؛ سن ہو گئی؛ سن پن؛ بازو سن؛ ہاتھ سن؛ انگلیاں سن؛ بازو سن ہے؛ ہاتھ سن ہے؛ محسوس نہیں ہو رہا؛ سن پڑ گیا؛ بازو سو گیا؛ ہاتھ سو گیا؛ کچھ محسوس نہیں ہوتا |  | `numb_ur` |
| 136 | warning phrases for: shape |  | kandha apni jagah se hil gaya; kandha nikal gaya; kandha utar gaya; kandha bahar nikal gaya; kandha jagah se hil gaya; kandha tedha ho gaya; haddi bahar nikli; kandha apni jagah se nikal gaya; kandha apni jagah par nahi | `shape_roman` |
| 137 | warning phrases for: shape | کندھا اپنی جگہ سے ہٹ گیا؛ کندھا اتر گیا؛ کندھا نکل گیا؛ کندھا اپنی جگہ سے ہل گیا؛ کندھا ٹیڑھا؛ کاندھا اتر گیا؛ ہڈی باہر نکلی؛ کندھا اپنی جگہ سے نکل گیا؛ کندھا اپنی جگہ پر نہیں |  | `shape_ur` |

- [x] Batch 5 checked by Zaid, native Urdu speaker, in Urdu and Roman Urdu (2026-12-02; Zaid states they read every row). Zaid read the batch. The suggested complete expressions were ADDED to the live warning list (33 phrases, short phrases kept); needs Saud's review. Do not remove the short phrases: they also match longer sentences.

### Batch 6

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 138 | warning phrases for: tingling |  | jhunjhuni jati nahi; hamesha jhunjhuni; jhunjhuni rehti hai; jhunjhuni khatam nahi hoti | `tingling_roman` |
| 139 | warning phrases for: tingling | جھنجھناہٹ ختم نہیں ہوتی؛ مسلسل جھنجھناہٹ؛ ہر وقت جھنجھناہٹ؛ جھنجھنی نہیں جاتی |  | `tingling_ur` |
| 140 | warning phrases for: temperature |  | bazu thanda; haath thanda; bazu thanda pad gaya; haath thanda pad gaya; bazu thanda ho gaya; haath thanda ho gaya; bazu thanda ho raha; haath thanda ho raha | `temperature_roman` |
| 141 | warning phrases for: temperature | بازو ٹھنڈا؛ ہاتھ ٹھنڈا؛ بازو ٹھنڈا پڑ گیا؛ ہاتھ ٹھنڈا پڑ گیا؛ بازو ٹھنڈا ہو گیا؛ ہاتھ ٹھنڈا ہو گیا؛ بازو ٹھنڈا ہو رہا؛ ہاتھ ٹھنڈا ہو رہا |  | `temperature_ur` |
| 142 | warning phrases for: swelling |  | bohat soojan; bahut sujan; bohat zyada soojan; bohat soja hua; bahut soojan | `swelling_roman` |
| 143 | warning phrases for: swelling | بہت سوجن؛ شدید سوجن؛ بہت زیادہ سوجن؛ بہت سوجا ہوا |  | `swelling_ur` |

- [x] Batch 6 checked by Zaid, native Urdu speaker, in Urdu and Roman Urdu (2026-12-02; Zaid states they read every row). As batch 5: the suggested additions were added to the live list; needs Saud's review.

## C. Other app text waiting for review: 292 rows

### Batch 7

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 144 | Demo only, not for real patients. | صرف ڈیمو، اصل مریضوں کے لیے نہیں۔ | Sirf demo, asli mareezon ke liye nahi. | `serverUi.demoNote` |
| 145 | patient | مریض | mareez | `serverUi.rolePatient` |
| 146 | Server connection | سرور کنکشن | Server se connection | `serverUi.connectionTitle` |
| 147 | Connected | منسلک ہے | Connected hai | `serverUi.connected` |
| 148 | Not connected | منسلک نہیں | Connected nahi | `serverUi.notConnected` |
| 149 | Not connected to the server. | سرور سے رابطہ نہیں ہے۔ | Server se rabta nahi hai. | `serverUi.notConnectedLong` |
| 150 | Signed in as {{id}} ({{role}}), confirmed by the server. | {{id}} ({{role}}) کے طور پر سائن ان، سرور نے تصدیق کی۔ | {{id}} ({{role}}) ke taur par sign in, server ne tasdeeq ki. | `serverUi.signedInAs` |
| 151 | Open {{role}} dashboard | {{role}} ڈیش بورڈ کھولیں | {{role}} dashboard kholein | `serverUi.openDashboard` |
| 152 | Latest cases | تازہ ترین کیس | Taaza tareen cases | `serverUi.latestCases` |
| 153 | Server report | سرور رپورٹ | Server ki report | `serverUi.patientReport` |
| 154 | Sync status | سنک کی صورتحال | Sync ki soorat-e-haal | `serverUi.syncStatus` |
| 155 | Disconnect | رابطہ ختم کریں | Rabta khatam karein | `serverUi.disconnect` |
| 156 | Safety checks work without a server. The server decides the role of each account. | حفاظتی جانچ سرور کے بغیر بھی چلتی ہے۔ ہر اکاؤنٹ کا کردار سرور طے کرتا ہے۔ | Hifazati jaanch server ke baghair bhi chalti hai. Har account ka kirdar server tay karta hai. | `serverUi.worksOffline` |
| 157 | API address | API پتہ | API pata | `serverUi.apiAddress` |
| 158 | Sign in as Patient | مریض کے طور پر سائن ان کریں | Mareez ke taur par sign in karein | `serverUi.signInPatient` |
| 159 | Sign in as Doctor | ڈاکٹر کے طور پر سائن ان کریں | Doctor ke taur par sign in karein | `serverUi.signInDoctor` |
| 160 | Contacting the server… | سرور سے رابطہ ہو رہا ہے… | Server se rabta ho raha hai… | `serverUi.contacting` |
| 161 | Hide access token | ایکسیس ٹوکن چھپائیں | Access token chhupayein | `serverUi.hideToken` |
| 162 | Use an access token instead | اس کے بجائے ایکسیس ٹوکن استعمال کریں | Is ke bajaye access token istemal karein | `serverUi.useToken` |
| 163 | Access token | ایکسیس ٹوکن | Access token (rasai ka token) | `serverUi.accessToken` |
| 164 | Server-issued access token | سرور کا جاری کردہ ایکسیس ٹوکن | Server ka jari karda access token | `serverUi.tokenHint` |
| 165 | Connect with token | ٹوکن سے رابطہ کریں | Token se rabta karein | `serverUi.connectToken` |
| 166 | Doctor access required. | ڈاکٹر اکاؤنٹ کی رسائی ضروری ہے۔ | Doctor account ki rasai zaroori hai. | `serverUi.doctorRequired` |
| 167 | The server decides who is a doctor. Sign in with a doctor account. | سرور طے کرتا ہے کہ کس اکاؤنٹ کو ڈاکٹر کی حیثیت حاصل ہے۔ ڈاکٹر اکاؤنٹ سے سائن اِن کریں۔ | Server tay karta hai ke kis account ko doctor ki haisiyat hasil hai. Doctor account se sign in karein. | `serverUi.serverDecides` |
| 168 | Signed in as {{id}} (doctor), confirmed by the server. Urgent cases come first. Draft, awaiting clinician review. | {{id}} (ڈاکٹر) کے طور پر سائن ان، سرور نے تصدیق کی۔ فوری توجہ والے کیس پہلے آتے ہیں۔ مسودہ، ڈاکٹر کے جائزے کا منتظر۔ | {{id}} (doctor) ke taur par sign in, server ne tasdeeq ki. Fori tawajjoh wale cases pehle aate hain. Musawwada, doctor ke jaaize ka muntazir. | `serverUi.casesIntro` |
| 169 | Loading the cases… | کیس لوڈ ہو رہے ہیں… | Cases load ho rahe hain… | `serverUi.casesLoading` |
| 170 | The cases could not be loaded. | کیس لوڈ نہیں ہو سکے۔ | Cases load nahi ho sake. | `serverUi.casesError` |
| 171 | Cases unavailable. {{error}} | کیس دستیاب نہیں۔ {{error}} | Cases dastiyab nahi. {{error}} | `serverUi.casesUnavailable` |
| 172 | None of the cases could be loaded from the server. This is not a result: check the connection. | سرور سے کوئی بھی کیس لوڈ نہیں ہو سکا۔ اسے نتیجہ نہ سمجھیں۔ سرور سے رابطہ چیک کریں۔ | Server se koi bhi case load nahi ho saka. Isay nateeja na samjhein. Server se rabta check karein. | `serverUi.casesAllFailed` |
| 173 | The server has no assessments yet. For the demo cases, run python -m app.seed_cases. | سرور پر ابھی کوئی جائزہ نہیں۔ ڈیمو کیس کے لیے python -m app.seed_cases چلائیں۔ | Server par abhi koi jaiza nahi. Demo cases ke liye python -m app.seed_cases chalayein. | `serverUi.casesNone` |
| 174 | Showing {{shown}} of {{total}} assessments. Some are not in this list, and urgent ones may be among them. Do not treat it as complete. Refresh reads the list again. | {{total}} میں سے {{shown}} جائزے دکھائے گئے ہیں۔ کچھ اس فہرست میں شامل نہیں، اور ان میں فوری توجہ والے کیس بھی ہو سکتے ہیں۔ اسے مکمل نہ سمجھیں۔ ریفریش کرنے سے فہرست دوبارہ لوڈ ہوتی ہے۔ | {{total}} mein se {{shown}} jaaize dikhaye gaye hain. Kuch is fehrist mein shamil nahi, aur un mein fori tawajjoh wale cases bhi ho sakte hain. Isay mukammal na samjhein. Refresh karne se fehrist dobara load hoti hai. | `serverUi.casesIncomplete` |
| 175 | Urgent | فوری | Fori | `serverUi.chipUrgent` |
| 176 | Not sure | یقین نہیں | Yaqeen nahi | `serverUi.chipNotSure` |
| 177 | Safe | محفوظ | Mehfooz | `serverUi.chipSafe` |
| 178 | Could not load | لوڈ نہیں ہو سکا | Load nahi ho saka | `serverUi.chipNone` |
| 179 | Waiting for a doctor to reply | ڈاکٹر کے جواب کا انتظار | Doctor ke jawab ka intezar | `serverUi.waiting` |
| 180 | Open report | رپورٹ کھولیں | Report kholein | `serverUi.openReport` |
| 181 | Refresh | ریفریش | Dobara load karein | `serverUi.refresh` |
| 182 | Every assessment on the server, with the result of its last safety check there. Open a case for its report. | سرور پر موجود ہر جائزہ، سرور پر کی گئی اس کی آخری حفاظتی جانچ کے نتیجے کے ساتھ۔ رپورٹ دیکھنے کے لیے کیس کھولیں۔ | Server par mojood har jaiza, server par ki gayi is ki aakhri hifazati jaanch ke nateeje ke sath. Report dekhne ke liye case kholein. | `serverUi.casesFooter` |
| 183 | Back to cases | کیسوں پر واپس | Cases par wapas | `serverUi.backToCases` |

- [x] Batch 7 checked by Zaid, native Urdu speaker (2026-12-02), from their corrections file `Batches_7-23_Corrections.txt`. Held rows (English wording flagged, no change made): #177. Roman Urdu equal to English not applied (kept as is): none.

### Batch 8

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 184 | Audit trail | آڈٹ ریکارڈ | Audit record | `serverUi.auditTrail` |
| 185 | The audit trail could not be loaded. | آڈٹ ریکارڈ لوڈ نہیں ہو سکا۔ | Audit record load nahi ho saka. | `serverUi.auditError` |
| 186 | Assessment {{id}}. Read-only. Draft, awaiting clinician review. | جائزہ {{id}}۔ صرف پڑھنے کے لیے۔ مسودہ، ڈاکٹر کے جائزے کا منتظر۔ | Jaiza {{id}}. Sirf parhne ke liye. Draft, doctor ke jaaize ka muntazir. | `serverUi.auditIntro` |
| 187 | Loading the audit trail… | آڈٹ ریکارڈ لوڈ ہو رہا ہے… | Audit record load ho raha hai… | `serverUi.auditLoading` |
| 188 | Audit trail unavailable. {{error}} | آڈٹ ریکارڈ دستیاب نہیں۔ {{error}} | Audit record dastiyab nahi. {{error}} | `serverUi.auditUnavailable` |
| 189 | Server gate runs ({{n}}) | سرور کی حفاظتی جانچیں ({{n}}) | Server ki hifazati jaanchein ({{n}}) | `serverUi.gateRuns` |
| 190 | Rule version {{version}} | قاعدوں کا ورژن {{version}} | Rules ka version {{version}} | `serverUi.ruleVersion` |
| 191 | Answers as received ({{n}}) | موصولہ جواب ({{n}}) | Mosool shuda jawab ({{n}}) | `serverUi.answersReceived` |
| 192 | unknown | نامعلوم | na-maloom | `serverUi.unknownValue` |
| 193 | Context snapshots ({{n}}) | متعلقہ معلومات کے ریکارڈ ({{n}}) | Mutaliqa maloomat ke record ({{n}}) | `serverUi.snapshots` |
| 194 | {{app}} app answers · {{movements}} movements | ایپ میں {{app}} جوابات · {{movements}} حرکات | App mein {{app}} jawabat · {{movements}} harkaat | `serverUi.snapshotLine` |
| 195 | Doctor views ({{n}}) | ڈاکٹر کی جانب سے کیس دیکھنے کے ریکارڈ ({{n}}) | Doctor ki janib se case dekhne ke record ({{n}}) | `serverUi.doctorViews` |
| 196 | Not in demo | ڈیمو میں نہیں | Demo mein nahi | `home.notInDemo` |
| 197 | Book an appointment (not in this demo) | اپائنٹمنٹ بک کریں (اس ڈیمو میں نہیں) | Appointment book karein (is demo mein nahi) | `choice.book` |
| 198 | Try again | دوبارہ کوشش کریں | Dobara koshish karein | `care.listRetry` |
| 199 | A moving picture of this movement. The written instructions say what to do. | اس حرکت کی متحرک تصویر۔ آپ کو کیا کرنا ہے، یہ لکھی ہوئی ہدایات میں بتایا گیا ہے۔ | Is harkat ki animated tasveer. Aap ko kya karna hai, yeh likhi hui hidayaat mein bataya gaya hai. | `movement.pictureMoving` |
| 200 | A still picture of the end of this movement. The written instructions say what to do. | اس حرکت کی آخری حالت کی ساکن تصویر۔ آپ کو کیا کرنا ہے، یہ لکھی ہوئی ہدایات میں بتایا گیا ہے۔ | Is harkat ki aakhri halat ki saakin tasveer. Aap ko kya karna hai, yeh likhi hui hidayaat mein bataya gaya hai. | `movement.pictureStill` |
| 201 | The questions could not tell these apart. Please see a doctor so they can check. | سوالات سے ان میں فرق نہیں کیا جا سکا۔ براہ کرم ڈاکٹر سے معائنہ کروائیں۔ | Sawalat se in mein farq nahin kiya ja saka. Baraye meherbani doctor se muaina karwayein. | `result.questionsCannotSeparate` |
| 202 | Loading your assessments... | آپ کے جائزے لوڈ ہو رہے ہیں... | Aap ke jaaize load ho rahe hain... | `care.listLoading` |
| 203 | Your earlier assessments could not be loaded. Only the one shown here is available. | آپ کے پچھلے جائزے لوڈ نہیں ہو سکے۔ صرف یہاں دکھایا گیا جائزہ دستیاب ہے۔ | Aap ke pichle jaaize load nahi ho sake. Sirf yahan dikhaya gaya jaiza dastiyab hai. | `care.listFailed` |
| 204 | Choose an assessment | جائزہ منتخب کریں | Jaaiza chunein | `care.listChoose` |
| 205 | Doctor replied | ڈاکٹر نے جواب دیا | Doctor ne jawab diya | `care.listReplied` |
| 206 | Shoulder | کندھا | Kandha | `care.area.shoulder` |
| 207 | Knee | گھٹنا | Ghutna | `care.area.knee` |
| 208 | Lower back | کمر کا نچلا حصہ | Kamar ka nichla hissa | `care.area.lumbar` |
| 209 | Ankle | ٹخنہ | Takhna | `care.area.ankle` |
| 210 | Neck | گردن | Gardan | `care.area.neck` |
| 211 | Hip | کولہا | Koolha | `care.area.hip` |
| 212 | Elbow | کہنی | Kohni | `care.area.elbow` |
| 213 | Wrist and hand | کلائی اور ہاتھ | Kalai aur haath | `care.area.wrist` |
| 214 | Chest | سینہ | Seena | `care.area.chest` |
| 215 | Abdomen | پیٹ | Pait | `care.area.abdomen` |
| 216 | Calf | پنڈلی | Pindli | `care.area.calf` |
| 217 | Forearm | بازو کا نچلا حصہ | Bazu ka nichla hissa | `care.area.forearm` |
| 218 | Head and jaw | سر اور جبڑا | Sar aur jabra | `care.area.head` |
| 219 | No, the whole area hurts | نہیں، پورا حصہ دکھتا ہے | Nahi, poora hissa dukhta hai | `fork.region` |
| 220 | Drag to turn the body. Tap the spot that hurts. | جسم گھمانے کے لیے گھسیٹیں۔ جہاں درد ہے وہاں ٹیپ کریں۔ | Jism ghumane ke liye ghaseetein. Jahan dard hai wahan tap karein. | `body.tapHint` |
| 221 | Please tap the area that hurts, or choose from the list. | براہ کرم جہاں درد ہے وہاں ٹیپ کریں، یا فہرست سے چنیں۔ | Baraye meherbani jahan dard hai wahan tap karein, ya fehrist se chunein. | `body.tapArea` |
| 222 | This area is part of the full project. The demo covers {{regions}} only. | یہ حصہ مکمل پروجیکٹ کا حصہ ہے۔ ڈیمو میں صرف {{regions}} شامل ہیں۔ | Yeh hissa mukammal project ka hissa hai. Demo mein sirf {{regions}} shamil hain. | `body.outOfScope` |
| 223 | the shoulder | کندھے | kandhe | `regionNames.shoulder` |

- [x] Batch 8 checked by Zaid, native Urdu speaker (2026-12-02), from their corrections file `Batches_7-23_Corrections.txt`. Held rows (English wording flagged, no change made): none. Roman Urdu equal to English not applied (kept as is): none.

### Batch 9

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 224 | Draft, awaiting clinician review | مسودہ، معالج کے جائزے کا منتظر | Musawwada, doctor ke jaaize ka muntazir | `regionReview.notice` |
| 225 | Start position | شروع کی پوزیشن | Shuru ki position | `movement.startPosition` |
| 226 | This area is not available in the demo yet | یہ حصہ ابھی ڈیمو میں دستیاب نہیں | Yeh hissa abhi demo mein dastiyab nahi | `regionUnavailable.title` |
| 227 | The safety check for this area has not been built, so we cannot check it here. Please talk to a doctor about your pain. | اس حصے کی حفاظتی جانچ ابھی نہیں بنی، اس لیے ہم یہاں اس کی جانچ نہیں کر سکتے۔ براہ کرم اپنے درد کے بارے میں ڈاکٹر سے بات کریں۔ | Is hisse ki hifazati jaanch abhi nahi bani, is liye hum yahan is ki jaanch nahi kar sakte. Baraye meherbani apne dard ke bare mein doctor se baat karein. | `regionUnavailable.body` |
| 228 | This is not an emergency decision. If you have severe pain, chest pain or trouble breathing, or you cannot move safely, call emergency help now. | یہ ہنگامی فیصلہ نہیں ہے۔ اگر شدید درد، سینے میں درد یا سانس میں تکلیف ہو، یا آپ محفوظ طریقے سے حرکت نہ کر سکیں تو ابھی ہنگامی مدد کے لیے کال کریں۔ | Yeh hangami faisla nahi hai. Agar shadeed dard, seene mein dard ya saans mein takleef ho, ya aap mehfooz tareeqe se harkat na kar saken to abhi hangami madad ke liye call karein. | `regionUnavailable.notEmergency` |
| 229 | Talk to a doctor: not available in this demo | ڈاکٹر سے بات کریں: اس ڈیمو میں دستیاب نہیں | Doctor se baat karein: is demo mein dastiyab nahi | `regionUnavailable.doctorUnavailable` |
| 230 | Choose another area | کوئی اور حصہ چنیں | Koi aur hissa chunein | `regionUnavailable.change` |
| 231 | Sign in with your email and password. | اپنی ای میل اور پاس ورڈ سے سائن اِن کریں۔ | Apni email aur password se sign in karein. | `login.subtitle` |
| 232 | Email | ای میل | Email ka pata | `login.email` |
| 233 | Server address | سرور کا پتہ | Server ka pata | `login.serverAddress` |
| 234 | Demo only: where the app finds the server. | صرف ڈیمو: ایپ سرور کو یہاں سے ڈھونڈتی ہے۔ | Sirf demo: app server ko yahan se dhoondti hai. | `login.serverAddressHint` |
| 235 | API address | API کا پتہ | API ka pata | `login.apiAddress` |
| 236 | Sign in | سائن اِن | Sign in karein | `login.signIn` |
| 237 | Signing in... | سائن اِن ہو رہا ہے... | Sign in ho raha hai... | `login.signingIn` |
| 238 | No account yet? | ابھی اکاؤنٹ نہیں ہے؟ | Abhi account nahin hai? | `login.noAccount` |
| 239 | Create an account | اکاؤنٹ بنائیں | Account banayein | `login.createAccount` |
| 240 | Continue offline (demo) | آف لائن جاری رکھیں (ڈیمو) | Offline jaari rakhein (demo) | `login.offline` |
| 241 | Offline demo: you do not need your own account. If the app can reach the demo server, your answers may still be sent to it under a shared demo account. | آف لائن ڈیمو: آپ کو اپنے اکاؤنٹ کی ضرورت نہیں۔ اگر ایپ ڈیمو سرور سے رابطہ کر سکے تو آپ کے جوابات پھر بھی ایک مشترکہ ڈیمو اکاؤنٹ کے ذریعے وہاں بھیجے جا سکتے ہیں۔ | Offline demo: aap ko apne account ki zaroorat nahin. Agar app demo server se rabta kar sake to aap ke jawabat phir bhi aik mushtarka demo account ke zariye wahan bheje ja sakte hain. | `login.offlineNote` |
| 242 | Doctors and physiotherapists sign in here too. The server decides your role. | ڈاکٹر اور فزیوتھراپسٹ بھی یہیں سائن اِن کرتے ہیں۔ آپ کا کردار سرور طے کرتا ہے۔ | Doctor aur physiotherapist bhi yahin sign in karte hain. Aap ka kirdar server tay karta hai. | `login.staffNote` |
| 243 | Create an account | اکاؤنٹ بنائیں | Account banayein | `register.title` |
| 244 | Patients can sign up freely. Demo only. | مریض بغیر کسی پابندی کے اکاؤنٹ بنا سکتے ہیں۔ صرف ڈیمو۔ | Mareez baghair kisi pabandi ke account bana sakte hain. Sirf demo. | `register.subtitle` |
| 245 | Email | ای میل | Email ka pata | `register.email` |
| 246 | Password | پاس ورڈ | Naya password | `register.password` |
| 247 | Use 8 to 128 characters. Do not use your email address. | پاس ورڈ میں 8 سے 128 حروف یا دیگر علامات استعمال کریں۔ اپنا ای میل پتہ پاس ورڈ کے طور پر استعمال نہ کریں۔ | Password mein 8 se 128 huroof ya doosri alamat istemal karein. Apna email pata password ke taur par istemal na karein. | `register.passwordRule` |
| 248 | Your name (optional) | آپ کا نام (اختیاری) | Aap ka naam (ikhtiyari) | `register.displayName` |
| 249 | I am a doctor or physiotherapist | میں ڈاکٹر یا فزیوتھراپسٹ ہوں | Main doctor ya physiotherapist hoon | `register.staffToggle` |
| 250 | Invite code | دعوتی کوڈ | Dawati code | `register.inviteCode` |
| 251 | Enter the code you were given. The server checks it and decides your role. | آپ کو جو کوڈ ملا ہے وہ لکھیں۔ سرور اسے جانچ کر آپ کا کردار طے کرتا ہے۔ | Jo code aap ko mila hai woh likhein. Server isay jaanch kar aap ka kirdar tay karta hai. | `register.inviteHint` |
| 252 | Create account | اکاؤنٹ بنائیں | Account banayein | `register.submit` |
| 253 | Creating account... | اکاؤنٹ بن رہا ہے... | Account ban raha hai... | `register.creating` |
| 254 | Already have an account? | پہلے سے اکاؤنٹ ہے؟ | Pehle se account hai? | `register.haveAccount` |
| 255 | Sign in | سائن اِن | Sign in karein | `register.signIn` |
| 256 | Demo only, not for real patients. Draft, awaiting clinician review. | صرف ڈیمو، حقیقی مریضوں کے لیے نہیں۔ مسودہ، معالج کے جائزے کا منتظر۔ | Sirf demo, haqiqi mareezon ke liye nahi. Musawwada, doctor ke jaaize ka muntazir. | `dashboards.demoNote` |
| 257 | Sign in with a {{role}} account | {{role}} اکاؤنٹ سے سائن اِن کریں | {{role}} account se sign in karein | `dashboards.signInRequired` |
| 258 | This area is only for {{role}} accounts confirmed by the server. | یہ حصہ صرف ان {{role}} اکاؤنٹس کے لیے ہے جن کی تصدیق سرور نے کی ہو۔ | Yeh hissa sirf un {{role}} accounts ke liye hai jin ki tasdeeq server ne ki ho. | `dashboards.signInBody` |
| 259 | Go to sign in | سائن اِن پر جائیں | Sign in par jayein | `dashboards.signInButton` |
| 260 | doctor | ڈاکٹر | daktar | `dashboards.roleDoctor` |
| 261 | Doctor | ڈاکٹر | Daktar | `dashboards.roleDoctorLabel` |
| 262 | physiotherapist | فزیوتھراپسٹ | fiziotherapist | `dashboards.rolePhysio` |
| 263 | Physiotherapist | فزیوتھراپسٹ | Fiziotherapist | `dashboards.rolePhysioLabel` |

- [x] Batch 9 checked by Zaid, native Urdu speaker (2026-12-02), from their corrections file `Batches_7-23_Corrections.txt`. Held rows (English wording flagged, no change made): #228. Roman Urdu equal to English not applied (kept as is): #246.

### Batch 10

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 264 | Doctor home | ڈاکٹر ہوم | Doctor ka home | `dashboards.doctorTitle` |
| 265 | Signed in as {{id}} ({{role}}), confirmed by the server. | {{id}} ({{role}}) کے طور پر سائن اِن، سرور سے تصدیق شدہ۔ | {{id}} ({{role}}) ke taur par sign in, server se tasdeeq shuda. | `dashboards.signedInAs` |
| 266 | Latest cases | تازہ ترین کیسز | Taaza tareen cases | `dashboards.casesTitle` |
| 267 | Urgent cases first, each judged by the server gate. | فوری توجہ والے کیسز پہلے، ہر کیس کا فیصلہ سرور کی حفاظتی جانچ کے مطابق کیا گیا ہے۔ | Fori tawajjoh wale cases pehle, har case ka faisla server ki hifazati jaanch ke mutabiq kiya gaya hai. | `dashboards.casesBody` |
| 268 | Audit log | آڈٹ لاگ | Audit ka record | `dashboards.auditTitle` |
| 269 | Safety checks and doctor actions for one case. | ایک کیس کی حفاظتی جانچ اور ڈاکٹر کے اقدامات۔ | Aik case ki hifazati jaanch aur doctor ke iqdamaat. | `dashboards.auditBody` |
| 270 | Patient messages | مریضوں کے پیغامات | Mareezon ke paighamaat | `dashboards.messagesTitle` |
| 271 | Questions from patients, with replies. | مریضوں کے سوالات اور جوابات۔ | Mareezon ke sawalat aur jawabat. | `dashboards.messagesBody` |
| 272 | Sign out | سائن آؤٹ | Sign out karein | `dashboards.signOut` |
| 273 | Physiotherapist home | فزیوتھراپسٹ ہوم | Physiotherapist ka home | `dashboards.physioTitle` |
| 274 | In development | زیر تعمیر | Zer-e-tameer | `dashboards.physioStatus` |
| 275 | Physiotherapist features are being built. Nothing is available here yet. | فزیوتھراپسٹ کی سہولیات تیار کی جا رہی ہیں۔ ابھی یہاں کچھ دستیاب نہیں۔ | Physiotherapist ki sahooliyat tayyar ki ja rahi hain. Abhi yahan kuch dastiyab nahi. | `dashboards.physioBody` |
| 276 | Not connected to the server. Sign in to use the assistant. | سرور سے رابطہ نہیں ہے۔ اسسٹنٹ استعمال کرنے کے لیے سائن اِن کریں۔ | Server se rabta nahin hai. Assistant istemal karne ke liye sign in karein. | `care.notConnected` |
| 277 | The assistant is not available for this area yet. | اسسٹنٹ ابھی اس حصے کے لیے دستیاب نہیں ہے۔ | Assistant abhi is hisse ke liye dastiyab nahin hai. | `care.notAvailable` |
| 278 | Ask a question in your own words. Replies are short and are not a diagnosis. | اپنے الفاظ میں سوال پوچھیں۔ جوابات مختصر ہیں اور انہیں طبی تشخیص نہ سمجھیں۔ | Apne alfaaz mein sawal poochhein. Jawabat mukhtasar hain aur unhein tibbi tashkhees na samjhein. | `care.assistantIntro` |
| 279 | Your message | آپ کا پیغام | Aap ka paigham | `care.inputLabel` |
| 280 | Type your message | اپنا پیغام لکھیں | Apna paigham likhein | `care.inputHint` |
| 281 | Send | بھیجیں | Bhejein | `care.send` |
| 282 | Sending... | بھیجا جا رہا ہے... | Bheja ja raha hai... | `care.sending` |
| 283 | You | آپ | Aap | `care.you` |
| 284 | Assistant | اسسٹنٹ | Madadgar | `care.assistantName` |
| 285 | Your doctor | آپ کے ڈاکٹر | Aap ke doctor | `care.doctorName` |
| 286 | Check for replies | جوابات دیکھیں | Jawabat dekhein | `care.refresh` |
| 287 | Did you mean this? | کیا آپ کا مطلب یہ تھا؟ | Kya aap ka matlab yeh tha? | `care.didYouMean` |
| 288 | Your answers may be sent to the demo server. This is a demo: do not enter real patient information. | آپ کے جوابات ڈیمو سرور کو بھیجے جا سکتے ہیں۔ یہ ایک ڈیمو ہے: کسی اصل مریض کی معلومات درج نہ کریں۔ | Aap ke jawabat demo server ko bheje ja sakte hain. Yeh aik demo hai: kisi asal mareez ki maloomat darj na karein. | `consent.p2` |
| 289 | You can sign out in Profile. Signing out does not delete answers saved on this phone or already sent to the server. | آپ پروفائل سے سائن آؤٹ کر سکتے ہیں۔ سائن آؤٹ کرنے سے اس فون پر محفوظ یا سرور کو پہلے بھیجے گئے جوابات حذف نہیں ہوتے۔ | Aap Profile se sign out kar sakte hain. Sign out karne se is phone par save ya server ko pehle bheje gaye jawabat delete nahin hote. | `consent.p3` |
| 290 | This is a demo, not for real patients. Answers are saved on this phone. The app also sends them to the demo server on its own when it can, and a doctor account on that server can see them. If the server uses an outside AI service, some of what you send may go to it. Signing out does not delete what is saved on this phone or already sent. Do not enter real patient information. | یہ ایک ڈیمو ہے، اصل مریضوں کے لیے نہیں۔ جوابات اس فون پر محفوظ ہوتے ہیں۔ جب ممکن ہو ایپ انہیں خود ہی ڈیمو سرور کو بھی بھیجتی ہے، اور اس سرور پر ڈاکٹر اکاؤنٹ انہیں دیکھ سکتا ہے۔ اگر سرور کوئی باہر کی AI سروس استعمال کرے تو آپ کی بھیجی ہوئی کچھ معلومات وہاں جا سکتی ہیں۔ سائن آؤٹ کرنے سے اس فون پر محفوظ یا پہلے بھیجی گئی معلومات حذف نہیں ہوتیں۔ کسی اصل مریض کی معلومات درج نہ کریں۔ | Yeh aik demo hai, asal mareezon ke liye nahin. Jawabat is phone par save hote hain. Jab mumkin ho app unhein khud hi demo server ko bhi bhejti hai, aur us server par doctor account unhein dekh sakta hai. Agar server koi bahar ki AI service istemal kare to aap ki bheji hui kuch maloomat wahan ja sakti hain. Sign out karne se is phone par save ya pehle bheji gayi maloomat delete nahin hoti. Kisi asal mareez ki maloomat darj na karein. | `about.privacy` |
| 291 | The email or the password is wrong. | ای میل یا پاس ورڈ غلط ہے۔ | Email ya password ghalat hai. | `authErrors.badCredentials` |
| 292 | Too many wrong passwords. Wait a few minutes and try again. | بہت زیادہ بار غلط پاس ورڈ ڈالا گیا۔ چند منٹ انتظار کر کے دوبارہ کوشش کریں۔ | Bohat zyada baar ghalat password dala gaya. Chand minute intezar kar ke dobara koshish karein. | `authErrors.accountLocked` |
| 293 | An account with this email already exists. Sign in instead. | اس ای میل کا اکاؤنٹ پہلے سے موجود ہے۔ سائن اِن کریں۔ | Is email ka account pehle se mojood hai. Sign in karein. | `authErrors.emailTaken` |
| 294 | Enter a valid email address. | درست ای میل پتہ لکھیں۔ | Durust email ka pata likhein. | `authErrors.emailInvalid` |
| 295 | Choose a password of 8 to 128 characters that is not your email address. | ایسا پاس ورڈ منتخب کریں جس میں 8 سے 128 حروف یا دیگر علامات ہوں اور جو آپ کا ای میل پتہ نہ ہو۔ | Aisa password muntakhib karein jis mein 8 se 128 huroof ya doosri alamat hon aur jo aap ka email pata na ho. | `authErrors.passwordInvalid` |
| 296 | That invite code is not valid. | یہ دعوتی کوڈ درست نہیں ہے۔ | Yeh dawati code durust nahin hai. | `authErrors.inviteInvalid` |
| 297 | The server refused the request ({{status}}). Try again later. | سرور نے درخواست قبول نہیں کی ({{status}})۔ بعد میں دوبارہ کوشش کریں۔ | Server ne request qabool nahin ki ({{status}}). Baad mein dobara koshish karein. | `authErrors.failed` |
| 298 | The server sign-in response was not valid. | سرور کا سائن اِن جواب درست نہیں تھا۔ | Server ka sign-in jawab durust nahin tha. | `authErrors.badResponse` |
| 299 | No ShifaKinetix server answered at this address. | اس پتے پر ShifaKinetix سرور سے کوئی جواب نہیں ملا۔ | Is pate par ShifaKinetix server se koi jawab nahin mila. | `authErrors.noServer` |
| 300 | Use an HTTPS API address, or a local development server. | HTTPS والا API پتہ یا مقامی ڈیولپمنٹ سرور استعمال کریں۔ | HTTPS wala API pata ya muqami development server istemal karein. | `authErrors.badAddress` |
| 301 | The app could not reach the server. Saved data is kept. | ایپ سرور تک نہیں پہنچ سکی۔ محفوظ معلومات برقرار ہیں۔ | App server tak nahin pohanch saki. Save ki hui maloomat mehfooz hain. | `authErrors.unreachable` |
| 302 | Sign-in did not work. Please try again. | سائن اِن نہیں ہو سکا۔ دوبارہ کوشش کریں۔ | Sign in nahin ho saka. Dobara koshish karein. | `authErrors.generic` |
| 303 | Patient conversations | مریضوں کی گفتگو | Mareezon ki guftagu | `doctorThreads.title` |

- [x] Batch 10 checked by Zaid, native Urdu speaker (2026-12-02), from their corrections file `Batches_7-23_Corrections.txt`. Held rows (English wording flagged, no change made): none. Roman Urdu equal to English not applied (kept as is): #284.

### Batch 11

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 304 | Open | کھلی | Khuli | `doctorThreads.filterOpen` |
| 305 | Escalated | ڈاکٹر کے پاس بھیجی گئی | Doctor ke paas bheji gayi | `doctorThreads.filterEscalated` |
| 306 | Doctor replied | ڈاکٹر نے جواب دیا | Doctor ne jawab diya | `doctorThreads.filterReplied` |
| 307 | Open | کھلی | Khuli | `doctorThreads.statusOpen` |
| 308 | Escalated | ڈاکٹر کے پاس بھیجی گئی | Doctor ke paas bheji gayi | `doctorThreads.statusEscalated` |
| 309 | Doctor replied | ڈاکٹر نے جواب دیا | Doctor ne jawab diya | `doctorThreads.statusReplied` |
| 310 | Needs a doctor | ڈاکٹر کی ضرورت ہے | Doctor ki zaroorat hai | `doctorThreads.escalatedMark` |
| 311 | Patient {{id}} | مریض {{id}} | Mareez {{id}} | `doctorThreads.patientFallback` |
| 312 | {{n}} messages | {{n}} پیغامات | {{n}} paighamaat | `doctorThreads.messageCount` |
| 313 | Load more | مزید دکھائیں | Mazeed dikhayein | `doctorThreads.loadMore` |
| 314 | Refresh | تازہ کریں | Taza karein | `doctorThreads.refresh` |
| 315 | Loading | لوڈ ہو رہا ہے | Load ho raha hai | `doctorThreads.loading` |
| 316 | No conversations with this status. | اس اسٹیٹس کے تحت کوئی گفتگو موجود نہیں۔ | Is status ke tehat koi guftagu mojood nahi. | `doctorThreads.empty` |
| 317 | Could not load | لوڈ نہیں ہو سکا | Load nahi ho saka | `doctorThreads.errorTitle` |
| 318 | Try again | دوبارہ کوشش کریں | Dobara koshish karein | `doctorThreads.retry` |
| 319 | Demo only. Draft, awaiting clinician review. | صرف ڈیمو۔ مسودہ، معالج کے جائزے کا منتظر۔ | Sirf demo. Musawwada, mualij ke jaaize ka muntazir. | `doctorThreads.demoNote` |
| 320 | Conversation | گفتگو | Guftagu | `doctorThreads.detailTitle` |
| 321 | Conversation history | پچھلی گفتگو کا ریکارڈ | Pichhli guftagu ka record | `doctorThreads.history` |
| 322 | Patient | مریض | Mareez | `doctorThreads.rolePatient` |
| 323 | Assistant (AI) | اسسٹنٹ (اے آئی) | Madadgar (AI) | `doctorThreads.roleAssistant` |
| 324 | Doctor | ڈاکٹر | Daktar | `doctorThreads.roleDoctor` |
| 325 | Why it was escalated | ڈاکٹر کے پاس کیوں بھیجی گئی | Doctor ke paas kyun bheji gayi | `doctorThreads.whyEscalated` |
| 326 | This conversation has not been escalated. | یہ گفتگو ڈاکٹر کے پاس نہیں بھیجی گئی۔ | Yeh guftagu doctor ke paas nahi bheji gayi. | `doctorThreads.notEscalated` |
| 327 | Safety rules that fired | جو حفاظتی اصول فعال ہوئے | Jo hifazati usool faal huay | `doctorThreads.rulesFired` |
| 328 | Reply draft | جواب کا مسودہ | Jawab ka musawwada | `doctorThreads.draftTitle` |
| 329 | AI-generated, not a diagnosis | اے آئی سے بنا، تشخیص نہیں | AI se bana, tashkhees nahi | `doctorThreads.aiLabel` |
| 330 | Draft, awaiting clinician review | مسودہ، معالج کے جائزے کا منتظر | Musawwada, mualij ke jaaize ka muntazir | `doctorThreads.reviewLabel` |
| 331 | Version {{n}} ({{status}}) | ورژن {{n}} ({{status}}) | Version {{n}}, haalat: {{status}} | `doctorThreads.versionLine` |
| 332 | There is no draft yet. | ابھی کوئی مسودہ نہیں۔ | Abhi koi musawwada nahi. | `doctorThreads.noDraft` |
| 333 | Make a new draft | نیا مسودہ بنائیں | Naya musawwada banayein | `doctorThreads.generate` |
| 334 | Edit draft | مسودے میں ترمیم کریں | Musawwade mein tarmeem karein | `doctorThreads.edit` |
| 335 | Save edit | ترمیم محفوظ کریں | Tarmeem mahfooz karein | `doctorThreads.save` |
| 336 | Cancel | منسوخ | Mansookh | `doctorThreads.cancel` |
| 337 | Approve | منظور کریں | Manzoor karein | `doctorThreads.approve` |
| 338 | Send this reply to the patient? | کیا یہ جواب مریض کو بھیجیں؟ | Kya yeh jawab mareez ko bhejein? | `doctorThreads.confirmTitle` |
| 339 | The patient will read exactly this: | مریض بالکل یہی پڑھے گا: | Mareez bilkul yahi parhega: | `doctorThreads.confirmBody` |
| 340 | Yes, send it | ہاں، بھیج دیں | Haan, bhej dein | `doctorThreads.confirmYes` |
| 341 | Wording warnings (your decision) | الفاظ سے متعلق تنبیہات (فیصلہ آپ کا ہے) | Alfaaz se mutaliq tanbeehaat (faisla aap ka hai) | `doctorThreads.warningsTitle` |
| 342 | Reload | دوبارہ لوڈ کریں | Dobara load karein | `doctorThreads.reload` |
| 343 | Reply to the patient | مریض کے لیے جواب | Mareez ke liye jawab | `doctorThreads.replyLabel` |

- [x] Batch 11 checked by Zaid, native Urdu speaker (2026-12-02), from their corrections file `Batches_7-23_Corrections.txt`. Held rows (English wording flagged, no change made): none. Roman Urdu equal to English not applied (kept as is): #323.

### Batch 12

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 344 | Objective (one per line) | معروضی مشاہدات (ہر سطر میں ایک) | Maroozi mushahidaat (har line mein aik) | `doctorThreads.objectiveLabel` |
| 345 | Plan (one per line) | منصوبہ (ہر سطر میں ایک) | Plan (har line mein ek) | `doctorThreads.planLabel` |
| 346 | Assessment note | جائزے کا نوٹ | Jaaize ka note | `doctorThreads.assessmentNote` |
| 347 | Earlier versions | پچھلے ورژن | Pichhle version | `doctorThreads.versionsTitle` |
| 348 | Doctor only. Never shown to the patient. | صرف ڈاکٹر کے لیے۔ مریض کو کبھی نہیں دکھایا جاتا۔ | Sirf doctor ke liye. Mareez ko kabhi nahi dikhaya jata. | `doctorThreads.differentialTitle` |
| 349 | Edit saved as a new version. | ترمیم نئے ورژن کے طور پر محفوظ ہو گئی۔ | Tarmeem naye version ke taur par mahfooz ho gayi. | `doctorThreads.saved` |
| 350 | Approved. The patient can now read this reply. | منظور ہو گیا۔ مریض اب یہ جواب پڑھ سکتا ہے۔ | Manzoor ho gaya. Mareez ab yeh jawab parh sakta hai. | `doctorThreads.approvedDone` |
| 351 | A new draft was made. | نیا مسودہ بن گیا۔ | Naya musawwada ban gaya. | `doctorThreads.draftMade` |
| 352 | Fixed text built by the app, not written by AI | ایپ کی بنائی ہوئی مقررہ عبارت، اے آئی کی لکھی ہوئی نہیں | App ki banayi hui muqarrar ibarat, AI ki likhi hui nahin | `doctorThreads.fixedLabel` |
| 353 | Edited by a doctor | ڈاکٹر نے تبدیل کیا | Doctor ne tabdeel kiya | `doctorThreads.editedLabel` |
| 354 | Show the assessment report | جائزے کی رپورٹ دکھائیں | Jaaize ki report dikhayein | `doctorThreads.showReport` |
| 355 | Hide the assessment report | جائزے کی رپورٹ چھپائیں | Jaaize ki report chhupayein | `doctorThreads.hideReport` |
| 356 | Approve is off: the wording check flagged this reply. Change it and save it again. | منظوری بند ہے: الفاظ کی جانچ نے اس جواب پر نشان لگایا۔ اسے بدل کر دوبارہ محفوظ کریں۔ | Manzoori band hai: alfaz ki jaanch ne is jawab par nishan lagaya. Isay badal kar dobara mehfooz karein. | `doctorThreads.approveFlagged` |
| 357 | Approve is off: this phone has not checked this wording. Open Edit draft and save it, so it can be checked. | منظوری کا بٹن غیر فعال ہے: اس فون پر ابھی اس عبارت کی جانچ نہیں ہوئی۔ مسودے میں ترمیم کا اختیار کھولیں اور مسودہ محفوظ کریں تاکہ اس کی جانچ ہو سکے۔ | Manzoori ka button ghair faal hai: is phone par abhi is ibarat ki jaanch nahi hui. Musawwade mein tarmeem ka ikhtiyar kholein aur musawwada mehfooz karein taake is ki jaanch ho sake. | `doctorThreads.approveUnchecked` |
| 358 | Write your reply | اپنا جواب لکھیں | Apna jawab likhein | `doctorThreads.composerLabel` |
| 359 | Send reply | جواب بھیجیں | Jawab bhejein | `doctorThreads.composerSend` |
| 360 | You can write a reply while this conversation is escalated and has a draft. | جواب تب لکھا جا سکتا ہے جب گفتگو ڈاکٹر کے پاس بھیجی گئی ہو اور مسودہ موجود ہو۔ | Jawab tab likha ja sakta hai jab guftagu doctor ke paas bheji gayi ho aur musawwada mojood ho. | `doctorThreads.composerOff` |
| 361 | Add an image (not available yet) | تصویر شامل کریں (ابھی دستیاب نہیں) | Tasveer shamil karein (abhi dastiyab nahin) | `doctorThreads.attachImage` |
| 362 | Voice message (not available yet) | صوتی پیغام (ابھی دستیاب نہیں) | Voice message (abhi dastiyab nahin) | `doctorThreads.attachVoice` |
| 363 | Back to the list | فہرست پر واپس | Fehrist par wapas | `doctorThreads.backToList` |
| 364 | Doctor report | ڈاکٹر رپورٹ | Doctor ki report | `doctorReport.title` |
| 365 | Demo only, not for real patients. | صرف ڈیمو، حقیقی مریضوں کے لیے نہیں۔ | Sirf demo, haqiqi mareezon ke liye nahin. | `doctorReport.demoOnly` |
| 366 | Draft, awaiting clinician review | مسودہ، معالج کے جائزے کا منتظر | Musawwada, maalij ke jaaize ka muntazir | `doctorReport.draft` |
| 367 | Loading the report… | رپورٹ لوڈ ہو رہی ہے… | Report load ho rahi hai… | `doctorReport.loading` |
| 368 | The report could not be loaded. Check your connection and your doctor sign-in, then try again. | رپورٹ لوڈ نہیں ہو سکی۔ سرور سے اپنا رابطہ اور ڈاکٹر اکاؤنٹ میں سائن اِن ہونے کی حالت چیک کریں، پھر دوبارہ کوشش کریں۔ | Report load nahi ho saki. Server se apna rabta aur doctor account mein sign in hone ki halat check karein, phir dobara koshish karein. | `doctorReport.error` |
| 369 | Region: {{region}} | حصہ: {{region}} | Hissa: {{region}} | `doctorReport.region` |
| 370 | Intake {{id}} | انٹیک {{id}} | Intake number {{id}} | `doctorReport.intake` |
| 371 | Gate result | گیٹ کا نتیجہ | Gate ka nateeja | `doctorReport.gateTitle` |
| 372 | Verdict: {{verdict}} | فیصلہ: {{verdict}} | Faisla: {{verdict}} | `doctorReport.gateVerdict` |
| 373 | Level: {{level}} | درجہ: {{level}} | Darja: {{level}} | `doctorReport.gateLevel` |
| 374 | No gate rules fired. | کوئی گیٹ اصول فعال نہیں ہوا۔ | Koi gate usool faal nahin hua. | `doctorReport.noRules` |
| 375 | Rules that fired | فعال ہونے والے اصول | Faal hone wale usool | `doctorReport.firedRules` |
| 376 | Recorded facts | درج شدہ حقائق | Darj shuda haqaiq | `doctorReport.factsTitle` |
| 377 | Not sure | یقین نہیں | Yaqeen nahin | `doctorReport.notSure` |
| 378 | Muscles that may be involved | ممکنہ طور پر متاثرہ پٹھے | Mumkina taur par mutasira pathay | `doctorReport.narrowingTitle` |
| 379 | From the movements tried. A guide for the doctor, not a diagnosis. | آزمائی گئی حرکات سے۔ ڈاکٹر کے لیے رہنمائی، تشخیص نہیں۔ | Azmai gayi harkaat se. Doctor ke liye rehnumai, tashkhees nahin. | `doctorReport.narrowingHint` |
| 380 | No movement results were available to narrow the muscles. | ممکنہ طور پر متاثرہ پٹھوں کی فہرست مختصر کرنے کے لیے حرکات کے نتائج دستیاب نہیں تھے۔ | Mumkina taur par mutasira pathon ki fehrist mukhtasar karne ke liye harkaat ke nataij dastiyab nahi thay. | `doctorReport.narrowingNone` |
| 381 | These muscles could not be told apart by the movements tested. | آزمائی گئی حرکات سے ان پٹھوں میں فرق نہیں کیا جا سکا۔ | Azmai gayi harkaat se in pathon mein farq nahin kiya ja saka. | `doctorReport.cluster` |
| 382 | From the answers to the fixed muscle questions. No movements were done. A guide for the doctor, not a diagnosis. | پٹھوں کے مقررہ سوالات کے جوابات سے۔ کوئی حرکت نہیں کروائی گئی۔ ڈاکٹر کے لیے رہنمائی، تشخیص نہیں۔ | Pathon ke muqarrar sawalat ke jawabat se. Koi harkat nahin karwai gayi. Doctor ke liye rehnumai, tashkhees nahin. | `doctorReport.narrowingHintQuestions` |
| 383 | No answers to the muscle questions pointed to a muscle. | پٹھوں کے سوالات کے کسی جواب سے کسی پٹھے کی نشاندہی نہیں ہوئی۔ | Pathon ke sawalat ke kisi jawab se kisi pathe ki nishandahi nahin hui. | `doctorReport.narrowingNoneQuestions` |

- [x] Batch 12 checked by Zaid, native Urdu speaker (2026-12-02), from their corrections file `Batches_7-23_Corrections.txt`. Held rows (English wording flagged, no change made): none. Roman Urdu equal to English not applied (kept as is): none.

### Batch 13

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 384 | These muscles could not be told apart by the questions asked. | پوچھے گئے سوالات سے ان پٹھوں میں فرق نہیں کیا جا سکا۔ | Pooche gaye sawalat se in pathon mein farq nahin kiya ja saka. | `doctorReport.clusterQuestions` |
| 385 | Movements not used: {{list}} | استعمال نہ ہونے والی حرکات: {{list}} | Istemal na hone wali harkaat: {{list}} | `doctorReport.movementsNotUsed` |
| 386 | Ranked differential (draft) | درجہ بند ممکنہ وجوہات (مسودہ) | Darja band mumkina wujuhat (musawwada) | `doctorReport.differentialTitle` |
| 387 | For clinician review only. Shown in the order the server ranked them; danger conditions come first. | صرف معالج کے جائزے کے لیے۔ سرور کی ترتیب کے مطابق؛ خطرناک حالتیں پہلے۔ | Sirf maalij ke jaaize ke liye. Server ki tarteeb ke mutabiq; khatarnak halatein pehle. | `doctorReport.differentialHint` |
| 388 | Danger condition | خطرناک حالت | Khatarnak halat | `doctorReport.danger` |
| 389 | Rank {{n}} | درجہ {{n}} | Darja {{n}} | `doctorReport.rank` |
| 390 | Source: {{source}} | ماخذ: {{source}} | Makhaz: {{source}} | `doctorReport.source` |
| 391 | Score {{score}} (doctor only) | اسکور {{score}} (صرف ڈاکٹر کے لیے) | Score {{score}} (sirf doctor ke liye) | `doctorReport.score` |
| 392 | Matched: {{list}} | مطابق: {{list}} | Mutabiq: {{list}} | `doctorReport.matched` |
| 393 | Against: {{list}} | خلاف: {{list}} | Khilaf: {{list}} | `doctorReport.contradicted` |
| 394 | Not sure: {{list}} | یقین نہیں: {{list}} | Yaqeen nahin: {{list}} | `doctorReport.unknown` |
| 395 | Write-up | تحریری خلاصہ | Tehreeri khulasa | `doctorReport.writeUpTitle` |
| 396 | AI-generated, not a diagnosis | AI سے تیار کردہ، تشخیص نہیں | AI se tayyar kardah, tashkhees nahin | `doctorReport.aiLabel` |
| 397 | The write-up is an aid only. It never reorders, adds or removes conditions; the order comes from code. | یہ تحریری خلاصہ صرف رہنمائی کے لیے ہے۔ یہ ممکنہ طبی حالتوں کی ترتیب کبھی نہیں بدلتا، نہ کوئی حالت شامل کرتا ہے اور نہ ہٹاتا ہے۔ ترتیب کوڈ کے ذریعے طے ہوتی ہے۔ | Yeh tehreeri khulasa sirf rehnumai ke liye hai. Yeh mumkina tibbi halaton ki tarteeb kabhi nahi badalta, na koi halat shamil karta hai aur na hatata hai. Tarteeb code ke zariye tay hoti hai. | `doctorReport.writeUpAid` |
| 398 | Reference text | حوالہ جاتی متن | Hawala jaati matn | `doctorReport.evidenceTitle` |
| 399 | Credit: {{line}} | کریڈٹ: {{line}} | Hawala: {{line}} | `doctorReport.credit` |
| 400 | No condition table for this region yet; showing the gate result, facts and narrowing only. | اس حصے کے لیے طبی حالتوں کی جدول ابھی موجود نہیں۔ صرف حفاظتی جانچ کا نتیجہ، حقائق اور ممکنہ طور پر متاثرہ پٹھوں کی مختصر فہرست دکھائی جا رہی ہے۔ | Is hisse ke liye tibbi halaton ki jadwal abhi mojood nahi. Sirf hifazati jaanch ka nateeja, haqaiq aur mumkina taur par mutasira pathon ki mukhtasar fehrist dikhai ja rahi hai. | `doctorReport.noTable` |
| 401 | The gate did not clear this assessment, so no differential, write-up or reference text is shown. | یہ جائزہ حفاظتی جانچ میں کلیئر نہیں ہوا، اس لیے ممکنہ وجوہات، تحریری خلاصہ یا حوالہ جاتی متن نہیں دکھایا جا رہا۔ | Yeh jaiza hifazati jaanch mein clear nahi hua, is liye mumkina wujuhat, tehreeri khulasa ya hawala jaati matn nahi dikhaya ja raha. | `doctorReport.blocked` |
| 402 | The patient's own words | مریض کے اپنے الفاظ | Mareez ke apne alfaz | `doctorReport.wordsTitle` |
| 403 | Machine-generated translation, unverified | مشینی ترجمہ، تصدیق شدہ نہیں | Machine ka tarjuma, tasdeeq shuda nahi | `doctorReport.translationLabel` |
| 404 | Translation unavailable | ترجمہ دستیاب نہیں | Tarjuma dastiyab nahi | `doctorReport.noTranslation` |
| 405 | Phrase screening: universal and area phrases only. It misses many wordings. | جملوں کی جانچ: صرف عمومی اور جسم کے اس حصے سے متعلق جملوں کی جانچ ہوتی ہے۔ یہ بات کہنے کے بہت سے طریقوں کو نہیں پہچان سکتی۔ | Jumlon ki jaanch: sirf aam aur jism ke is hisse se mutaliq jumlon ki jaanch hoti hai. Yeh baat kehne ke bohat se tareeqon ko nahi pehchan sakti. | `doctorReport.coverageRegion` |
| 406 | Universal screening only (chest and breathing phrases). It misses many wordings. | صرف عمومی جانچ (سینے اور سانس سے متعلق جملے)۔ یہ بات کہنے کے بہت سے طریقوں کو نہیں پہچان سکتی۔ | Sirf aam jaanch (seene aur saans se mutaliq jumle). Yeh baat kehne ke bohat se tareeqon ko nahi pehchan sakti. | `doctorReport.coverageUniversal` |
| 407 | Phone check | فون پر کی گئی جانچ | Phone par ki gayi jaanch | `doctorReport.checkPhone` |
| 408 | Server check of the original | اصل تحریر کی سرور پر جانچ | Asal tehreer ki server par jaanch | `doctorReport.checkServer` |
| 409 | Server check of the translation | ترجمے کی سرور پر جانچ | Tarjume ki server par jaanch | `doctorReport.checkTranslation` |
| 410 | {{name}}: ran | {{name}}: ہوئی | {{name}}: hui | `doctorReport.checkRan` |
| 411 | {{name}}: unavailable | {{name}}: دستیاب نہیں | {{name}}: dastiyab nahi | `doctorReport.checkUnavailable` |
| 412 | {{name}}: not needed | {{name}}: ضرورت نہیں | {{name}}: zaroorat nahi | `doctorReport.checkNotNeeded` |
| 413 | Warning phrases matched these questions: {{list}} | خطرے کے جملوں سے مطابقت رکھنے والے سوالات: {{list}} | Khatre ke jumlon se mutabiqat rakhne wale sawalat: {{list}} | `doctorReport.wordHits` |
| 414 | Warning phrases with no fixed question: {{list}} | خطرے کے جملے جن کے لیے کوئی مقررہ سوال نہیں: {{list}} | Khatre ke jumle jin ke liye koi muqarrar sawal nahi: {{list}} | `doctorReport.wordUnmapped` |
| 415 | Found by the server after upload | اپ لوڈ کے بعد سرور نے پایا | Upload ke baad server ne paya | `doctorReport.lateTitle` |
| 416 | {{topic}}: the patient has not answered its question yet | {{topic}}: مریض نے ابھی اس سوال کا جواب نہیں دیا | {{topic}}: mareez ne abhi is sawal ka jawab nahi diya | `doctorReport.lateAwaiting` |
| 417 | {{topic}}: the patient answered its question after it was found | {{topic}}: اس کا پتا چلنے کے بعد مریض نے متعلقہ سوال کا جواب دیا۔ | {{topic}}: Is ka pata chalne ke baad mareez ne mutaliqa sawal ka jawab diya. | `doctorReport.lateTapped` |
| 418 | {{topic}}: there is no fixed question for it | {{topic}}: اس کے لیے کوئی مقررہ سوال نہیں | {{topic}}: is ke liye koi muqarrar sawal nahi | `doctorReport.lateUnmapped` |
| 419 | Details the patient confirmed | تفصیلات جن کی مریض نے تصدیق کی | Tafseelat jin ki mareez ne tasdeeq ki | `doctorReport.fieldsTitle` |
| 420 | Sent cases | بھیجے گئے کیس | Bheje gaye cases | `sentCases.title` |
| 421 | Cases patients sent that had no danger sign when sent. | مریضوں کے بھیجے ہوئے کیس جن میں بھیجتے وقت خطرے کی کوئی علامت نہیں تھی۔ | Mareezon ke bheje hue cases jin mein bhejte waqt khatre ki koi alamat nahin thi. | `sentCases.cardBody` |
| 422 | Sent does not mean the case is safe now. Open the report to see the answers. | بھیجے جانے کا مطلب یہ نہیں کہ کیس اب بھی محفوظ ہے۔ جواب دیکھنے کے لیے رپورٹ کھولیں۔ | Bheje jane ka matlab ye nahin ke case ab bhi mehfooz hai. Jawab dekhne ke liye report kholein. | `sentCases.note` |
| 423 | No case has been sent. | کوئی کیس نہیں بھیجا گیا۔ | Koi case nahin bheja gaya. | `sentCases.empty` |

- [x] Batch 13 checked by Zaid, native Urdu speaker (2026-12-02), from their corrections file `Batches_7-23_Corrections.txt`. Held rows (English wording flagged, no change made): #421. Roman Urdu equal to English not applied (kept as is): #399.

### Batch 14

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 424 | Sent cases could not be loaded from this server. | اس سرور سے بھیجے گئے کیس لوڈ نہیں ہو سکے۔ | Is server se bheje gaye cases load nahin ho sake. | `sentCases.failed` |
| 425 | Not sent | نہیں بھیجا گیا | Nahin bheja gaya | `sentCases.stateNotSent` |
| 426 | Sent, no reply yet | بھیجا گیا، ابھی کوئی جواب نہیں | Bheja gaya, abhi koi jawab nahin | `sentCases.stateSent` |
| 427 | Replied | جواب دے دیا گیا | Jawab de diya gaya | `sentCases.stateReplied` |
| 428 | Danger sign. Answer it in the escalated conversation. | خطرے کی علامت۔ ڈاکٹر کے پاس بھیجی گئی متعلقہ گفتگو میں اس کا جواب دیں۔ | Khatre ki alamat. Doctor ke paas bheji gayi mutaliqa guftagu mein is ka jawab dein. | `sentCases.stateEscalated` |
| 429 | Open the escalated conversation | ڈاکٹر کے پاس بھیجی گئی گفتگو کھولیں | Doctor ke paas bheji gayi guftagu kholein | `sentCases.openThread` |
| 430 | Your one reply to the patient | مریض کے لیے آپ کا ایک جواب | Mareez ke liye aap ka aik jawab | `sentCases.replyLabel` |
| 431 | Send reply | جواب بھیجیں | Jawab bhejein | `sentCases.reply` |
| 432 | This reply cannot be sent to a patient: it may name a drug or a dose, or state a diagnosis. Reword it. | یہ جواب مریض کو نہیں بھیجا جا سکتا: اس میں کسی دوا کا نام، دوا کی مقدار یا کوئی تشخیص بیان کی گئی ہو سکتی ہے۔ اسے دوسرے الفاظ میں لکھیں۔ | Yeh jawab mareez ko nahi bheja ja sakta: is mein kisi dawa ka naam, dawa ki miqdaar ya koi tashkhees bayan ki gayi ho sakti hai. Isay doosre alfaaz mein likhein. | `sentCases.blocked` |
| 433 | This case has already been answered. | اس کیس کا جواب پہلے ہی دیا جا چکا ہے۔ | Is case ka jawab pehle hi diya ja chuka hai. | `sentCases.already` |
| 434 | This case now has a danger sign, so this reply was not sent. | اس کیس میں اب خطرے کی علامت ہے، اس لیے یہ جواب نہیں بھیجا گیا۔ | Is case mein ab khatre ki alamat hai, is liye ye jawab nahin bheja gaya. | `sentCases.escalatedNow` |
| 435 | The reply was not confirmed by the server. Refresh before trying again. | سرور نے جواب کی تصدیق نہیں کی۔ دوبارہ کوشش سے پہلے ریفریش کریں۔ | Server ne jawab ki tasdeeq nahin ki. Dobara koshish se pehle refresh karein. | `sentCases.replyFailed` |

- [x] Batch 14 checked by Zaid, native Urdu speaker (2026-12-02), from their corrections file `Batches_7-23_Corrections.txt`. Held rows (English wording flagged, no change made): none. Roman Urdu equal to English not applied (kept as is): none.

## D. Questions, movements, area and pain-zone labels (data files; repeated text shown once): 329 rows

### Batch 15

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 436 | Front of the shin | ٹانگ کے نچلے حصے کا سامنے والا حصہ | Taang ke nichle hisse ka samne wala hissa | `narrowing_ankle.json movements.heel_walk.painZones.ankle.shin_front.labels` |
| 437 | Front of the ankle | ٹخنے کا اگلا حصہ | Takhnay ka agla hissa | `narrowing_ankle.json movements.heel_walk.painZones.ankle.ankle_front.labels` |
| 438 | Top of the foot | پاؤں کا اوپر والا حصہ | Paaon ka oopar wala hissa | `narrowing_ankle.json movements.heel_walk.painZones.ankle.top_of_foot.labels` |
| 439 | Somewhere else | کہیں اور | Kahin aur | `narrowing_ankle.json movements.heel_walk.painZones.ankle.elsewhere.labels` |
| 440 | Walk on your heels | ایڑیوں کے بل چلیں | Eriyon ke bal chalein | `narrowing_ankle.json movements.heel_walk.name` |
| 441 | Stand beside a wall and hold it. | دیوار کے ساتھ کھڑے ہوں اور دیوار کا سہارا لیں۔ | Deewar ke saath khare hon aur deewar ka sahara lein. | `narrowing_ankle.json movements.heel_walk.startPosition` |
| 442 | Walk a few steps on your heels, holding the wall. | دیوار کا سہارا لیتے ہوئے ایڑیوں کے بل چند قدم چلیں۔ | Deewar ka sahara lete hue eriyon ke bal chand qadam chalein. | `narrowing_ankle.json movements.heel_walk.instruction` |
| 443 | Move only as far as comfortable. Stop if pain is sharp or severe, or if you feel numbness or tingling. Hold a wall or a sturdy chair so you cannot fall. Do not do this if you feel unsteady. | صرف اتنا حرکت کریں جتنا آرام دہ ہو۔ شدید یا تیز درد ہو، یا سن پن یا جھنجھناہٹ محسوس ہو تو رک جائیں۔ دیوار یا مضبوط کرسی کو پکڑیں تاکہ آپ گر نہ سکیں۔ اگر آپ کو ڈگمگاہٹ محسوس ہو تو یہ نہ کریں۔ | Sirf itna hilayein jitna araam deh ho. Tez ya shadeed dard ho, ya sunn pan ya jhunjhunahat mehsoos ho to ruk jayein. Deewar ya mazboot kursi ko pakRein taake aap gir na sakein. Agar aap ko dagmagahat mehsoos ho to yeh na karein. | `narrowing_ankle.json movements.heel_walk.caution` |
| 444 | Back of the calf | پنڈلی کا پچھلا حصہ | Pindli ka pichla hissa | `narrowing_ankle.json movements.standing_calf_raise.painZones.ankle.calf_back.labels` |
| 445 | Back of the heel or Achilles tendon | ایڑی کا پچھلا حصہ یا اکیلیز ٹینڈن | Eri ka pichla hissa ya Achilles tendon | `narrowing_ankle.json movements.standing_calf_raise.painZones.ankle.achilles.labels` |
| 446 | Inside of the ankle | ٹخنے کا اندرونی حصہ | Takhnay ka andaroni hissa | `narrowing_ankle.json movements.standing_calf_raise.painZones.ankle.inner_ankle.labels` |
| 447 | Outside of the ankle | ٹخنے کا بیرونی حصہ | Takhnay ka beroni hissa | `narrowing_ankle.json movements.standing_calf_raise.painZones.ankle.outer_ankle.labels` |
| 448 | Sole of the foot | پاؤں کا تلوا | Paaon ka talwa | `narrowing_ankle.json movements.standing_calf_raise.painZones.ankle.sole_of_foot.labels` |
| 449 | Rise onto your toes, standing | کھڑے ہو کر پنجوں کے بل اوپر اٹھیں | KhaRay ho kar panjon ke bal oopar uthein | `narrowing_ankle.json movements.standing_calf_raise.name` |
| 450 | Stand facing a wall and hold it, with your knees straight. | دیوار کی طرف منہ کر کے کھڑے ہوں، دیوار کا سہارا لیں اور گھٹنے سیدھے رکھیں۔ | Deewar ki taraf munh kar ke khare hon, deewar ka sahara lein aur ghutne seedhe rakhein. | `narrowing_ankle.json movements.standing_calf_raise.startPosition` |
| 451 | Rise up on your toes, then lower slowly. | پنجوں کے بل اوپر اٹھیں، پھر آہستہ سے نیچے آئیں۔ | Panjon ke bal oopar uthein, phir aahista se neeche aayein. | `narrowing_ankle.json movements.standing_calf_raise.instruction` |
| 452 | Move only as far as comfortable. Stop if pain is sharp or severe, or if you feel numbness or tingling. Hold a wall or a sturdy chair so you cannot fall. | صرف اتنا حرکت کریں جتنا آرام دہ ہو۔ شدید یا تیز درد ہو، یا سن پن یا جھنجھناہٹ محسوس ہو تو رک جائیں۔ دیوار یا مضبوط کرسی کو پکڑیں تاکہ آپ گر نہ سکیں۔ | Sirf itna hilayein jitna araam deh ho. Tez ya shadeed dard ho, ya sunn pan ya jhunjhunahat mehsoos ho to ruk jayein. Deewar ya mazboot kursi ko pakRein taake aap gir na sakein. | `narrowing_ankle.json movements.standing_calf_raise.caution` |
| 453 | Lift your heels, seated | بیٹھ کر ایڑیاں اوپر اٹھائیں | Baith kar eriyan oopar uthayein | `narrowing_ankle.json movements.seated_calf_raise.name` |
| 454 | Sit on a chair with your knees bent and your feet flat on the floor. | کرسی پر گھٹنے موڑ کر بیٹھیں اور دونوں پاؤں کے تلوے فرش پر رکھیں۔ | Kursi par ghutne mor kar baithein aur dono paaon ke talwe farsh par rakhein. | `narrowing_ankle.json movements.seated_calf_raise.startPosition` |
| 455 | Lift your heels off the floor, then lower slowly. | ایڑیاں فرش سے اوپر اٹھائیں، پھر آہستہ سے نیچے لائیں۔ | Eriyan farsh se oopar uthayein, phir aahista se neeche layein. | `narrowing_ankle.json movements.seated_calf_raise.instruction` |
| 456 | Move only as far as comfortable. Stop if pain is sharp or severe, or if you feel numbness or tingling. | صرف اتنی حرکت کریں جتنی آپ کے لیے آرام دہ ہو۔ تیز یا شدید درد ہو، یا سن پن یا جھنجھناہٹ محسوس ہو تو فوراً رک جائیں۔ | Sirf itni harkat karein jitni aap ke liye araam deh ho. Tez ya shadeed dard ho, ya sunn pan ya jhunjhunahat mehsoos ho to foran ruk jayein. | `narrowing_ankle.json movements.seated_calf_raise.caution` |
| 457 | Outer side of the lower leg | ٹانگ کے نچلے حصے کی باہر کی طرف | Tang ke nichlay hissay ki bahar ki taraf | `narrowing_ankle.json movements.sole_out_against_hand.painZones.ankle.outer_lower_leg.labels` |
| 458 | Outer edge of the foot | پاؤں کا باہر والا کنارہ | Paaon ka bahar wala kinara | `narrowing_ankle.json movements.sole_out_against_hand.painZones.ankle.outer_foot.labels` |
| 459 | Turn your foot outward | پاؤں کو باہر کی طرف موڑیں | Paaon ko bahar ki taraf moRein | `narrowing_ankle.json movements.sole_out_against_hand.name` |
| 460 | Sit on a chair with your hand on the outer side of your foot. | کرسی پر بیٹھیں اور اپنا ہاتھ پاؤں کے بیرونی حصے پر رکھیں۔ | Kursi par baithein aur apna haath paaon ke baironi hisse par rakhein. | `narrowing_ankle.json movements.sole_out_against_hand.startPosition` |
| 461 | Turn the sole of your foot outward against gentle pressure from your hand. | ہاتھ کے ہلکے دباؤ کے مقابل پاؤں کے تلوے کو باہر کی طرف موڑیں۔ | Haath ke halkay dabao ke muqabil paaon ke talway ko bahar ki taraf moRein. | `narrowing_ankle.json movements.sole_out_against_hand.instruction` |
| 462 | Inner side of the lower leg | ٹانگ کے نچلے حصے کی اندر کی طرف | Tang ke nichlay hissay ki andar ki taraf | `narrowing_ankle.json movements.sole_in_against_hand.painZones.ankle.inner_lower_leg.labels` |
| 463 | Arch of the foot | پاؤں کی محراب | Paaon ki mehraab | `narrowing_ankle.json movements.sole_in_against_hand.painZones.ankle.arch_of_foot.labels` |
| 464 | Turn your foot inward | پاؤں کو اندر کی طرف موڑیں | Paaon ko andar ki taraf moRein | `narrowing_ankle.json movements.sole_in_against_hand.name` |
| 465 | Sit on a chair with your hand on the inner side of your foot. | کرسی پر بیٹھیں اور اپنا ہاتھ پاؤں کے اندرونی حصے پر رکھیں۔ | Kursi par baithein aur apna haath paaon ke andarooni hisse par rakhein. | `narrowing_ankle.json movements.sole_in_against_hand.startPosition` |
| 466 | Turn the sole of your foot inward against gentle pressure from your hand. | ہاتھ کے ہلکے دباؤ کے مقابل پاؤں کے تلوے کو اندر کی طرف موڑیں۔ | Haath ke halkay dabao ke muqabil paaon ke talway ko andar ki taraf moRein. | `narrowing_ankle.json movements.sole_in_against_hand.instruction` |
| 467 | Underside of the toes | پاؤں کی انگلیوں کا نچلا حصہ | Paaon ki ungliyon ka nichla hissa | `narrowing_ankle.json movements.toe_curl.painZones.ankle.toes_underside.labels` |
| 468 | Curl your toes | پاؤں کی انگلیاں موڑیں | Paaon ki ungliyan moRein | `narrowing_ankle.json movements.toe_curl.name` |
| 469 | Sit on a chair with your foot flat on the floor. | کرسی پر بیٹھیں اور پاؤں کا تلوا فرش پر رکھیں۔ | Kursi par baithein aur paaon ka talwa farsh par rakhein. | `narrowing_ankle.json movements.toe_curl.startPosition` |
| 470 | Curl your toes down against the floor, then lift them up. | پاؤں کی انگلیوں کو نیچے کی طرف موڑ کر فرش پر دبائیں، پھر انہیں اوپر اٹھائیں۔ | Paaon ki ungliyon ko neeche ki taraf mor kar farsh par dabayein, phir unhein oopar uthayein. | `narrowing_ankle.json movements.toe_curl.instruction` |
| 471 | Is the pain mostly in the middle of the front of your tummy, either side of the belly button? | کیا درد زیادہ تر پیٹ کے سامنے والے درمیانی حصے میں، ناف کے کسی بھی طرف ہے؟ | Kya dard zyada tar pait ke samne wale darmiyani hisse mein, naaf ke kisi bhi taraf hai? | `narrowing_bank_abdomen.json questions.Q_AB_CENTRE.text` |
| 472 | Where the pain sits matches the muscles in that area. | درد کی جگہ اس حصے کے پٹھوں سے ملتی ہے۔ | Dard ki jagah us hisse ke patthon se milti hai. | `narrowing_bank_abdomen.json questions.Q_AB_CENTRE.why` |
| 473 | Is the pain mostly at the side of your waist? | کیا درد زیادہ تر کمر کے ایک طرف ہے؟ | Kya dard zyada tar kamar ke aik taraf hai? | `narrowing_bank_abdomen.json questions.Q_AB_SIDE.text` |
| 474 | Is the pain mostly low down, just above the pubic bone? | کیا درد زیادہ تر نیچے، زیر ناف ہڈی کے بالکل اوپر ہے؟ | Kya dard zyada tar neeche, zer-e-naaf haddi ke bilkul upar hai? | `narrowing_bank_abdomen.json questions.Q_AB_LOW.text` |
| 475 | Have you noticed pain when you sit up from lying down, for example getting out of bed? | کیا آپ نے محسوس کیا ہے کہ لیٹنے کے بعد اٹھ کر بیٹھتے وقت، مثلاً بستر سے اٹھتے ہوئے، درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke letne ke baad uth kar baithte waqt, masalan bistar se uthte hue, dard hota hai? | `narrowing_bank_abdomen.json questions.Q_AB_SITUP.text` |

- [x] Batch 15 checked by Zaid, native Urdu speaker (2026-12-02), from their corrections file `Batches_7-23_Corrections.txt`. Held rows (English wording flagged, no change made): #452, #443. Roman Urdu equal to English not applied (kept as is): none.

### Batch 16

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 476 | Pain with this movement matches the muscles that do it. | اس حرکت کے دوران ہونے والا درد ان پٹھوں سے مطابقت رکھتا ہے جو یہ حرکت کرتے ہیں۔ | Is harkat ke dauran hone wala dard un pathon se mutabiqat rakhta hai jo yeh harkat karte hain. | `narrowing_bank_abdomen.json questions.Q_AB_SITUP.why` |
| 477 | Have you noticed pain when you turn your upper body, for example when looking behind you? | کیا آپ نے محسوس کیا ہے کہ جسم کے اوپری حصے کو موڑنے پر، مثلاً پیچھے دیکھتے وقت، درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke jism ke upri hisse ko morne par, masalan peeche dekhte waqt, dard hota hai? | `narrowing_bank_abdomen.json questions.Q_AB_TWIST.text` |
| 478 | Have you noticed pain when you bend sideways, for example when picking something up from beside you? | کیا آپ نے محسوس کیا ہے کہ ایک طرف جھکنے پر، مثلاً اپنے پاس سے کوئی چیز اٹھاتے وقت، درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke aik taraf jhukne par, masalan apne paas se koi cheez uthate waqt, dard hota hai? | `narrowing_bank_abdomen.json questions.Q_AB_SIDE_BEND.text` |
| 479 | Have you noticed pain when you cough or laugh hard? | کیا آپ نے محسوس کیا ہے کہ زور سے کھانسنے یا ہنسنے پر درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke zor se khansne ya hansne par dard hota hai? | `narrowing_bank_abdomen.json questions.Q_AB_BREATH.text` |
| 480 | Does it hurt when you strain to poo or pass urine? | کیا پاخانہ کرنے یا پیشاب کرنے کے لیے زور لگانے پر درد ہوتا ہے؟ | Kya pakhana karne ya peshab karne ke liye zor lagane par dard hota hai? | `narrowing_bank_abdomen.json questions.Q_AB_STRAIN.text` |
| 481 | Have you noticed pain when you tighten your tummy, for example when doing up tight trousers? | کیا آپ نے محسوس کیا ہے کہ پیٹ کے پٹھوں کو کسنے پر، مثلاً تنگ پتلون بند کرتے وقت، درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke pait ke pathon ko kasne par, masalan tang patloon band karte waqt, dard hota hai? | `narrowing_bank_abdomen.json questions.Q_AB_DRAW_IN.text` |
| 482 | Is the pain mostly at the front of the ankle or shin? | کیا درد زیادہ تر ٹخنے کے سامنے یا پنڈلی کی ہڈی پر ہے؟ | Kya dard zyada tar takhne ke samne ya pindli ki haddi par hai? | `narrowing_bank_ankle.json questions.Q_AN_FRONT.text` |
| 483 | Is the pain mostly on the inner side of the ankle? | کیا درد زیادہ تر ٹخنے کی اندرونی طرف ہے؟ | Kya dard zyada tar takhne ki andaruni taraf hai? | `narrowing_bank_ankle.json questions.Q_AN_INNER.text` |
| 484 | Is the pain mostly on the outer side of the ankle? | کیا درد زیادہ تر ٹخنے کی بیرونی طرف ہے؟ | Kya dard zyada tar takhne ki beruni taraf hai? | `narrowing_bank_ankle.json questions.Q_AN_OUTER.text` |
| 485 | Is the pain mostly at the back of the ankle or in the calf? | کیا درد زیادہ تر ٹخنے کے پیچھے یا پنڈلی میں ہے؟ | Kya dard zyada tar takhne ke peeche ya pindli mein hai? | `narrowing_bank_ankle.json questions.Q_AN_BACK.text` |
| 486 | Does it hurt when you lift the front of your foot up, as when walking on your heels? | کیا پاؤں کا اگلا حصہ اوپر اٹھانے پر، جیسے ایڑیوں پر چلتے وقت، درد ہوتا ہے؟ | Kya paon ka agla hissa upar uthane par, jaise erion par chalte waqt, dard hota hai? | `narrowing_bank_ankle.json questions.Q_AN_HEELS.text` |
| 487 | Does it hurt when you rise up on your toes? | کیا پنجوں کے بل اوپر اٹھنے پر درد ہوتا ہے؟ | Kya panjon ke bal upar uthne par dard hota hai? | `narrowing_bank_ankle.json questions.Q_AN_TIPTOE.text` |
| 488 | Does rising on your toes hurt more with your knee straight than with your knee bent? | کیا پنجوں کے بل اٹھتے وقت گھٹنا سیدھا رکھنے سے، گھٹنا موڑ کر رکھنے کے مقابلے میں زیادہ درد ہوتا ہے؟ | Kya panjon ke bal uthte waqt ghutna seedha rakhne se, ghutna mor kar rakhne ke muqable mein zyada dard hota hai? | `narrowing_bank_ankle.json questions.Q_AN_KNEE_STRAIGHT.text` |
| 489 | Does it hurt when you turn the sole of your foot outward? | کیا پاؤں کے تلوے کو باہر کی طرف موڑنے پر درد ہوتا ہے؟ | Kya paon ke talwe ko bahar ki taraf morne par dard hota hai? | `narrowing_bank_ankle.json questions.Q_AN_SOLE_OUT.text` |
| 490 | Does it hurt when you turn the sole of your foot inward? | کیا پاؤں کے تلوے کو اندر کی طرف موڑنے پر درد ہوتا ہے؟ | Kya paon ke talwe ko andar ki taraf morne par dard hota hai? | `narrowing_bank_ankle.json questions.Q_AN_SOLE_IN.text` |
| 491 | Does it hurt when you lift your big toe up? | کیا پاؤں کا انگوٹھا اوپر اٹھانے پر درد ہوتا ہے؟ | Kya paon ka angootha upar uthane par dard hota hai? | `narrowing_bank_ankle.json questions.Q_AN_BIG_TOE_UP.text` |
| 492 | Does it hurt when you lift your other toes up? | کیا پاؤں کی باقی انگلیاں اوپر اٹھانے پر درد ہوتا ہے؟ | Kya paon ki baqi ungliyan upar uthane par dard hota hai? | `narrowing_bank_ankle.json questions.Q_AN_TOES_UP.text` |
| 493 | Does it hurt when you curl your toes down? | کیا پاؤں کی انگلیاں نیچے کی طرف موڑنے پر درد ہوتا ہے؟ | Kya paon ki ungliyan neeche ki taraf morne par dard hota hai? | `narrowing_bank_ankle.json questions.Q_AN_TOES_CURL.text` |
| 494 | Is the pain mostly in the fleshy back of your calf? | کیا درد زیادہ تر پنڈلی کے گوشت والے پچھلے حصے میں ہے؟ | Kya dard zyada tar pindli ke gosht wale pichhle hisse mein hai? | `narrowing_bank_calf.json questions.Q_CF_BACK.text` |
| 495 | Does the pain feel deep inside the calf rather than just under the skin? | کیا درد جلد کے بالکل نیچے محسوس ہونے کے بجائے پنڈلی کے اندر گہرائی میں محسوس ہوتا ہے؟ | Kya dard jild ke bilkul neeche mehsoos hone ke bajaye pindli ke andar gehrai mein mehsoos hota hai? | `narrowing_bank_calf.json questions.Q_CF_DEEP.text` |
| 496 | Is the pain mostly on the inner side of your lower leg? | کیا درد زیادہ تر نچلی ٹانگ کی اندرونی طرف ہے؟ | Kya dard zyada tar nichli taang ki andaruni taraf hai? | `narrowing_bank_calf.json questions.Q_CF_INNER.text` |
| 497 | Is the pain mostly on the outer side of your lower leg? | کیا درد زیادہ تر نچلی ٹانگ کی بیرونی طرف ہے؟ | Kya dard zyada tar nichli taang ki beruni taraf hai? | `narrowing_bank_calf.json questions.Q_CF_OUTER.text` |
| 498 | Is the pain mostly just behind the knee? | کیا درد زیادہ تر بالکل گھٹنے کے پیچھے ہے؟ | Kya dard zyada tar bilkul ghutne ke peeche hai? | `narrowing_bank_calf.json questions.Q_CF_KNEE.text` |
| 499 | With your knee bent, does it hurt behind the knee when you turn your lower leg? | گھٹنا موڑ کر رکھنے کی حالت میں، کیا ٹانگ کے نچلے حصے کو گھمانے پر گھٹنے کے پیچھے درد ہوتا ہے؟ | Ghutna mor kar rakhne ki halat mein, kya taang ke nichle hisse ko ghumane par ghutne ke peeche dard hota hai? | `narrowing_bank_calf.json questions.Q_CF_KNEE_TWIST.text` |
| 500 | Is the pain mostly at the front of the chest, near the breastbone or collarbone? | کیا درد زیادہ تر سینے کے سامنے، سینے کی ہڈی یا ہنسلی کی ہڈی کے قریب ہے؟ | Kya dard zyada tar seene ke samne, seene ki haddi ya hansli ki haddi ke qareeb hai? | `narrowing_bank_chest.json questions.Q_CH_FRONT.text` |
| 501 | Is the pain mostly on the side of the chest, under the arm? | کیا درد زیادہ تر سینے کے کنارے، بازو کے نیچے ہے؟ | Kya dard zyada tar seene ke kinare, bazu ke neeche hai? | `narrowing_bank_chest.json questions.Q_CH_SIDE.text` |
| 502 | Is the pain a sharp line between two ribs? | کیا دو پسلیوں کے درمیان ایک لکیر کی شکل میں تیز درد محسوس ہوتا ہے؟ | Kya do pasliyon ke darmiyan aik lakeer ki shakal mein tez dard mehsoos hota hai? | `narrowing_bank_chest.json questions.Q_CH_RIBS.text` |
| 503 | Have you noticed that the pain gets worse when you breathe in deeply? | کیا آپ نے محسوس کیا ہے کہ گہری سانس لینے پر درد بڑھ جاتا ہے؟ | Kya aap ne mehsoos kiya hai ke gehri saans lene par dard barh jata hai? | `narrowing_bank_chest.json questions.Q_CH_BREATHE_IN.text` |
| 504 | Have you noticed that the pain gets worse when you breathe out forcefully, such as when you sigh or laugh? | کیا آپ نے محسوس کیا ہے کہ زور سے سانس باہر نکالنے پر، جیسے آہ بھرتے یا ہنستے وقت، درد بڑھ جاتا ہے؟ | Kya aap ne mehsoos kiya hai ke zor se saans bahar nikalne par, jaise aah bharte ya hanste waqt, dard barh jata hai? | `narrowing_bank_chest.json questions.Q_CH_BREATHE_OUT.text` |
| 505 | Have you noticed that the pain gets worse when you cough or sneeze? | کیا آپ نے محسوس کیا ہے کہ کھانسنے یا چھینکنے پر درد بڑھ جاتا ہے؟ | Kya aap ne mehsoos kiya hai ke khansne ya chheenkne par dard barh jata hai? | `narrowing_bank_chest.json questions.Q_CH_COUGH.text` |
| 506 | Have you noticed that the pain gets worse when you hold your breath, for example when lifting something heavy? | کیا آپ نے محسوس کیا ہے کہ سانس روکنے پر، مثلاً کوئی بھاری چیز اٹھاتے وقت، درد بڑھ جاتا ہے؟ | Kya aap ne mehsoos kiya hai ke saans rokne par, masalan koi bhari cheez uthate waqt, dard barh jata hai? | `narrowing_bank_chest.json questions.Q_CH_HOLD.text` |
| 507 | Have you noticed pain when you hug someone or reach across your body? | کیا آپ نے محسوس کیا ہے کہ کسی کو گلے لگاتے وقت یا ہاتھ کو جسم کے سامنے سے دوسری طرف بڑھاتے وقت درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke kisi ko gale lagate waqt ya haath ko jism ke samne se doosri taraf barhate waqt dard hota hai? | `narrowing_bank_chest.json questions.Q_CH_HUG.text` |
| 508 | Have you noticed pain when you push or throw something, for example when opening a heavy door? | کیا آپ نے محسوس کیا ہے کہ کوئی چیز دھکیلتے یا پھینکتے وقت، مثلاً بھاری دروازہ کھولتے وقت، درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke koi cheez dhakelte ya phenkte waqt, masalan bhari darwaza kholte waqt, dard hota hai? | `narrowing_bank_chest.json questions.Q_CH_PUSH.text` |
| 509 | Have you noticed pain when you push yourself up from a chair with your arms? | کیا آپ نے محسوس کیا ہے کہ بازوؤں کے سہارے کرسی سے اٹھتے وقت درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke bazuon ke sahare kursi se uthte waqt dard hota hai? | `narrowing_bank_chest.json questions.Q_CH_DOWN.text` |
| 510 | Is the pain mostly on the outer side of the elbow? | کیا درد زیادہ تر کہنی کی بیرونی طرف ہے؟ | Kya dard zyada tar kohni ki beruni taraf hai? | `narrowing_bank_elbow.json questions.Q_EL_OUTER.text` |
| 511 | Is the pain mostly on the inner side of the elbow? | کیا درد زیادہ تر کہنی کی اندرونی طرف ہے؟ | Kya dard zyada tar kohni ki andaruni taraf hai? | `narrowing_bank_elbow.json questions.Q_EL_INNER.text` |
| 512 | Is the pain mostly at the back of the elbow, on the point of the elbow? | کیا درد زیادہ تر کہنی کے پیچھے، کہنی کی نوک پر ہے؟ | Kya dard zyada tar kohni ke peeche, kohni ki nok par hai? | `narrowing_bank_elbow.json questions.Q_EL_BACK.text` |
| 513 | Is the pain mostly at the front of the elbow, in the crease? | کیا درد زیادہ تر کہنی کے سامنے، جہاں بازو موڑنے سے لکیر بنتی ہے، وہاں ہوتا ہے؟ | Kya dard zyada tar kohni ke samne, jahan bazu morne se lakeer banti hai, wahan hota hai? | `narrowing_bank_elbow.json questions.Q_EL_FRONT.text` |
| 514 | Does it hurt when you bend your elbow against a weight, as in a biceps curl? | کیا وزن اٹھاتے ہوئے کہنی موڑنے پر، جیسے بائسپس کرل کی ورزش میں، درد ہوتا ہے؟ | Kya wazan uthate hue kohni morne par, jaise biceps curl ki exercise mein, dard hota hai? | `narrowing_bank_elbow.json questions.Q_EL_CURL.text` |
| 515 | Does it hurt when you straighten your elbow hard, as when punching? | کیا کہنی کو زور سے سیدھا کرنے پر، جیسے مکا مارتے وقت، درد ہوتا ہے؟ | Kya kohni ko zor se seedha karne par, jaise makka marte waqt, dard hota hai? | `narrowing_bank_elbow.json questions.Q_EL_PUNCH.text` |

- [x] Batch 16 checked by Zaid, native Urdu speaker (2026-12-02), from their corrections file `Batches_7-23_Corrections.txt`. Held rows (English wording flagged, no change made): none. Roman Urdu equal to English not applied (kept as is): none.

### Batch 17

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 516 | Does it hurt when you turn your hand palm-down against resistance? | کیا رکاوٹ کے خلاف ہتھیلی کو نیچے کی طرف موڑنے پر درد ہوتا ہے؟ | Kya rukawat ke khilaf hatheli ko neeche ki taraf morne par dard hota hai? | `narrowing_bank_elbow.json questions.Q_EL_PALM_DOWN.text` |
| 517 | Does it hurt when you turn your hand palm-up against resistance, as when using a screwdriver? | کیا رکاوٹ کے خلاف ہتھیلی کو اوپر کی طرف موڑنے پر، جیسے سکریو ڈرائیور استعمال کرتے وقت، درد ہوتا ہے؟ | Kya rukawat ke khilaf hatheli ko upar ki taraf morne par, jaise screwdriver istemal karte waqt, dard hota hai? | `narrowing_bank_elbow.json questions.Q_EL_PALM_UP.text` |
| 518 | Does it hurt when you lift your hand up at the wrist, back toward your forearm, against resistance? | کیا مزاحمت کے خلاف ہاتھ کو کلائی سے اوپر، بازو کے نچلے حصے کی طرف موڑنے پر درد ہوتا ہے؟ | Kya muzahamat ke khilaf haath ko kalai se oopar, bazu ke nichle hisse ki taraf morne par dard hota hai? | `narrowing_bank_elbow.json questions.Q_EL_WRIST_BACK.text` |
| 519 | Does it hurt when you bend your wrist toward your palm against resistance? | کیا رکاوٹ کے خلاف کلائی کو ہتھیلی کی طرف موڑنے پر درد ہوتا ہے؟ | Kya rukawat ke khilaf kalai ko hatheli ki taraf morne par dard hota hai? | `narrowing_bank_elbow.json questions.Q_EL_WRIST_FWD.text` |
| 520 | Does it hurt when you grip something tightly, such as lifting a full kettle? | کیا کسی چیز کو مضبوطی سے پکڑنے پر، جیسے بھری ہوئی کیتلی اٹھاتے وقت، درد ہوتا ہے؟ | Kya kisi cheez ko mazbooti se pakadne par, jaise bhari hui kettle uthate waqt, dard hota hai? | `narrowing_bank_elbow.json questions.Q_EL_GRIP.text` |
| 521 | Does it hurt when you open your fingers wide, or straighten them against resistance? | کیا انگلیوں کو پوری طرح پھیلانے یا مزاحمت کے خلاف سیدھا کرنے پر درد ہوتا ہے؟ | Kya ungliyon ko poori tarah phailane ya muzahamat ke khilaf seedha karne par dard hota hai? | `narrowing_bank_elbow.json questions.Q_EL_FINGERS_UP.text` |
| 522 | Is the pain mostly on the palm side (the front) of your forearm? | کیا درد زیادہ تر کہنی اور کلائی کے درمیان بازو کے ہتھیلی والے حصے میں ہے؟ | Kya dard zyada tar kohni aur kalai ke darmiyan bazu ke hatheli wale hisse mein hai? | `narrowing_bank_forearm.json questions.Q_FA_FRONT.text` |
| 523 | Is the pain mostly on the back of your forearm? | کیا درد زیادہ تر کہنی اور کلائی کے درمیان بازو کے پچھلے حصے میں ہے؟ | Kya dard zyada tar kohni aur kalai ke darmiyan bazu ke pichhle hisse mein hai? | `narrowing_bank_forearm.json questions.Q_FA_BACK.text` |
| 524 | Is the pain mostly on the thumb side (outer side) of your forearm, near the elbow? | کیا درد زیادہ تر بازو کے نچلے حصے میں، کہنی کے قریب انگوٹھے والی بیرونی طرف ہے؟ | Kya dard zyada tar bazu ke nichle hisse mein, kohni ke qareeb angoothe wali baironi taraf hai? | `narrowing_bank_forearm.json questions.Q_FA_OUTER.text` |
| 525 | Is the pain mostly on the little-finger side (inner side) of your forearm? | کیا درد زیادہ تر بازو کے نچلے حصے میں چھوٹی انگلی والی اندرونی طرف ہے؟ | Kya dard zyada tar bazu ke nichle hisse mein chhoti ungli wali andarooni taraf hai? | `narrowing_bank_forearm.json questions.Q_FA_INNER.text` |
| 526 | Does it hurt when you make a tight fist? | کیا مٹھی کو زور سے بند کرنے پر درد ہوتا ہے؟ | Kya mutthi ko zor se band karne par dard hota hai? | `narrowing_bank_forearm.json questions.Q_FA_FIST.text` |
| 527 | Does it hurt when you open your fingers wide or straighten them? | کیا انگلیوں کو پوری طرح پھیلانے یا سیدھا کرنے پر درد ہوتا ہے؟ | Kya ungliyon ko poori tarah phailane ya seedha karne par dard hota hai? | `narrowing_bank_forearm.json questions.Q_FA_OPEN.text` |
| 528 | Does it hurt when you straighten only your little finger or your index finger on its own? | کیا صرف چھوٹی انگلی یا شہادت کی انگلی کو اکیلے سیدھا کرنے پر درد ہوتا ہے؟ | Kya sirf chhoti ungli ya shahadat ki ungli ko akele seedha karne par dard hota hai? | `narrowing_bank_forearm.json questions.Q_FA_SOLO.text` |
| 529 | Does it hurt when you bend the tip of your thumb, or straighten your thumb? | کیا انگوٹھے کی نوک کو موڑنے یا انگوٹھے کو سیدھا کرنے پر درد ہوتا ہے؟ | Kya angoothe ki nok ko morne ya angoothe ko seedha karne par dard hota hai? | `narrowing_bank_forearm.json questions.Q_FA_THUMB.text` |
| 530 | Is the pain mostly in the cheek or at the angle of your jaw? | کیا درد زیادہ تر گال میں یا جبڑے کے کونے میں ہے؟ | Kya dard zyada tar gaal mein ya jabre ke kone mein hai? | `narrowing_bank_head.json questions.Q_HJ_CHEEK.text` |
| 531 | Is the pain mostly at your temple, at the side of your head? | کیا درد زیادہ تر کنپٹی میں، سر کے کنارے پر ہے؟ | Kya dard zyada tar kanpati mein, sar ke kinare par hai? | `narrowing_bank_head.json questions.Q_HJ_TEMPLE.text` |
| 532 | Is the pain mostly under your chin or jaw, or in the floor of your mouth? | کیا درد زیادہ تر ٹھوڑی یا جبڑے کے نیچے، یا منہ کے اندر زبان کے نیچے والے حصے میں ہے؟ | Kya dard zyada tar thori ya jabre ke neeche, ya munh ke andar zaban ke neeche wale hisse mein hai? | `narrowing_bank_head.json questions.Q_HJ_UNDER.text` |
| 533 | Is the pain mostly in your forehead or around your eyebrows or eyes? | کیا درد زیادہ تر ماتھے میں یا بھنوؤں یا آنکھوں کے گرد ہے؟ | Kya dard zyada tar mathe mein ya bhanwon ya aankhon ke gird hai? | `narrowing_bank_head.json questions.Q_HJ_FOREHEAD.text` |
| 534 | Is the pain mostly at the back of your head? | کیا درد زیادہ تر سر کے پچھلے حصے میں ہے؟ | Kya dard zyada tar sar ke pichhle hisse mein hai? | `narrowing_bank_head.json questions.Q_HJ_BACK.text` |
| 535 | Have you noticed pain when you chew hard food? | کیا آپ نے محسوس کیا ہے کہ سخت کھانا چبانے پر درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke sakht khana chabane par dard hota hai? | `narrowing_bank_head.json questions.Q_HJ_CLENCH.text` |
| 536 | Have you noticed pain when you open your mouth wide, for example when yawning? | کیا آپ نے محسوس کیا ہے کہ منہ پوری طرح کھولنے پر، مثلاً جمائی لیتے وقت، درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke munh poori tarah kholne par, masalan jamai lete waqt, dard hota hai? | `narrowing_bank_head.json questions.Q_HJ_OPEN.text` |
| 537 | Have you noticed pain when your jaw moves from side to side while you chew? | کیا آپ نے محسوس کیا ہے کہ چباتے وقت جبڑا ایک طرف سے دوسری طرف ہلنے پر درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke chabate waqt jabra aik taraf se doosri taraf hilne par dard hota hai? | `narrowing_bank_head.json questions.Q_HJ_SIDE.text` |
| 538 | Does it hurt when you swallow? | کیا نگلنے پر درد ہوتا ہے؟ | Kya nigalne par dard hota hai? | `narrowing_bank_head.json questions.Q_HJ_SWALLOW.text` |
| 539 | Have you noticed pain when you move your tongue while speaking or eating? | کیا آپ نے محسوس کیا ہے کہ بولتے یا کھاتے وقت زبان ہلانے پر درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke bolte ya khate waqt zaban hilane par dard hota hai? | `narrowing_bank_head.json questions.Q_HJ_TONGUE.text` |
| 540 | Have you noticed pain when you raise your eyebrows, for example when you are surprised? | کیا آپ نے محسوس کیا ہے کہ بھنویں اوپر اٹھانے پر، مثلاً حیرت کے وقت، درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke bhanwen upar uthane par, masalan herat ke waqt, dard hota hai? | `narrowing_bank_head.json questions.Q_HJ_RAISE.text` |
| 541 | Have you noticed pain when you frown, for example when concentrating? | کیا آپ نے محسوس کیا ہے کہ ماتھے پر بل ڈالنے پر، مثلاً توجہ دیتے وقت، درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke mathe par bal dalne par, masalan tawajjoh dete waqt, dard hota hai? | `narrowing_bank_head.json questions.Q_HJ_FROWN.text` |
| 542 | Is the pain mostly in the groin or at the front of the hip? | کیا درد زیادہ تر ران کی جڑ یا کولہے کے سامنے ہے؟ | Kya dard zyada tar raan ki jad ya koolhe ke samne hai? | `narrowing_bank_hip.json questions.Q_HP_GROIN.text` |
| 543 | Is the pain mostly on the inner side of the thigh? | کیا درد زیادہ تر ران کی اندرونی طرف ہے؟ | Kya dard zyada tar raan ki andaruni taraf hai? | `narrowing_bank_hip.json questions.Q_HP_INNER.text` |
| 544 | Is the pain mostly in the buttock? | کیا درد زیادہ تر سرین میں ہے؟ | Kya dard zyada tar surin mein hai? | `narrowing_bank_hip.json questions.Q_HP_BUTTOCK.text` |
| 545 | Is the pain mostly on the outer side of the hip? | کیا درد زیادہ تر کولہے کی بیرونی طرف ہے؟ | Kya dard zyada tar koolhe ki beruni taraf hai? | `narrowing_bank_hip.json questions.Q_HP_OUTER.text` |
| 546 | Does it hurt when you lift your knee up toward your chest? | کیا گھٹنے کو سینے کی طرف اوپر اٹھانے پر درد ہوتا ہے؟ | Kya ghutne ko seene ki taraf upar uthane par dard hota hai? | `narrowing_bank_hip.json questions.Q_HP_KNEE_UP.text` |
| 547 | Does it hurt when you push your leg backward, as when climbing stairs? | کیا ٹانگ کو پیچھے دھکیلنے پر، جیسے سیڑھیاں چڑھتے وقت، درد ہوتا ہے؟ | Kya taang ko peeche dhakelne par, jaise seedhiyan chadhte waqt, dard hota hai? | `narrowing_bank_hip.json questions.Q_HP_LEG_BACK.text` |
| 548 | Does it hurt when you lift your leg out to the side? | کیا ٹانگ کو ایک طرف اٹھانے پر درد ہوتا ہے؟ | Kya taang ko aik taraf uthane par dard hota hai? | `narrowing_bank_hip.json questions.Q_HP_LEG_OUT.text` |
| 549 | Does it hurt when you squeeze your knees together against resistance? | کیا رکاوٹ کے خلاف گھٹنوں کو آپس میں دبانے پر درد ہوتا ہے؟ | Kya rukawat ke khilaf ghutnon ko aapas mein dabane par dard hota hai? | `narrowing_bank_hip.json questions.Q_HP_SQUEEZE.text` |
| 550 | Does it hurt when you turn your leg outward from the hip? | کیا ٹانگ کو کولہے سے باہر کی طرف موڑنے پر درد ہوتا ہے؟ | Kya taang ko koolhe se bahar ki taraf morne par dard hota hai? | `narrowing_bank_hip.json questions.Q_HP_TURN_OUT.text` |
| 551 | Does it hurt when you turn your leg inward from the hip? | کیا ٹانگ کو کولہے سے اندر کی طرف موڑنے پر درد ہوتا ہے؟ | Kya taang ko koolhe se andar ki taraf morne par dard hota hai? | `narrowing_bank_hip.json questions.Q_HP_TURN_IN.text` |
| 552 | Does it hurt at the front of the thigh when you straighten your knee hard, as when kicking? | کیا گھٹنے کو زور سے سیدھا کرنے پر، جیسے گیند کو کک مارتے وقت، ران کے اگلے حصے میں درد ہوتا ہے؟ | Kya ghutne ko zor se seedha karne par, jaise gend ko kick marte waqt, raan ke agle hisse mein dard hota hai? | `narrowing_bank_hip.json questions.Q_HP_KICK.text` |
| 553 | Does it hurt when you lift your leg up and out, as when getting onto a bike? | کیا ٹانگ کو اوپر اور باہر اٹھانے پر، جیسے سائیکل پر چڑھتے وقت، درد ہوتا ہے؟ | Kya taang ko upar aur bahar uthane par, jaise cycle par chadhte waqt, dard hota hai? | `narrowing_bank_hip.json questions.Q_HP_BIKE.text` |
| 554 | Is the pain mostly at the front of the knee or the front of the thigh? | کیا درد زیادہ تر گھٹنے کے سامنے یا ران کے سامنے ہے؟ | Kya dard zyada tar ghutne ke samne ya raan ke samne hai? | `narrowing_bank_knee.json questions.Q_KN_FRONT.text` |
| 555 | Is the pain mostly behind the knee or at the back of the thigh or calf? | کیا درد زیادہ تر گھٹنے کے پیچھے یا ران یا پنڈلی کے پچھلے حصے میں ہے؟ | Kya dard zyada tar ghutne ke peeche ya raan ya pindli ke pichhle hisse mein hai? | `narrowing_bank_knee.json questions.Q_KN_BACK.text` |

- [x] Batch 17 checked by Zaid, native Urdu speaker (2026-12-02), from their corrections file `Batches_7-23_Corrections.txt`. Held rows (English wording flagged, no change made): none. Roman Urdu equal to English not applied (kept as is): none.

### Batch 18

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 556 | Is the pain mostly on the inner side of the knee? | کیا درد زیادہ تر گھٹنے کی اندرونی طرف ہے؟ | Kya dard zyada tar ghutne ki andaruni taraf hai? | `narrowing_bank_knee.json questions.Q_KN_INNER.text` |
| 557 | Is the pain mostly on the outer side of the knee or thigh? | کیا درد زیادہ تر گھٹنے یا ران کی بیرونی طرف ہے؟ | Kya dard zyada tar ghutne ya raan ki beruni taraf hai? | `narrowing_bank_knee.json questions.Q_KN_OUTER.text` |
| 558 | Does it hurt when you straighten your knee hard, as when kicking a ball? | کیا گھٹنے کو زور سے سیدھا کرنے پر، جیسے گیند کو کک مارتے وقت، درد ہوتا ہے؟ | Kya ghutne ko zor se seedha karne par, jaise gend ko kick marte waqt, dard hota hai? | `narrowing_bank_knee.json questions.Q_KN_KICK.text` |
| 559 | Does it hurt when you stand up from a chair or climb stairs? | کیا کرسی سے اٹھتے ہوئے یا سیڑھیاں چڑھتے ہوئے درد ہوتا ہے؟ | Kya kursi se uthte hue ya seedhiyan chadhte hue dard hota hai? | `narrowing_bank_knee.json questions.Q_KN_CHAIR.text` |
| 560 | Does it hurt when you pull your heel back toward your buttock against resistance? | کیا مزاحمت کے خلاف ایڑی کو پیچھے سرین کی طرف کھینچنے پر درد ہوتا ہے؟ | Kya muzahamat ke khilaf eri ko peeche sureen ki taraf khenchne par dard hota hai? | `narrowing_bank_knee.json questions.Q_KN_HEEL_BACK.text` |
| 561 | Does it hurt at the back of the knee or calf when you rise up on your toes? | کیا پنجوں کے بل اوپر اٹھتے ہوئے گھٹنے کے پیچھے یا پنڈلی میں درد ہوتا ہے؟ | Kya panjon ke bal upar uthte hue ghutne ke peeche ya pindli mein dard hota hai? | `narrowing_bank_knee.json questions.Q_KN_TIPTOE.text` |
| 562 | With your knee bent, does it hurt when you turn your foot and lower leg inward? | گھٹنا مڑا ہونے کی حالت میں، کیا پاؤں اور نچلی ٹانگ کو اندر کی طرف موڑنے پر درد ہوتا ہے؟ | Ghutna mura hone ki halat mein, kya paon aur nichli taang ko andar ki taraf morne par dard hota hai? | `narrowing_bank_knee.json questions.Q_KN_TURN_IN.text` |
| 563 | With your knee bent, does it hurt when you turn your foot and lower leg outward? | گھٹنا مڑا ہونے کی حالت میں، کیا پاؤں اور نچلی ٹانگ کو باہر کی طرف موڑنے پر درد ہوتا ہے؟ | Ghutna mura hone ki halat mein, kya paon aur nichli taang ko bahar ki taraf morne par dard hota hai? | `narrowing_bank_knee.json questions.Q_KN_TURN_OUT.text` |
| 564 | Is the pain mostly close to the middle of your lower back, beside the spine? | کیا درد زیادہ تر کمر کے نچلے حصے کے وسط میں، ریڑھ کی ہڈی کے بالکل ساتھ ہے؟ | Kya dard zyada tar kamar ke nichle hisse ke wast mein, reerh ki haddi ke bilkul saath hai? | `narrowing_bank_lumbar.json questions.Q_LB_CENTRE.text` |
| 565 | Is the pain mostly at the side of your lower back, between the ribs and the hip bone? | کیا درد زیادہ تر کمر کے نچلے حصے کی ایک طرف، پسلیوں اور کولہے کی ہڈی کے درمیان ہے؟ | Kya dard zyada tar kamar ke nichle hisse ki aik taraf, pasliyon aur koolhe ki haddi ke darmiyan hai? | `narrowing_bank_lumbar.json questions.Q_LB_SIDE.text` |
| 566 | Do you also feel pain at the front of the hip or in the groin? | کیا کولہے کے سامنے یا ران کی جڑ میں بھی درد ہوتا ہے؟ | Kya koolhe ke samne ya raan ki jad mein bhi dard hota hai? | `narrowing_bank_lumbar.json questions.Q_LB_GROIN.text` |
| 567 | Does it hurt when you straighten up from bending forward, or arch your back? | کیا آگے جھکنے کے بعد سیدھا ہونے یا کمر کو پیچھے کی طرف موڑنے پر درد ہوتا ہے؟ | Kya aage jhukne ke baad seedha hone ya kamar ko peeche ki taraf morne par dard hota hai? | `narrowing_bank_lumbar.json questions.Q_LB_ARCH.text` |
| 568 | Does it hurt when you bend to the side? | کیا ایک طرف جھکنے پر درد ہوتا ہے؟ | Kya aik taraf jhukne par dard hota hai? | `narrowing_bank_lumbar.json questions.Q_LB_SIDE_BEND.text` |
| 569 | Does it hurt when you push your leg backward, as when climbing stairs or getting up from a squat? | کیا ٹانگ کو پیچھے کی طرف دھکیلنے پر، جیسے سیڑھیاں چڑھتے وقت یا اکڑوں بیٹھنے کے بعد اٹھتے وقت، درد ہوتا ہے؟ | Kya taang ko peeche ki taraf dhakelne par, jaise seedhiyan charhte waqt ya akroon baithne ke baad uthte waqt, dard hota hai? | `narrowing_bank_lumbar.json questions.Q_LB_LEG_BACK.text` |
| 570 | Does it hurt when you turn your leg and foot outward from the hip? | کیا ٹانگ اور پاؤں کو کولہے سے باہر کی طرف موڑنے پر درد ہوتا ہے؟ | Kya taang aur paon ko koolhe se bahar ki taraf morne par dard hota hai? | `narrowing_bank_lumbar.json questions.Q_LB_TURN_OUT.text` |
| 571 | Is the pain mostly at the front or side of your neck? | کیا درد زیادہ تر گردن کے سامنے یا کنارے پر ہے؟ | Kya dard zyada tar gardan ke samne ya kinare par hai? | `narrowing_bank_neck.json questions.Q_NK_FRONT_SIDE.text` |
| 572 | Is the pain mostly at the back of your neck? | کیا درد زیادہ تر گردن کے پیچھے ہے؟ | Kya dard zyada tar gardan ke peeche hai? | `narrowing_bank_neck.json questions.Q_NK_BACK.text` |
| 573 | Does the pain spread along the top of your shoulder? | کیا درد کندھے کے اوپری حصے کے ساتھ ساتھ پھیلتا ہے؟ | Kya dard kandhe ke oopari hisse ke saath saath phailta hai? | `narrowing_bank_neck.json questions.Q_NK_SHOULDER_TOP.text` |
| 574 | Have you noticed pain when you turn your head away from the painful side? | کیا آپ نے محسوس کیا ہے کہ درد والی طرف سے سر کو دوسری طرف موڑنے پر درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke dard wali taraf se sar ko doosri taraf morne par dard hota hai? | `narrowing_bank_neck.json questions.Q_NK_TURN_AWAY.text` |
| 575 | Have you noticed pain when you turn your head toward the painful side? | کیا آپ نے محسوس کیا ہے کہ درد والی طرف سر کو موڑنے پر درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke dard wali taraf sar ko morne par dard hota hai? | `narrowing_bank_neck.json questions.Q_NK_TURN_TOWARD.text` |
| 576 | Have you noticed pain when you look down toward your chest? | کیا آپ نے محسوس کیا ہے کہ سینے کی طرف نیچے دیکھنے پر درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke seene ki taraf neeche dekhne par dard hota hai? | `narrowing_bank_neck.json questions.Q_NK_CHIN_DOWN.text` |
| 577 | Have you noticed pain when you look up at the ceiling? | کیا آپ نے محسوس کیا ہے کہ چھت کی طرف اوپر دیکھنے پر درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke chhat ki taraf upar dekhne par dard hota hai? | `narrowing_bank_neck.json questions.Q_NK_HEAD_BACK.text` |
| 578 | Have you noticed pain when you lift your shoulders, for example when carrying a heavy bag? | کیا آپ نے محسوس کیا ہے کہ کندھے اوپر اٹھانے پر، مثلاً بھاری بیگ اٹھاتے وقت، درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke kandhe upar uthane par, masalan bhari bag uthate waqt, dard hota hai? | `narrowing_bank_neck.json questions.Q_NK_SHRUG.text` |
| 579 | Have you noticed that the neck pain gets worse when you breathe in deeply? | کیا آپ نے محسوس کیا ہے کہ گہری سانس لینے پر گردن کا درد بڑھ جاتا ہے؟ | Kya aap ne mehsoos kiya hai ke gehri saans lene par gardan ka dard barh jata hai? | `narrowing_bank_neck.json questions.Q_NK_DEEP_BREATH.text` |
| 580 | Have you noticed pain when you tilt your head to the side, for example when cradling a phone? | کیا آپ نے محسوس کیا ہے کہ سر کو ایک طرف جھکانے پر، مثلاً فون کو کان اور کندھے کے درمیان پکڑتے وقت، درد ہوتا ہے؟ | Kya aap ne mehsoos kiya hai ke sar ko aik taraf jhukane par, masalan phone ko kaan aur kandhe ke darmiyan pakarte waqt, dard hota hai? | `narrowing_bank_neck.json questions.Q_NK_EAR_SHOULDER.text` |
| 581 | Is it worse when you lift your arm overhead? | کیا بازو سر سے اوپر اٹھانے پر تکلیف بڑھتی ہے؟ | Kya bazu sar se upar uthane par takleef barhti hai? | `narrowing_bank_shoulder.json questions.Q_DQ_OVERHEAD.text` |
| 582 | Pain with lifting overhead matches muscles that raise the arm. | بازو کو سر سے اوپر اٹھانے کے دوران ہونے والا درد بازو اٹھانے والے پٹھوں سے مطابقت رکھتا ہے۔ | Bazu ko sar se oopar uthane ke dauran hone wala dard bazu uthane wale pathon se mutabiqat rakhta hai. | `narrowing_bank_shoulder.json questions.Q_DQ_OVERHEAD.why` |
| 583 | Is it worse when you turn your arm outward? | کیا بازو کو باہر کی طرف گھمانے پر تکلیف بڑھتی ہے؟ | Kya bazu ko bahar ki taraf ghumane par takleef barhti hai? | `narrowing_bank_shoulder.json questions.Q_DQ_ROTATE_OUT.text` |
| 584 | Pain turning the arm outward matches the muscles at the back of the shoulder blade. | بازو کو باہر کی طرف گھمانے پر ہونے والا درد کندھے کے پچھلے حصے کی چپٹی ہڈی کے پیچھے موجود پٹھوں سے مطابقت رکھتا ہے۔ | Bazu ko bahar ki taraf ghumane par hone wala dard kandhe ke pichhle hisse ki chapti haddi ke peeche mojood pathon se mutabiqat rakhta hai. | `narrowing_bank_shoulder.json questions.Q_DQ_ROTATE_OUT.why` |
| 585 | Is it worse when you turn your arm inward? | کیا بازو کو اندر کی طرف گھمانے پر تکلیف بڑھتی ہے؟ | Kya bazu ko andar ki taraf ghumane par takleef barhti hai? | `narrowing_bank_shoulder.json questions.Q_DQ_ROTATE_IN.text` |
| 586 | Pain turning the arm inward matches the muscle at the front of the shoulder blade. | بازو کو اندر کی طرف گھمانے پر ہونے والا درد کندھے کے پچھلے حصے کی چپٹی ہڈی کے سامنے موجود پٹھے سے مطابقت رکھتا ہے۔ | Bazu ko andar ki taraf ghumane par hone wala dard kandhe ke pichhle hisse ki chapti haddi ke samne mojood pathe se mutabiqat rakhta hai. | `narrowing_bank_shoulder.json questions.Q_DQ_ROTATE_IN.why` |
| 587 | Is it worse when you reach forward? | کیا آگے کی طرف ہاتھ بڑھانے پر تکلیف بڑھتی ہے؟ | Kya aage ki taraf haath barhane par takleef barhti hai? | `narrowing_bank_shoulder.json questions.Q_DQ_REACH_FORWARD.text` |
| 588 | Pain reaching forward matches muscles at the front of the shoulder. | آگے ہاتھ بڑھانے پر درد کندھے کے سامنے کے پٹھوں سے ملتا ہے۔ | Aage haath barhane par dard kandhe ke samne ke patthon se milta hai. | `narrowing_bank_shoulder.json questions.Q_DQ_REACH_FORWARD.why` |
| 589 | Does it bother you at night? | کیا درد رات کو آپ کو پریشان کرتا ہے؟ | Kya dard raat ko aap ko pareshan karta hai? | `narrowing_bank_shoulder.json questions.Q_DQ_NIGHT.text` |
| 590 | Night pain often goes with the muscles that hold the shoulder joint. | رات کے وقت ہونے والا درد اکثر کندھے کے جوڑ کو سہارا دینے والے پٹھوں سے متعلق ہوتا ہے۔ | Raat ke waqt hone wala dard aksar kandhe ke jor ko sahara dene wale pathon se mutaliq hota hai. | `narrowing_bank_shoulder.json questions.Q_DQ_NIGHT.why` |
| 591 | Is it worse when you lie on that side? | کیا اس طرف لیٹنے سے تکلیف بڑھتی ہے؟ | Kya is taraf letne se takleef barhti hai? | `narrowing_bank_shoulder.json questions.Q_DQ_LYING_SIDE.text` |
| 592 | Pain lying on the side can go with the muscles on top of the shoulder. | اس طرف لیٹنے پر درد کندھے کے اوپر کے پٹھوں سے مل سکتا ہے۔ | Is taraf letne par dard kandhe ke upar ke patthon se mil sakta hai. | `narrowing_bank_shoulder.json questions.Q_DQ_LYING_SIDE.why` |
| 593 | Is it worse when you carry something heavy? | کیا بھاری چیز اٹھانے سے تکلیف بڑھتی ہے؟ | Kya bhari cheez uthane se takleef barhti hai? | `narrowing_bank_shoulder.json questions.Q_DQ_CARRY.text` |
| 594 | Pain carrying a load can go with the muscles at the front of the arm. | بوجھ اٹھانے پر درد بازو کے سامنے کے پٹھوں سے مل سکتا ہے۔ | Bojh uthane par dard bazu ke samne ke patthon se mil sakta hai. | `narrowing_bank_shoulder.json questions.Q_DQ_CARRY.why` |
| 595 | Is the pain mostly in the palm, or on the palm side of the wrist? | کیا درد زیادہ تر ہتھیلی میں یا کلائی کی ہتھیلی والی طرف ہے؟ | Kya dard zyada tar hatheli mein ya kalai ki hatheli wali taraf hai? | `narrowing_bank_wrist.json questions.Q_WR_PALM.text` |

- [x] Batch 18 checked by Zaid, native Urdu speaker (2026-12-02), from their corrections file `Batches_7-23_Corrections.txt`. Held rows (English wording flagged, no change made): none. Roman Urdu equal to English not applied (kept as is): none.

### Batch 19

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 596 | Is the pain mostly on the back of the hand or the back of the wrist? | کیا درد زیادہ تر ہاتھ کی پشت یا کلائی کی پشت پر ہے؟ | Kya dard zyada tar hath ki pusht ya kalai ki pusht par hai? | `narrowing_bank_wrist.json questions.Q_WR_BACK.text` |
| 597 | Is the pain mostly in the thumb or at the base of the thumb? | کیا درد زیادہ تر انگوٹھے میں یا انگوٹھے کی جڑ میں ہے؟ | Kya dard zyada tar angoothe mein ya angoothe ki jar mein hai? | `narrowing_bank_wrist.json questions.Q_WR_THUMB.text` |
| 598 | Is the pain mostly on the little-finger side of the hand or wrist? | کیا درد زیادہ تر ہاتھ یا کلائی کی چھوٹی انگلی والی طرف ہے؟ | Kya dard zyada tar haath ya kalai ki chhoti ungli wali taraf hai? | `narrowing_bank_wrist.json questions.Q_WR_LITTLE.text` |
| 599 | Does it hurt when you bend the tip of your thumb? | کیا انگوٹھے کی نوک کو موڑنے پر درد ہوتا ہے؟ | Kya angoothe ki nok ko morne par dard hota hai? | `narrowing_bank_wrist.json questions.Q_WR_THUMB_BEND.text` |
| 600 | Does it hurt when you straighten your thumb or pull it back? | کیا انگوٹھے کو سیدھا کرنے یا پیچھے کھینچنے پر درد ہوتا ہے؟ | Kya angoothe ko seedha karne ya peeche khenchne par dard hota hai? | `narrowing_bank_wrist.json questions.Q_WR_THUMB_UP.text` |
| 601 | Does it hurt when you touch your thumb to your little finger? | کیا انگوٹھے کو چھوٹی انگلی سے ملانے پر درد ہوتا ہے؟ | Kya angoothe ko chhoti ungli se milane par dard hota hai? | `narrowing_bank_wrist.json questions.Q_WR_PINCH.text` |
| 602 | Does it hurt when you spread your fingers apart? | کیا انگلیوں کو ایک دوسرے سے الگ پھیلانے پر درد ہوتا ہے؟ | Kya ungliyon ko aik doosre se alag phailane par dard hota hai? | `narrowing_bank_wrist.json questions.Q_WR_SPREAD.text` |
| 603 | Front of the thigh | ران کا اگلا حصہ | Raan ka agla hissa | `narrowing_knee.json movements.seated_knee_straighten.painZones.knee.front_thigh.labels` |
| 604 | Outer thigh | ران کا بیرونی حصہ | Raan ka beroni hissa | `narrowing_knee.json movements.seated_knee_straighten.painZones.knee.outer_thigh.labels` |
| 605 | Inner thigh | ران کا اندرونی حصہ | Raan ka andaroni hissa | `narrowing_knee.json movements.seated_knee_straighten.painZones.knee.inner_thigh.labels` |
| 606 | Front of the knee | گھٹنے کا اگلا حصہ | Ghutnay ka agla hissa | `narrowing_knee.json movements.seated_knee_straighten.painZones.knee.knee_front.labels` |
| 607 | It spreads or travels up or down the leg | درد ٹانگ میں اوپر یا نیچے کی طرف پھیلتا ہے | Dard tang mein oopar ya neeche ki taraf phailta hai | `narrowing_knee.json movements.seated_knee_straighten.painZones.knee.spreads.labels` |
| 608 | Straighten your knee, seated | بیٹھ کر اپنا گھٹنا سیدھا کریں | Baith kar apna ghutna seedha karein | `narrowing_knee.json movements.seated_knee_straighten.name` |
| 609 | Sit on a chair with your feet on the floor. | کرسی پر بیٹھیں اور پاؤں فرش پر رکھیں۔ | Kursi par baithein aur paaon farsh par rakhein. | `narrowing_knee.json movements.seated_knee_straighten.startPosition` |
| 610 | Slowly straighten the painful knee while your other ankle gently presses down on it, then lower it. | آہستہ سے دردناک گھٹنا سیدھا کریں جبکہ دوسرا ٹخنہ اس پر ہلکا سا دباؤ ڈالے، پھر نیچے لائیں۔ | Aahista se dardnaak ghutna seedha karein jabke doosra takhna us par halka sa dabao daalay, phir neeche layein. | `narrowing_knee.json movements.seated_knee_straighten.instruction` |
| 611 | Back of the thigh | ران کا پچھلا حصہ | Raan ka pichla hissa | `narrowing_knee.json movements.seated_heel_pull.painZones.knee.back_thigh.labels` |
| 612 | Back of the knee | گھٹنے کا پچھلا حصہ | Ghutnay ka pichla hissa | `narrowing_knee.json movements.seated_heel_pull.painZones.knee.knee_back.labels` |
| 613 | Calf | پنڈلی | Pindli | `narrowing_knee.json movements.seated_heel_pull.painZones.knee.calf.labels` |
| 614 | Pull your heel back, seated | بیٹھ کر اپنی ایڑی پیچھے کھینچیں | Baith kar apni eri peechay kheenchein | `narrowing_knee.json movements.seated_heel_pull.name` |
| 615 | Sit on a chair. Hook your other foot in front of the painful ankle. | کرسی پر بیٹھیں۔ اپنے دوسرے پاؤں کو درد والے ٹخنے کے سامنے اس طرح رکھیں کہ وہ اسے روک سکے۔ | Kursi par baithein. Apne doosre paaon ko dard wale takhne ke samne is tarah rakhein ke woh isay rok sake. | `narrowing_knee.json movements.seated_heel_pull.startPosition` |
| 616 | Gently pull the painful heel back under the chair against the other foot, then relax. | دوسرے پاؤں کی مزاحمت کے خلاف درد والی ایڑی کو آہستہ سے کرسی کے نیچے پیچھے کھینچیں، پھر ڈھیلا چھوڑ دیں۔ | Doosre paaon ki muzahamat ke khilaf dard wali eri ko aahista se kursi ke neeche peeche khenchein, phir dheela chhor dein. | `narrowing_knee.json movements.seated_heel_pull.instruction` |
| 617 | Stand up from a chair | کرسی سے کھڑے ہوں | Kursi se khaRay hon | `narrowing_knee.json movements.sit_to_stand.name` |
| 618 | Sit on a sturdy chair next to a wall, with your feet flat on the floor. | دیوار کے پاس مضبوط کرسی پر بیٹھیں اور دونوں پاؤں کے تلوے فرش پر رکھیں۔ | Deewar ke paas mazboot kursi par baithein aur dono paaon ke talwe farsh par rakhein. | `narrowing_knee.json movements.sit_to_stand.startPosition` |
| 619 | Stand up without using your hands, then sit down slowly. | ہاتھوں کا سہارا لیے بغیر کھڑے ہوں، پھر آہستہ سے بیٹھ جائیں۔ | Haathon ka sahara liye baghair khaRay hon, phir aahista se baith jayein. | `narrowing_knee.json movements.sit_to_stand.instruction` |
| 620 | Move only as far as comfortable. Stop if pain is sharp or severe, or if you feel numbness or tingling. Hold a wall or a sturdy chair so you cannot fall. Do not do this if you feel dizzy or cannot stand safely. | صرف اتنا حرکت کریں جتنا آرام دہ ہو۔ شدید یا تیز درد ہو، یا سن پن یا جھنجھناہٹ محسوس ہو تو رک جائیں۔ دیوار یا مضبوط کرسی کو پکڑیں تاکہ آپ گر نہ سکیں۔ اگر چکر آئے یا آپ محفوظ طریقے سے کھڑے نہ ہو سکیں تو یہ نہ کریں۔ | Sirf itna hilayein jitna araam deh ho. Tez ya shadeed dard ho, ya sunn pan ya jhunjhunahat mehsoos ho to ruk jayein. Deewar ya mazboot kursi ko pakRein taake aap gir na sakein. Agar chakkar aaye ya aap mehfooz tareeqay se khaRay na ho sakein to yeh na karein. | `narrowing_knee.json movements.sit_to_stand.caution` |
| 621 | Ankle or heel | ٹخنہ یا ایڑی | Takhna ya eri | `narrowing_knee.json movements.calf_raise.painZones.knee.ankle_heel.labels` |
| 622 | Rise onto your toes | پنجوں کے بل اوپر اٹھیں | Panjon ke bal oopar uthein | `narrowing_knee.json movements.calf_raise.name` |
| 623 | Stand facing a wall and hold it. | دیوار کی طرف منہ کر کے کھڑے ہوں اور دیوار کا سہارا لیں۔ | Deewar ki taraf munh kar ke khare hon aur deewar ka sahara lein. | `narrowing_knee.json movements.calf_raise.startPosition` |
| 624 | Rise up onto your toes on both feet, then lower slowly. | دونوں پاؤں کے پنجوں کے بل اوپر اٹھیں، پھر آہستہ سے نیچے آئیں۔ | Donon paaon ke panjon ke bal oopar uthein, phir aahista se neeche aayein. | `narrowing_knee.json movements.calf_raise.instruction` |
| 625 | Inside of the knee | گھٹنے کے اندر کی طرف | Ghutnay ke andar ki taraf | `narrowing_knee.json movements.seated_turn_in.painZones.knee.knee_inner.labels` |
| 626 | Turn your foot inward, seated | بیٹھ کر پاؤں اندر کی طرف موڑیں | Baith kar paaon andar ki taraf moRein | `narrowing_knee.json movements.seated_turn_in.name` |
| 627 | Sit on a chair with the knee bent and your hand on the outer side of the foot. | کرسی پر گھٹنا موڑ کر بیٹھیں اور ہاتھ پاؤں کی باہر کی طرف رکھیں۔ | Kursi par ghutna moR kar baithein aur haath paaon ki bahar ki taraf rakhein. | `narrowing_knee.json movements.seated_turn_in.startPosition` |
| 628 | Turn the foot and lower leg inward against gentle pressure from your hand. | ہاتھ کے ہلکے دباؤ کے مقابل پاؤں اور ٹانگ کے نچلے حصے کو اندر کی طرف موڑیں۔ | Haath ke halkay dabao ke muqabil paaon aur tang ke nichlay hissay ko andar ki taraf moRein. | `narrowing_knee.json movements.seated_turn_in.instruction` |
| 629 | Outside of the knee | گھٹنے کے باہر کی طرف | Ghutnay ke bahar ki taraf | `narrowing_knee.json movements.seated_turn_out.painZones.knee.knee_outer.labels` |
| 630 | Turn your foot outward, seated | بیٹھ کر پاؤں باہر کی طرف موڑیں | Baith kar paaon bahar ki taraf moRein | `narrowing_knee.json movements.seated_turn_out.name` |
| 631 | Sit on a chair with the knee bent and your hand on the inner side of the foot. | کرسی پر گھٹنا موڑ کر بیٹھیں اور ہاتھ پاؤں کی اندر کی طرف رکھیں۔ | Kursi par ghutna moR kar baithein aur haath paaon ki andar ki taraf rakhein. | `narrowing_knee.json movements.seated_turn_out.startPosition` |
| 632 | Turn the foot and lower leg outward against gentle pressure from your hand. | ہاتھ کے ہلکے دباؤ کے مقابل پاؤں اور ٹانگ کے نچلے حصے کو باہر کی طرف موڑیں۔ | Haath ke halkay dabao ke muqabil paaon aur tang ke nichlay hissay ko bahar ki taraf moRein. | `narrowing_knee.json movements.seated_turn_out.instruction` |
| 633 | Low back, in the middle | کمر کا نچلا حصہ، بیچ میں | Kamar ka nichla hissa, beech mein | `narrowing_lumbar.json movements.standing_back_arch.painZones.lumbar.low_back_centre.labels` |
| 634 | Low back, on the painful side | کمر کا نچلا حصہ، درد والی طرف | Kamar ka nichla hissa, dard wali taraf | `narrowing_lumbar.json movements.standing_back_arch.painZones.lumbar.low_back_side.labels` |
| 635 | Buttock | سرین (کولہے کا پچھلا گوشت والا حصہ) | Sureen (kolhe ka pichhla gosht wala hissa) | `narrowing_lumbar.json movements.standing_back_arch.painZones.lumbar.buttock.labels` |

- [x] Batch 19 checked by Zaid, native Urdu speaker (2026-12-02), from their corrections file `Batches_7-23_Corrections.txt`. Held rows (English wording flagged, no change made): #631, #627, #620. Roman Urdu equal to English not applied (kept as is): none.

### Batch 20

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 636 | It spreads or travels down the leg | درد ٹانگ میں نیچے کی طرف پھیلتا ہے | Dard tang mein neeche ki taraf phailta hai | `narrowing_lumbar.json movements.standing_back_arch.painZones.lumbar.spreads.labels` |
| 637 | Lean back a little | تھوڑا سا پیچھے جھکیں | Thora sa peechay jhukein | `narrowing_lumbar.json movements.standing_back_arch.name` |
| 638 | Stand next to a wall with your feet apart and your hands on your lower back. | دیوار کے پاس دونوں پاؤں کے درمیان تھوڑا فاصلہ رکھ کر کھڑے ہوں اور ہاتھ کمر کے نچلے حصے پر رکھیں۔ | Deewar ke paas dono paaon ke darmiyan thora faasla rakh kar khare hon aur haath kamar ke nichle hisse par rakhein. | `narrowing_lumbar.json movements.standing_back_arch.startPosition` |
| 639 | Gently lean backward a little, then return. | آہستہ سے تھوڑا سا پیچھے جھکیں، پھر واپس سیدھے کھڑے ہو جائیں۔ | Aahista se thora sa peeche jhukein, phir wapas seedhe khare ho jayein. | `narrowing_lumbar.json movements.standing_back_arch.instruction` |
| 640 | Move only as far as comfortable. Stop if pain is sharp or severe, or if you feel numbness or tingling. Hold a wall or a sturdy chair so you cannot fall. Lean back only a little. | صرف اتنا حرکت کریں جتنا آرام دہ ہو۔ شدید یا تیز درد ہو، یا سن پن یا جھنجھناہٹ محسوس ہو تو رک جائیں۔ دیوار یا مضبوط کرسی کو پکڑیں تاکہ آپ گر نہ سکیں۔ صرف تھوڑا سا پیچھے جھکیں۔ | Sirf itna hilayein jitna araam deh ho. Tez ya shadeed dard ho, ya sunn pan ya jhunjhunahat mehsoos ho to ruk jayein. Deewar ya mazboot kursi ko pakRein taake aap gir na sakein. Sirf thora sa peechay jhukein. | `narrowing_lumbar.json movements.standing_back_arch.caution` |
| 641 | Outer hip | کولہے کا باہر والا حصہ | Kolhay ka bahar wala hissa | `narrowing_lumbar.json movements.standing_side_bend.painZones.lumbar.outer_hip.labels` |
| 642 | Bend to the side | ایک طرف جھکیں | Aik taraf jhukein | `narrowing_lumbar.json movements.standing_side_bend.name` |
| 643 | Stand next to a wall or chair with your feet apart. | دیوار یا کرسی کے پاس دونوں پاؤں کے درمیان فاصلہ رکھ کر کھڑے ہوں۔ | Deewar ya kursi ke paas dono paaon ke darmiyan faasla rakh kar khare hon. | `narrowing_lumbar.json movements.standing_side_bend.startPosition` |
| 644 | Slide one hand down the side of your leg, then the other side. | ایک ہاتھ کو ٹانگ کی بیرونی طرف نیچے سرکائیں، پھر دوسری طرف بھی یہی حرکت کریں۔ | Aik haath ko taang ki baironi taraf neeche sarkayein, phir doosri taraf bhi yehi harkat karein. | `narrowing_lumbar.json movements.standing_side_bend.instruction` |
| 645 | Move only as far as comfortable. Stop if pain is sharp or severe, or if you feel numbness or tingling. Hold a wall or a sturdy chair so you cannot fall. Slide your hand down only as far as is comfortable. | صرف اتنا حرکت کریں جتنا آرام دہ ہو۔ شدید یا تیز درد ہو، یا سن پن یا جھنجھناہٹ محسوس ہو تو رک جائیں۔ دیوار یا مضبوط کرسی کو پکڑیں تاکہ آپ گر نہ سکیں۔ ہاتھ کو صرف اتنا نیچے سرکائیں جتنا آرام دہ ہو۔ | Sirf itna hilayein jitna araam deh ho. Tez ya shadeed dard ho, ya sunn pan ya jhunjhunahat mehsoos ho to ruk jayein. Deewar ya mazboot kursi ko pakRein taake aap gir na sakein. Haath ko sirf itna neeche sarkayein jitna araam deh ho. | `narrowing_lumbar.json movements.standing_side_bend.caution` |
| 646 | Groin or front of the hip | ران کی جڑ یا کولہے کا اگلا حصہ | Raan ki jar ya kolhe ka agla hissa | `narrowing_lumbar.json movements.seated_knee_lift.painZones.lumbar.groin_front_hip.labels` |
| 647 | Lift your knee, seated | بیٹھ کر اپنا گھٹنا اوپر اٹھائیں | Baith kar apna ghutna oopar uthayein | `narrowing_lumbar.json movements.seated_knee_lift.name` |
| 648 | Sit upright on a chair. | کرسی پر سیدھے بیٹھیں۔ | Kursi par seedhay baithein. | `narrowing_lumbar.json movements.seated_knee_lift.startPosition` |
| 649 | Lift the knee of the painful side toward your chest, then lower it. | جس طرف درد ہے، اس طرف کے گھٹنے کو سینے کی طرف اٹھائیں، پھر نیچے لائیں۔ | Jis taraf dard hai, us taraf ke ghutne ko seene ki taraf uthayein, phir neeche layein. | `narrowing_lumbar.json movements.seated_knee_lift.instruction` |
| 650 | Lift your hips, lying down | لیٹ کر کولہے اوپر اٹھائیں | Lait kar kolhe oopar uthayein | `narrowing_lumbar.json movements.bridge.name` |
| 651 | Lie on your back with your knees bent and your feet flat on the floor. | پیٹھ کے بل لیٹیں، گھٹنے موڑیں اور دونوں پاؤں کے تلوے فرش پر رکھیں۔ | Peeth ke bal laitein, ghutne morein aur dono paaon ke talwe farsh par rakhein. | `narrowing_lumbar.json movements.bridge.startPosition` |
| 652 | Lift your hips off the floor, then lower slowly. | کولہے فرش سے اوپر اٹھائیں، پھر آہستہ سے نیچے لائیں۔ | Kolhay farsh se oopar uthayein, phir aahista se neeche layein. | `narrowing_lumbar.json movements.bridge.instruction` |
| 653 | Move only as far as comfortable. Stop if pain is sharp or severe, or if you feel numbness or tingling. Lift only a little way and lower slowly. | صرف اتنی حرکت کریں جتنی آپ کے لیے آرام دہ ہو۔ تیز یا شدید درد ہو، یا سن پن یا جھنجھناہٹ محسوس ہو تو فوراً رک جائیں۔ کولہوں کو صرف تھوڑا سا اوپر اٹھائیں اور آہستہ سے نیچے لائیں۔ | Sirf itni harkat karein jitni aap ke liye araam deh ho. Tez ya shadeed dard ho, ya sunn pan ya jhunjhunahat mehsoos ho to foran ruk jayein. Kolhon ko sirf thora sa oopar uthayein aur aahista se neeche layein. | `narrowing_lumbar.json movements.bridge.caution` |
| 654 | Lift your top leg, lying on your side | پہلو کے بل لیٹ کر اوپر والی ٹانگ اٹھائیں | Pehlu ke bal lait kar oopar wali taang uthayein | `narrowing_lumbar.json movements.side_lying_leg_lift.name` |
| 655 | Lie on your side with the painful side up. | پہلو کے بل اس طرح لیٹیں کہ درد والی طرف اوپر ہو۔ | Pehlu ke bal is tarah laitein ke dard wali taraf oopar ho. | `narrowing_lumbar.json movements.side_lying_leg_lift.startPosition` |
| 656 | Lift the top leg straight up, then lower slowly. | اوپر والی ٹانگ سیدھی اوپر اٹھائیں، پھر آہستہ سے نیچے لائیں۔ | Oopar wali tang seedhi oopar uthayein, phir aahista se neeche layein. | `narrowing_lumbar.json movements.side_lying_leg_lift.instruction` |
| 657 | Turn your thigh outward, seated | بیٹھ کر ران کو باہر کی طرف موڑیں | Baith kar raan ko bahar ki taraf moRein | `narrowing_lumbar.json movements.seated_leg_turn_out.name` |
| 658 | Sit on a chair with your hand on the outer side of your knee. | کرسی پر بیٹھیں اور اپنا ہاتھ گھٹنے کے بیرونی حصے پر رکھیں۔ | Kursi par baithein aur apna haath ghutne ke baironi hisse par rakhein. | `narrowing_lumbar.json movements.seated_leg_turn_out.startPosition` |
| 659 | Turn your foot inward so your thigh turns outward, against your hand's pressure on the knee. | پاؤں کو اندر کی طرف موڑیں تاکہ ران باہر کی طرف مڑے، گھٹنے پر ہاتھ کے دباؤ کے مقابل۔ | Paaon ko andar ki taraf moRein taake raan bahar ki taraf moRay, ghutnay par haath ke dabao ke muqabil. | `narrowing_lumbar.json movements.seated_leg_turn_out.instruction` |
| 660 | Low back | کمر کا نچلا حصہ | Kamar ka nichla hissa | `narrowing_lumbar.json nerveTests.straight_leg_raise.painZones.lumbar.slr_low_back.labels` |
| 661 | Below the knee | گھٹنے سے نیچے | Ghutnay se neeche | `narrowing_lumbar.json nerveTests.straight_leg_raise.painZones.lumbar.slr_below_knee.labels` |
| 662 | Foot or toes | پاؤں یا پاؤں کی انگلیاں | Paaon ya paaon ki ungliyan | `narrowing_lumbar.json nerveTests.straight_leg_raise.painZones.lumbar.slr_foot.labels` |
| 663 | top | اوپر | upar | `regions_shoulder.json subRegions.top.labels` |
| 664 | front | سامنے | samne | `regions_shoulder.json subRegions.front.labels` |
| 665 | side | پہلو | pehlu | `regions_shoulder.json subRegions.side.labels` |
| 666 | back | پیچھے | peeche | `regions_shoulder.json subRegions.back.labels` |
| 667 | shoulder blade | کندھے کے پچھلے حصے کی چپٹی ہڈی | Kandhe ke pichhle hisse ki chapti haddi | `regions_shoulder.json subRegions.scapular.labels` |
| 668 | Right shoulder | دایاں کندھا | Dayan kandha | `regions_shoulder.json regions.shoulder_right.labels` |
| 669 | Left shoulder | بایاں کندھا | Bayan kandha | `regions_shoulder.json regions.shoulder_left.labels` |
| 670 | Muscle or tendon | پٹھا یا ٹینڈن | Patthah ya tendon | `structure_type_bank_abdomen.json categories.MUSCLE_TENDON` |
| 671 | Joint or capsule | جوڑ یا کیپسول | Jod ya capsule | `structure_type_bank_abdomen.json categories.JOINT_CAPSULE` |
| 672 | Bone | ہڈی | Haddi | `structure_type_bank_abdomen.json categories.BONE` |
| 673 | Nerve | نس (عصب) | Nas (asab) | `structure_type_bank_abdomen.json categories.NERVE_NECK` |
| 674 | Unclear | غیر واضح | Ghair wazeh | `structure_type_bank_abdomen.json categories.UNCLEAR` |
| 675 | Is there one small spot on the lower edge of your ribs that is very sore when you press it? | کیا پسلیوں کے نچلے کنارے پر کوئی ایک چھوٹی جگہ ہے جو دبانے پر بہت دکھتی ہے؟ | Kya pasliyon ke nichle kinare par koi aik chhoti jagah hai jo dabane par bohat dukhti hai? | `structure_type_bank_abdomen.json questions.Q_ST_BONE_POINT.text` |

- [x] Batch 20 checked by Zaid, native Urdu speaker (2026-12-02), from their corrections file `Batches_7-23_Corrections.txt`. Held rows (English wording flagged, no change made): #659, #645, #640. Roman Urdu equal to English not applied (kept as is): none.

### Batch 21

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 676 | Does the pain wake you at night? | کیا درد آپ کو رات کو جگا دیتا ہے؟ | Kya dard aapko raat ko jaga deta hai? | `structure_type_bank_abdomen.json questions.Q_ST_NIGHT.text` |
| 677 | Is there one small spot on a bone around your ankle that is very sore when you press it? | کیا ٹخنے کے آس پاس ہڈی پر کوئی ایک چھوٹی جگہ ہے جو دبانے پر بہت دکھتی ہے؟ | Kya takhne ke aas paas haddi par koi aik chhoti jagah hai jo dabane par bohat dukhti hai? | `structure_type_bank_ankle.json questions.Q_ST_BONE_POINT.text` |
| 678 | Do you feel tingling in your leg or foot? | کیا آپ کو ٹانگ یا پاؤں میں جھنجھناہٹ محسوس ہوتی ہے؟ | Kya aapko taang ya paon mein jhunjhunahat mehsoos hoti hai? | `structure_type_bank_ankle.json questions.Q_ST_TINGLE.text` |
| 679 | Does any part of your leg or foot feel numb? | کیا آپ کو محسوس ہوتا ہے کہ ٹانگ یا پاؤں کا کوئی حصہ سن ہے؟ | Kya aap ko mehsoos hota hai ke taang ya paaon ka koi hissa sunn hai? | `structure_type_bank_ankle.json questions.Q_ST_NUMB.text` |
| 680 | Does your ankle catch when you move it? | کیا حرکت کرنے پر ٹخنا اٹک جاتا ہے؟ | Kya harkat karne par takhna atak jata hai? | `structure_type_bank_ankle.json questions.Q_ST_CATCH.text` |
| 681 | Does your ankle feel like it gives way? | کیا ایسا محسوس ہوتا ہے کہ ٹخنا اچانک سہارا کھو دیتا ہے؟ | Kya aisa mehsoos hota hai ke takhna achanak sahara kho deta hai? | `structure_type_bank_ankle.json questions.Q_ST_GIVEWAY.text` |
| 682 | Does your ankle click when you move it? | کیا حرکت کرنے پر ٹخنے سے کلک کی آواز آتی ہے؟ | Kya harkat karne par takhne se click ki awaz aati hai? | `structure_type_bank_ankle.json questions.Q_ST_CLICK.text` |
| 683 | Is there one small spot on the bone of your shin that is very sore when you press it? | کیا پنڈلی کی ہڈی پر کوئی ایک چھوٹی جگہ ہے جو دبانے پر بہت دکھتی ہے؟ | Kya pindli ki haddi par koi aik chhoti jagah hai jo dabane par bohat dukhti hai? | `structure_type_bank_calf.json questions.Q_ST_BONE_POINT.text` |
| 684 | Does your leg feel like it gives way? | کیا ایسا محسوس ہوتا ہے کہ ٹانگ اچانک جسم کا وزن سنبھال نہیں پاتی؟ | Kya aisa mehsoos hota hai ke taang achanak jism ka wazan sambhal nahi paati? | `structure_type_bank_calf.json questions.Q_ST_GIVEWAY.text` |
| 685 | Is there one small spot on a rib that is very sore when you press it? | کیا کسی پسلی پر کوئی ایک چھوٹی جگہ ہے جو دبانے پر بہت دکھتی ہے؟ | Kya kisi pasli par koi aik chhoti jagah hai jo dabane par bohat dukhti hai? | `structure_type_bank_chest.json questions.Q_ST_BONE_POINT.text` |
| 686 | Do you hear or feel clicking or popping at the front of your chest, near the breastbone? | کیا سینے کے سامنے، سینے کی ہڈی کے قریب، آپ کو چٹخنے یا کلک کی آواز سنائی دیتی ہے یا ایسا محسوس ہوتا ہے؟ | Kya seene ke samne, seene ki haddi ke qareeb, aap ko chatakhne ya click ki awaaz sunai deti hai ya aisa mehsoos hota hai? | `structure_type_bank_chest.json questions.Q_ST_CLICK.text` |
| 687 | Is there one small spot on a bone around your elbow that is very sore when you press it? | کیا کہنی کے آس پاس ہڈی پر کوئی ایک چھوٹی جگہ ہے جو دبانے پر بہت دکھتی ہے؟ | Kya kohni ke aas paas haddi par koi aik chhoti jagah hai jo dabane par bohat dukhti hai? | `structure_type_bank_elbow.json questions.Q_ST_BONE_POINT.text` |
| 688 | Do you feel tingling in your arm or hand? | کیا آپ کو بازو یا ہاتھ میں جھنجھناہٹ محسوس ہوتی ہے؟ | Kya aapko bazu ya hath mein jhunjhunahat mehsoos hoti hai? | `structure_type_bank_elbow.json questions.Q_ST_TINGLE.text` |
| 689 | Does any part of your arm or hand feel numb? | کیا آپ کو محسوس ہوتا ہے کہ بازو یا ہاتھ کا کوئی حصہ سن ہے؟ | Kya aap ko mehsoos hota hai ke bazu ya haath ka koi hissa sunn hai? | `structure_type_bank_elbow.json questions.Q_ST_NUMB.text` |
| 690 | Does your elbow catch when you move it? | کیا حرکت کرنے پر کہنی اٹک جاتی ہے؟ | Kya harkat karne par kohni atak jati hai? | `structure_type_bank_elbow.json questions.Q_ST_CATCH.text` |
| 691 | Does your elbow click when you move it? | کیا حرکت کرنے پر کہنی سے کلک کی آواز آتی ہے؟ | Kya harkat karne par kohni se click ki awaz aati hai? | `structure_type_bank_elbow.json questions.Q_ST_CLICK.text` |
| 692 | Is there one small spot on a bone of your forearm that is very sore when you press it? | کیا کہنی اور کلائی کے درمیان بازو کی ہڈی پر کوئی ایک چھوٹی سی جگہ ہے جہاں دبانے سے بہت درد ہوتا ہے؟ | Kya kohni aur kalai ke darmiyan bazu ki haddi par koi aik chhoti si jagah hai jahan dabane se bohat dard hota hai? | `structure_type_bank_forearm.json questions.Q_ST_BONE_POINT.text` |
| 693 | Is there one small spot on your jaw joint, just in front of your ear, that is very sore when you press it? | کیا کان کے بالکل آگے جبڑے کے جوڑ پر کوئی ایک چھوٹی جگہ ہے جو دبانے پر بہت دکھتی ہے؟ | Kya kaan ke bilkul aage jabre ke jod par koi aik chhoti jagah hai jo dabane par bohat dukhti hai? | `structure_type_bank_head.json questions.Q_ST_BONE_POINT.text` |
| 694 | Does your jaw catch when you open or close your mouth? | کیا منہ کھولنے یا بند کرنے پر جبڑا اٹک جاتا ہے؟ | Kya munh kholne ya band karne par jabra atak jata hai? | `structure_type_bank_head.json questions.Q_ST_CATCH.text` |
| 695 | Does your jaw click when you open or close your mouth? | کیا منہ کھولنے یا بند کرنے پر جبڑے سے کلک کی آواز آتی ہے؟ | Kya munh kholne ya band karne par jabre se click ki awaz aati hai? | `structure_type_bank_head.json questions.Q_ST_CLICK.text` |
| 696 | Do you feel tingling in your face or jaw? | کیا آپ کو چہرے یا جبڑے میں جھنجھناہٹ محسوس ہوتی ہے؟ | Kya aapko chehre ya jabre mein jhunjhunahat mehsoos hoti hai? | `structure_type_bank_head.json questions.Q_ST_TINGLE.text` |
| 697 | Does any part of your face or jaw feel numb? | کیا آپ کو محسوس ہوتا ہے کہ چہرے یا جبڑے کا کوئی حصہ سن ہے؟ | Kya aap ko mehsoos hota hai ke chehre ya jabre ka koi hissa sunn hai? | `structure_type_bank_head.json questions.Q_ST_NUMB.text` |
| 698 | Is there one small spot on the bony part of your hip that is very sore when you press it? | کیا کولہے کی ہڈی پر کوئی ایک چھوٹی جگہ ہے جو دبانے پر بہت دکھتی ہے؟ | Kya koolhe ki haddi par koi aik chhoti jagah hai jo dabane par bohat dukhti hai? | `structure_type_bank_hip.json questions.Q_ST_BONE_POINT.text` |
| 699 | Does your hip catch when you move it? | کیا حرکت کرنے پر کولہا اٹک جاتا ہے؟ | Kya harkat karne par koolha atak jata hai? | `structure_type_bank_hip.json questions.Q_ST_CATCH.text` |
| 700 | Does your hip feel like it gives way? | کیا ایسا محسوس ہوتا ہے کہ کولہے کا جوڑ اچانک سہارا کھو دیتا ہے؟ | Kya aisa mehsoos hota hai ke kolhe ka jor achanak sahara kho deta hai? | `structure_type_bank_hip.json questions.Q_ST_GIVEWAY.text` |
| 701 | Does your hip click when you move it? | کیا حرکت کرنے پر کولہے سے کلک کی آواز آتی ہے؟ | Kya harkat karne par koolhe se click ki awaz aati hai? | `structure_type_bank_hip.json questions.Q_ST_CLICK.text` |
| 702 | Is there one small spot on a bone around your knee that is very sore when you press it? | کیا گھٹنے کے آس پاس ہڈی پر کوئی ایک چھوٹی جگہ ہے جو دبانے پر بہت دکھتی ہے؟ | Kya ghutne ke aas paas haddi par koi aik chhoti jagah hai jo dabane par bohat dukhti hai? | `structure_type_bank_knee.json questions.Q_ST_BONE_POINT.text` |
| 703 | Does your knee catch when you move it? | کیا حرکت کرنے پر گھٹنا اٹک جاتا ہے؟ | Kya harkat karne par ghutna atak jata hai? | `structure_type_bank_knee.json questions.Q_ST_CATCH.text` |
| 704 | Does your knee feel like it gives way? | کیا ایسا محسوس ہوتا ہے کہ گھٹنا اچانک جسم کا وزن سنبھال نہیں پاتا؟ | Kya aisa mehsoos hota hai ke ghutna achanak jism ka wazan sambhal nahi pata? | `structure_type_bank_knee.json questions.Q_ST_GIVEWAY.text` |
| 705 | Does your knee click when you move it? | کیا حرکت کرنے پر گھٹنے سے کلک کی آواز آتی ہے؟ | Kya harkat karne par ghutne se click ki awaz aati hai? | `structure_type_bank_knee.json questions.Q_ST_CLICK.text` |
| 706 | Nerve or spine | نس (عصب) یا ریڑھ کی ہڈی | Nas (asab) ya reerh ki haddi | `structure_type_bank_lumbar.json categories.NERVE_NECK` |
| 707 | Is there one small spot on the bone of your spine that is very sore when you press it? | کیا ریڑھ کی ہڈی پر کوئی ایک چھوٹی جگہ ہے جو دبانے پر بہت دکھتی ہے؟ | Kya reerh ki haddi par koi aik chhoti jagah hai jo dabane par bohat dukhti hai? | `structure_type_bank_lumbar.json questions.Q_ST_BONE_POINT.text` |
| 708 | Nerve or neck | نس (عصب) یا گردن | Nas (asab) ya gardan | `structure_type_bank_neck.json categories.NERVE_NECK` |
| 709 | Is there one small spot on a bone that is very sore when you press it? | کیا ہڈی پر کوئی ایک چھوٹی جگہ ہے جو دبانے پر بہت دکھتی ہے؟ | Kya haddi par koi aik chhoti jagah hai jo dabane par bohat dukhti hai? | `structure_type_bank_shoulder.json questions.Q_ST_BONE_POINT.text` |
| 710 | When your other hand helps lift your sore arm, does it go higher than on its own? | جب آپ دوسرے ہاتھ کی مدد سے درد والے بازو کو اٹھاتے ہیں، تو کیا وہ بغیر مدد کے اٹھانے کے مقابلے میں زیادہ اوپر جاتا ہے؟ | Jab aap doosre haath ki madad se dard wale bazu ko uthate hain, to kya woh baghair madad ke uthane ke muqable mein zyada oopar jata hai? | `structure_type_bank_shoulder.json questions.Q_ST_PASSIVE_BETTER.text` |
| 711 | Do you feel tingling in your arm? | کیا آپ کو بازو میں جھنجھناہٹ محسوس ہوتی ہے؟ | Kya aap ko bazu mein jhunjhunahat mehsoos hoti hai? | `structure_type_bank_shoulder.json questions.Q_ST_TINGLE.text` |
| 712 | Does any part of your arm feel numb? | کیا آپ کو محسوس ہوتا ہے کہ آپ کے بازو کا کوئی حصہ سن ہے؟ | Kya aap ko mehsoos hota hai ke aap ke bazu ka koi hissa sunn hai? | `structure_type_bank_shoulder.json questions.Q_ST_NUMB.text` |
| 713 | Does moving your neck bring on your shoulder pain? | کیا گردن ہلانے سے کندھے کا درد شروع ہوتا ہے؟ | Kya gardan hilane se kandhe ka dard shuru hota hai? | `structure_type_bank_shoulder.json questions.Q_ST_NECK.text` |
| 714 | Is your arm stuck even when your other hand helps it? | کیا دوسرے ہاتھ کی مدد سے بھی آپ کا بازو اٹکا رہتا ہے؟ | Kya doosre haath ki madad se bhi aap ka bazu atka rehta hai? | `structure_type_bank_shoulder.json questions.Q_ST_STUCK_ASSISTED.text` |
| 715 | Does the pain wake you at night? | کیا درد آپ کو رات کو جگا دیتا ہے؟ | Kya dard aap ko raat ko jaga deta hai? | `structure_type_bank_shoulder.json questions.Q_ST_NIGHT.text` |

- [x] Batch 21 checked by Zaid, native Urdu speaker (2026-12-02), from their corrections file `Batches_7-23_Corrections.txt`. Held rows (English wording flagged, no change made): none. Roman Urdu equal to English not applied (kept as is): none.

### Batch 22

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 716 | Does pulling your arm across your chest hurt the very top of the shoulder? | کیا بازو کو سینے کے سامنے سے دوسری طرف لے جانے پر کندھے کے بالکل اوپری حصے میں درد ہوتا ہے؟ | Kya bazu ko seene ke samne se doosri taraf le jane par kandhe ke bilkul oopari hisse mein dard hota hai? | `structure_type_bank_shoulder.json questions.Q_ST_CROSS_BODY.text` |
| 717 | Does your shoulder catch when you move it? | کیا کندھا ہلانے پر اٹکتا ہے؟ | Kya kandha hilane par atakta hai? | `structure_type_bank_shoulder.json questions.Q_ST_CATCH.text` |
| 718 | Does your shoulder feel like it gives way? | کیا ایسا محسوس ہوتا ہے کہ کندھے کا جوڑ اچانک سہارا کھو دیتا ہے؟ | Kya aisa mehsoos hota hai ke kandhe ka jor achanak sahara kho deta hai? | `structure_type_bank_shoulder.json questions.Q_ST_GIVEWAY.text` |
| 719 | Does your shoulder click when you move it? | کیا کندھا ہلانے پر کلک کی آواز آتی ہے؟ | Kya kandha hilane par click ki awaaz aati hai? | `structure_type_bank_shoulder.json questions.Q_ST_CLICK.text` |
| 720 | Is there one small spot on a bone around your wrist that is very sore when you press it? | کیا کلائی کے آس پاس ہڈی پر کوئی ایک چھوٹی جگہ ہے جو دبانے پر بہت دکھتی ہے؟ | Kya kalai ke aas paas haddi par koi aik chhoti jagah hai jo dabane par bohat dukhti hai? | `structure_type_bank_wrist.json questions.Q_ST_BONE_POINT.text` |
| 721 | Does your wrist catch when you move it? | کیا حرکت کرنے پر کلائی اٹک جاتی ہے؟ | Kya harkat karne par kalai atak jati hai? | `structure_type_bank_wrist.json questions.Q_ST_CATCH.text` |
| 722 | Does your wrist click when you move it? | کیا حرکت کرنے پر کلائی سے کلک کی آواز آتی ہے؟ | Kya harkat karne par kalai se click ki awaz aati hai? | `structure_type_bank_wrist.json questions.Q_ST_CLICK.text` |
| 723 | left side | بائیں طرف | bayan taraf | `regions_abdomen.json subRegions.left.labels` |
| 724 | right side | دائیں طرف | dayan taraf | `regions_abdomen.json subRegions.right.labels` |
| 725 | bottom | نیچے | neeche | `regions_abdomen.json subRegions.bottom.labels` |
| 726 | Abdomen | پیٹ | Pait | `regions_abdomen.json regions.abdomen.labels` |
| 727 | Right ankle | دایاں ٹخنہ | Dayan takhna | `regions_ankle.json regions.ankle_right.labels` |
| 728 | Left ankle | بایاں ٹخنہ | Bayan takhna | `regions_ankle.json regions.ankle_left.labels` |
| 729 | inner side | اندرونی طرف | andar ki taraf | `regions_calf.json subRegions.inner.labels` |
| 730 | outer side | بیرونی طرف | bahar ki taraf | `regions_calf.json subRegions.outer.labels` |
| 731 | Right calf | دائیں پنڈلی | Daayin pindli | `regions_calf.json regions.calf_right.labels` |
| 732 | Left calf | بائیں پنڈلی | Baayin pindli | `regions_calf.json regions.calf_left.labels` |
| 733 | Chest | سینہ | Seena | `regions_chest.json regions.chest.labels` |
| 734 | Right elbow | دائیں کہنی | Daayin kohni | `regions_elbow.json regions.elbow_right.labels` |
| 735 | Left elbow | بائیں کہنی | Baayin kohni | `regions_elbow.json regions.elbow_left.labels` |
| 736 | Right forearm | دائیں بازو کا نچلا حصہ | Daayein bazu ka nichla hissa | `regions_forearm.json regions.forearm_right.labels` |
| 737 | Left forearm | بائیں بازو کا نچلا حصہ | Baayein bazu ka nichla hissa | `regions_forearm.json regions.forearm_left.labels` |
| 738 | Head and jaw | سر اور جبڑا | Sar aur jabra | `regions_head.json regions.head.labels` |
| 739 | Right hip | دایاں کولہا | Dayan kulha | `regions_hip.json regions.hip_right.labels` |
| 740 | Left hip | بایاں کولہا | Bayan kulha | `regions_hip.json regions.hip_left.labels` |
| 741 | Right knee | دایاں گھٹنا | Dayan ghutna | `regions_knee.json regions.knee_right.labels` |
| 742 | Left knee | بایاں گھٹنا | Bayan ghutna | `regions_knee.json regions.knee_left.labels` |
| 743 | Lower back | کمر کا نچلا حصہ | Kamar ka nichla hissa | `regions_lumbar.json regions.lumbar.labels` |
| 744 | Neck | گردن | Gardan | `regions_neck.json regions.neck.labels` |
| 745 | Right wrist | دائیں کلائی | Daayin kalai | `regions_wrist.json regions.wrist_right.labels` |
| 746 | Left wrist | بائیں کلائی | Baayin kalai | `regions_wrist.json regions.wrist_left.labels` |
| 747 | Front of the shoulder | کندھے کا اگلا حصہ | Kandhe ka agla hissa | `movements_shoulder.json movements.sideways_raise.pain_zones.front_shoulder.label` |
| 748 | Side of the shoulder | کندھے کا پہلو | Kandhe ka pehlu | `movements_shoulder.json movements.sideways_raise.pain_zones.side_shoulder.label` |
| 749 | Top of the shoulder | کندھے کا اوپری حصہ | Kandhe ka upri hissa | `movements_shoulder.json movements.sideways_raise.pain_zones.top_shoulder.label` |
| 750 | Back of the shoulder | کندھے کا پچھلا حصہ | Kandhe ka pichla hissa | `movements_shoulder.json movements.sideways_raise.pain_zones.back_shoulder.label` |
| 751 | Shoulder blade area | کندھے کے پچھلے حصے کی چپٹی ہڈی والا حصہ | Kandhe ke pichhle hisse ki chapti haddi wala hissa | `movements_shoulder.json movements.sideways_raise.pain_zones.shoulder_blade.label` |
| 752 | Raise your arm sideways | بازو پہلو کی طرف اٹھائیں | Bazu pehlu ki taraf uthayein | `movements_shoulder.json movements.sideways_raise.name` |
| 753 | Slowly lift your arm out to the side, then lower it. | آہستہ سے اپنا بازو پہلو کی طرف اٹھائیں، پھر نیچے لائیں۔ | Aahista se apna bazu pehlu ki taraf uthayein, phir neeche layein. | `movements_shoulder.json movements.sideways_raise.instruction` |
| 754 | Move only as far as comfortable. Stop if pain is sharp or severe. | صرف اتنی حرکت کریں جتنی آپ کے لیے آرام دہ ہو۔ تیز یا شدید درد ہو تو فوراً رک جائیں۔ | Sirf itni harkat karein jitni aap ke liye araam deh ho. Tez ya shadeed dard ho to foran ruk jayein. | `movements_shoulder.json movements.sideways_raise.caution` |
| 755 | Raise your arm forward | بازو آگے کی طرف اٹھائیں | Bazu aage ki taraf uthayein | `movements_shoulder.json movements.forward_raise.name` |

- [x] Batch 22 checked by Zaid, native Urdu speaker (2026-12-02), from their corrections file `Batches_7-23_Corrections.txt`. Held rows (English wording flagged, no change made): none. Roman Urdu equal to English not applied (kept as is): none.

### Batch 23

| # | English | Urdu | Roman Urdu | Key |
|---|---|---|---|---|
| 756 | Slowly lift your arm forward, then lower it. | آہستہ سے اپنا بازو آگے کی طرف اٹھائیں، پھر نیچے لائیں۔ | Aahista se apna bazu aage ki taraf uthayein, phir neeche layein. | `movements_shoulder.json movements.forward_raise.instruction` |
| 757 | Hold your arm in the can position | بازو کو ڈبہ خالی کرنے والی حالت میں رکھیں | Bazu ko dabba khali karne wali halat mein rakhein | `movements_shoulder.json movements.can_position_hold.name` |
| 758 | Lift your arm out to the side and a little forward, thumb pointing down, as if emptying a can. Hold it there, then lower it. | اپنا بازو ایک طرف اور تھوڑا سا آگے اٹھائیں، انگوٹھا نیچے کی طرف رکھیں، جیسے آپ کوئی ڈبہ خالی کر رہے ہوں۔ بازو کو اسی حالت میں رکھیں، پھر نیچے لائیں۔ | Apna bazu aik taraf aur thora sa aage uthayein, angootha neeche ki taraf rakhein, jaise aap koi dabba khali kar rahe hon. Bazu ko isi halat mein rakhein, phir neeche layein. | `movements_shoulder.json movements.can_position_hold.instruction` |
| 759 | Push outward with your elbow at your side | کہنی جسم کے ساتھ رکھ کر باہر کی طرف دباؤ لگائیں | Kohni jism ke saath rakh kar bahar ki taraf dabao lagayein | `movements_shoulder.json movements.outward_push_elbow_at_side.name` |
| 760 | Keep your elbow at your side, bent like the letter L. Gently push your hand outward against something steady, like a door frame. | کہنی جسم کے ساتھ رکھیں اور بازو کو انگریزی حرف L کی شکل میں موڑیں۔ ہاتھ سے کسی مضبوط اور اپنی جگہ قائم چیز، جیسے دروازے کی چوکھٹ، پر باہر کی طرف ہلکا دباؤ لگائیں۔ | Kohni jism ke saath rakhein aur bazu ko Angrezi harf L ki shakal mein morein. Haath se kisi mazboot aur apni jagah qaim cheez, jaise darwaze ki chaukhat, par bahar ki taraf halka dabao lagayein. | `movements_shoulder.json movements.outward_push_elbow_at_side.instruction` |
| 761 | Press your hand into your belly | ہاتھ سے پیٹ پر دباؤ ڈالیں | Haath se pait par dabao daalein | `movements_shoulder.json movements.belly_press.name` |
| 762 | Put your palm flat on your belly with the elbow in front. Gently press your hand into your belly. | ہتھیلی کو پوری طرح پیٹ پر رکھیں اور کہنی سامنے کی طرف رکھیں۔ ہاتھ سے پیٹ پر ہلکا دباؤ ڈالیں۔ | Hatheli ko poori tarah pait par rakhein aur kohni samne ki taraf rakhein. Haath se pait par halka dabao lagayein. | `movements_shoulder.json movements.belly_press.instruction` |
| 763 | Reach your hand behind your back | ہاتھ پیٹھ کے پیچھے لے جائیں | Haath peeth ke peeche le jayein | `movements_shoulder.json movements.hand_behind_back.name` |
| 764 | Slowly take your hand behind your back, past your hip, then slide it up your back as far as is comfortable. Then lower it the same way. | آہستہ سے اپنا ہاتھ کولہے کے پاس سے کمر کے پیچھے لے جائیں، پھر جتنا آرام دہ ہو ہاتھ کو کمر پر اوپر کی طرف سرکائیں۔ اس کے بعد اسی راستے سے ہاتھ نیچے لائیں۔ | Aahista se apna haath kolhe ke paas se kamar ke peeche le jayein, phir jitna araam deh ho haath ko kamar par oopar ki taraf sarkayein. Is ke baad isi raste se haath neeche layein. | `movements_shoulder.json movements.hand_behind_back.instruction` |

- [x] Batch 23 checked by Zaid, native Urdu speaker (2026-12-02), from their corrections file `Batches_7-23_Corrections.txt`. Held rows (English wording flagged, no change made): none. Roman Urdu equal to English not applied (kept as is): none.
