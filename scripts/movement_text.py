"""Movement and pain-zone text in English, Urdu and Roman Urdu for knee, ankle and lumbar (task Z3 of docs/pending.md).

Data only, used by scripts/add_movement_zones.py. Draft, awaiting clinician review.
The Urdu and Roman Urdu strings are machine-written and AWAIT NATIVE REVIEW. Nobody has checked them: do not call them reviewed
until a native speaker has signed each string off. English is the source text.
"""

NATIVE_REVIEW = "Urdu and Roman Urdu are machine-written and await a native speaker. Not reviewed."

# movement id -> (name, startPosition, instruction); each is (en, ur, roman)
MOVEMENTS = {
    # ---- knee
    "seated_knee_straighten": (
        ("Straighten your knee, seated", "بیٹھ کر اپنا گھٹنا سیدھا کریں", "Baith kar apna ghutna seedha karein"),
        ("Sit on a chair with your feet on the floor.", "کرسی پر بیٹھیں اور پاؤں فرش پر رکھیں۔", "Kursi par baithein aur paaon farsh par rakhein."),
        ("Slowly straighten the painful knee while your other ankle gently presses down on it, then lower it.",
         "آہستہ سے دردناک گھٹنا سیدھا کریں جبکہ دوسرا ٹخنہ اس پر ہلکا سا دباؤ ڈالے، پھر نیچے لائیں۔",
         "Aahista se dardnaak ghutna seedha karein jabke doosra takhna us par halka sa dabao daalay, phir neeche layein."),
    ),
    "seated_heel_pull": (
        ("Pull your heel back, seated", "بیٹھ کر اپنی ایڑی پیچھے کھینچیں", "Baith kar apni eri peechay kheenchein"),
        ("Sit on a chair. Hook your other foot in front of the painful ankle.",
         "کرسی پر بیٹھیں۔ دوسرا پاؤں دردناک ٹخنے کے آگے پھنسائیں۔", "Kursi par baithein. Doosra paaon dardnaak takhnay ke aagay phansayein."),
        ("Gently pull the painful heel back under the chair against the other foot, then relax.",
         "دوسرے پاؤں کے مقابل دردناک ایڑی کو آہستہ سے کرسی کے نیچے پیچھے کھینچیں، پھر ڈھیلا چھوڑ دیں۔",
         "Doosray paaon ke muqabil dardnaak eri ko aahista se kursi ke neeche peechay kheenchein, phir dheela chhor dein."),
    ),
    "sit_to_stand": (
        ("Stand up from a chair", "کرسی سے کھڑے ہوں", "Kursi se khaRay hon"),
        ("Sit on a sturdy chair next to a wall, with your feet flat on the floor.",
         "دیوار کے پاس مضبوط کرسی پر بیٹھیں اور پاؤں فرش پر سیدھے رکھیں۔", "Deewar ke paas mazboot kursi par baithein aur paaon farsh par seedhay rakhein."),
        ("Stand up without using your hands, then sit down slowly.",
         "ہاتھوں کا سہارا لیے بغیر کھڑے ہوں، پھر آہستہ سے بیٹھ جائیں۔", "Haathon ka sahara liye baghair khaRay hon, phir aahista se baith jayein."),
    ),
    "calf_raise": (
        ("Rise onto your toes", "پنجوں کے بل اوپر اٹھیں", "Panjon ke bal oopar uthein"),
        ("Stand facing a wall and hold it.", "دیوار کی طرف منہ کر کے کھڑے ہوں اور اسے پکڑ لیں۔", "Deewar ki taraf munh kar ke khaRay hon aur isay pakaR lein."),
        ("Rise up onto your toes on both feet, then lower slowly.",
         "دونوں پاؤں کے پنجوں کے بل اوپر اٹھیں، پھر آہستہ سے نیچے آئیں۔", "Donon paaon ke panjon ke bal oopar uthein, phir aahista se neeche aayein."),
    ),
    "seated_turn_in": (
        ("Turn your foot inward, seated", "بیٹھ کر پاؤں اندر کی طرف موڑیں", "Baith kar paaon andar ki taraf moRein"),
        ("Sit on a chair with the knee bent and your hand on the outer side of the foot.",
         "کرسی پر گھٹنا موڑ کر بیٹھیں اور ہاتھ پاؤں کی باہر کی طرف رکھیں۔", "Kursi par ghutna moR kar baithein aur haath paaon ki bahar ki taraf rakhein."),
        ("Turn the foot and lower leg inward against gentle pressure from your hand.",
         "ہاتھ کے ہلکے دباؤ کے مقابل پاؤں اور ٹانگ کے نچلے حصے کو اندر کی طرف موڑیں۔",
         "Haath ke halkay dabao ke muqabil paaon aur tang ke nichlay hissay ko andar ki taraf moRein."),
    ),
    "seated_turn_out": (
        ("Turn your foot outward, seated", "بیٹھ کر پاؤں باہر کی طرف موڑیں", "Baith kar paaon bahar ki taraf moRein"),
        ("Sit on a chair with the knee bent and your hand on the inner side of the foot.",
         "کرسی پر گھٹنا موڑ کر بیٹھیں اور ہاتھ پاؤں کی اندر کی طرف رکھیں۔", "Kursi par ghutna moR kar baithein aur haath paaon ki andar ki taraf rakhein."),
        ("Turn the foot and lower leg outward against gentle pressure from your hand.",
         "ہاتھ کے ہلکے دباؤ کے مقابل پاؤں اور ٹانگ کے نچلے حصے کو باہر کی طرف موڑیں۔",
         "Haath ke halkay dabao ke muqabil paaon aur tang ke nichlay hissay ko bahar ki taraf moRein."),
    ),
    # ---- ankle
    "heel_walk": (
        ("Walk on your heels", "ایڑیوں کے بل چلیں", "Eriyon ke bal chalein"),
        ("Stand beside a wall and hold it.", "دیوار کے ساتھ کھڑے ہوں اور اسے پکڑ لیں۔", "Deewar ke saath khaRay hon aur isay pakaR lein."),
        ("Walk a few steps on your heels, holding the wall.",
         "دیوار کو پکڑے ہوئے ایڑیوں کے بل چند قدم چلیں۔", "Deewar ko pakRay huay eriyon ke bal chand qadam chalein."),
    ),
    "standing_calf_raise": (
        ("Rise onto your toes, standing", "کھڑے ہو کر پنجوں کے بل اوپر اٹھیں", "KhaRay ho kar panjon ke bal oopar uthein"),
        ("Stand facing a wall and hold it, with your knees straight.",
         "دیوار کی طرف منہ کر کے کھڑے ہوں، اسے پکڑیں اور گھٹنے سیدھے رکھیں۔", "Deewar ki taraf munh kar ke khaRay hon, isay pakRein aur ghutnay seedhay rakhein."),
        ("Rise up on your toes, then lower slowly.", "پنجوں کے بل اوپر اٹھیں، پھر آہستہ سے نیچے آئیں۔", "Panjon ke bal oopar uthein, phir aahista se neeche aayein."),
    ),
    "seated_calf_raise": (
        ("Lift your heels, seated", "بیٹھ کر ایڑیاں اوپر اٹھائیں", "Baith kar eriyan oopar uthayein"),
        ("Sit on a chair with your knees bent and your feet flat on the floor.",
         "کرسی پر گھٹنے موڑ کر بیٹھیں اور پاؤں فرش پر سیدھے رکھیں۔", "Kursi par ghutnay moR kar baithein aur paaon farsh par seedhay rakhein."),
        ("Lift your heels off the floor, then lower slowly.",
         "ایڑیاں فرش سے اوپر اٹھائیں، پھر آہستہ سے نیچے لائیں۔", "Eriyan farsh se oopar uthayein, phir aahista se neeche layein."),
    ),
    "sole_out_against_hand": (
        ("Turn your foot outward", "پاؤں کو باہر کی طرف موڑیں", "Paaon ko bahar ki taraf moRein"),
        ("Sit on a chair with your hand on the outer side of your foot.",
         "کرسی پر بیٹھیں اور ہاتھ پاؤں کی باہر کی طرف رکھیں۔", "Kursi par baithein aur haath paaon ki bahar ki taraf rakhein."),
        ("Turn the sole of your foot outward against gentle pressure from your hand.",
         "ہاتھ کے ہلکے دباؤ کے مقابل پاؤں کے تلوے کو باہر کی طرف موڑیں۔", "Haath ke halkay dabao ke muqabil paaon ke talway ko bahar ki taraf moRein."),
    ),
    "sole_in_against_hand": (
        ("Turn your foot inward", "پاؤں کو اندر کی طرف موڑیں", "Paaon ko andar ki taraf moRein"),
        ("Sit on a chair with your hand on the inner side of your foot.",
         "کرسی پر بیٹھیں اور ہاتھ پاؤں کی اندر کی طرف رکھیں۔", "Kursi par baithein aur haath paaon ki andar ki taraf rakhein."),
        ("Turn the sole of your foot inward against gentle pressure from your hand.",
         "ہاتھ کے ہلکے دباؤ کے مقابل پاؤں کے تلوے کو اندر کی طرف موڑیں۔", "Haath ke halkay dabao ke muqabil paaon ke talway ko andar ki taraf moRein."),
    ),
    "toe_curl": (
        ("Curl your toes", "پاؤں کی انگلیاں موڑیں", "Paaon ki ungliyan moRein"),
        ("Sit on a chair with your foot flat on the floor.", "کرسی پر بیٹھیں اور پاؤں فرش پر سیدھا رکھیں۔", "Kursi par baithein aur paaon farsh par seedha rakhein."),
        ("Curl your toes down against the floor, then lift them up.",
         "پاؤں کی انگلیاں فرش کی طرف موڑیں، پھر انہیں اوپر اٹھائیں۔", "Paaon ki ungliyan farsh ki taraf moRein, phir unhein oopar uthayein."),
    ),
    # ---- lumbar
    "standing_back_arch": (
        ("Lean back a little", "تھوڑا سا پیچھے جھکیں", "Thora sa peechay jhukein"),
        ("Stand next to a wall with your feet apart and your hands on your lower back.",
         "دیوار کے پاس پاؤں کھول کر کھڑے ہوں اور ہاتھ کمر کے نچلے حصے پر رکھیں۔",
         "Deewar ke paas paaon khol kar khaRay hon aur haath kamar ke nichlay hissay par rakhein."),
        ("Gently lean backward a little, then return.", "آہستہ سے تھوڑا سا پیچھے جھکیں، پھر واپس آئیں۔", "Aahista se thora sa peechay jhukein, phir wapas aayein."),
    ),
    "standing_side_bend": (
        ("Bend to the side", "ایک طرف جھکیں", "Aik taraf jhukein"),
        ("Stand next to a wall or chair with your feet apart.", "دیوار یا کرسی کے پاس پاؤں کھول کر کھڑے ہوں۔", "Deewar ya kursi ke paas paaon khol kar khaRay hon."),
        ("Slide one hand down the side of your leg, then the other side.",
         "ایک ہاتھ کو ٹانگ کے ساتھ نیچے سرکائیں، پھر دوسری طرف۔", "Aik haath ko tang ke saath neeche sarkayein, phir doosri taraf."),
    ),
    "seated_knee_lift": (
        ("Lift your knee, seated", "بیٹھ کر اپنا گھٹنا اوپر اٹھائیں", "Baith kar apna ghutna oopar uthayein"),
        ("Sit upright on a chair.", "کرسی پر سیدھے بیٹھیں۔", "Kursi par seedhay baithein."),
        ("Lift the knee of the painful side toward your chest, then lower it.",
         "دردناک طرف کا گھٹنا سینے کی طرف اٹھائیں، پھر نیچے لائیں۔", "Dardnaak taraf ka ghutna seenay ki taraf uthayein, phir neeche layein."),
    ),
    "bridge": (
        ("Lift your hips, lying down", "لیٹ کر کولہے اوپر اٹھائیں", "Late kar kolhay oopar uthayein"),
        ("Lie on your back with your knees bent and your feet flat on the floor.",
         "پیٹھ کے بل لیٹیں، گھٹنے موڑیں اور پاؤں فرش پر سیدھے رکھیں۔", "Peeth ke bal letein, ghutnay moRein aur paaon farsh par seedhay rakhein."),
        ("Lift your hips off the floor, then lower slowly.", "کولہے فرش سے اوپر اٹھائیں، پھر آہستہ سے نیچے لائیں۔", "Kolhay farsh se oopar uthayein, phir aahista se neeche layein."),
    ),
    "side_lying_leg_lift": (
        ("Lift your top leg, lying on your side", "پہلو کے بل لیٹ کر اوپر والی ٹانگ اٹھائیں", "Pehlu ke bal late kar oopar wali tang uthayein"),
        ("Lie on your side with the painful side up.", "پہلو کے بل لیٹیں، دردناک طرف اوپر رکھیں۔", "Pehlu ke bal letein, dardnaak taraf oopar rakhein."),
        ("Lift the top leg straight up, then lower slowly.", "اوپر والی ٹانگ سیدھی اوپر اٹھائیں، پھر آہستہ سے نیچے لائیں۔", "Oopar wali tang seedhi oopar uthayein, phir aahista se neeche layein."),
    ),
    "seated_leg_turn_out": (
        ("Turn your thigh outward, seated", "بیٹھ کر ران کو باہر کی طرف موڑیں", "Baith kar raan ko bahar ki taraf moRein"),
        ("Sit on a chair with your hand on the outer side of your knee.",
         "کرسی پر بیٹھیں اور ہاتھ گھٹنے کی باہر کی طرف رکھیں۔", "Kursi par baithein aur haath ghutnay ki bahar ki taraf rakhein."),
        ("Turn your foot inward so your thigh turns outward, against your hand's pressure on the knee.",
         "پاؤں کو اندر کی طرف موڑیں تاکہ ران باہر کی طرف مڑے، گھٹنے پر ہاتھ کے دباؤ کے مقابل۔",
         "Paaon ko andar ki taraf moRein taake raan bahar ki taraf moRay, ghutnay par haath ke dabao ke muqabil."),
    ),
}

# One sentence of a safety note -> (ur, roman). The English note stays in selfPerform.safetyNote; `caution` holds the same note in three languages.
NOTE_SENTENCES = {
    "Move only as far as comfortable.": ("صرف اتنا حرکت کریں جتنا آرام دہ ہو۔", "Sirf itna hilayein jitna araam deh ho."),
    "Stop if pain is sharp or severe, or if you feel numbness or tingling.":
        ("شدید یا تیز درد ہو، یا سن پن یا جھنجھناہٹ محسوس ہو تو رک جائیں۔", "Tez ya shadeed dard ho, ya sunn pan ya jhunjhunahat mehsoos ho to ruk jayein."),
    "Hold a wall or a sturdy chair so you cannot fall.":
        ("دیوار یا مضبوط کرسی کو پکڑیں تاکہ آپ گر نہ سکیں۔", "Deewar ya mazboot kursi ko pakRein taake aap gir na sakein."),
    "Do not do this if you feel dizzy or cannot stand safely.":
        ("اگر چکر آئے یا آپ محفوظ طریقے سے کھڑے نہ ہو سکیں تو یہ نہ کریں۔", "Agar chakkar aaye ya aap mehfooz tareeqay se khaRay na ho sakein to yeh na karein."),
    "Do not do this if you feel unsteady.":
        ("اگر آپ کو ڈگمگاہٹ محسوس ہو تو یہ نہ کریں۔", "Agar aap ko dagmagahat mehsoos ho to yeh na karein."),
    "Lean back only a little.": ("صرف تھوڑا سا پیچھے جھکیں۔", "Sirf thora sa peechay jhukein."),
    "Slide your hand down only as far as is comfortable.":
        ("ہاتھ کو صرف اتنا نیچے سرکائیں جتنا آرام دہ ہو۔", "Haath ko sirf itna neeche sarkayein jitna araam deh ho."),
    "Lift only a little way and lower slowly.":
        ("صرف تھوڑا سا اٹھیں اور آہستہ سے نیچے آئیں۔", "Sirf thora sa uthein aur aahista se neeche aayein."),
}

# Zone label (English) -> (ur, roman). Keyed by the English label so the same words are translated once.
ZONE_LABELS = {
    "Front of the thigh": ("ران کا اگلا حصہ", "Raan ka agla hissa"),
    "Outer thigh": ("ران کا بیرونی حصہ", "Raan ka beroni hissa"),
    "Inner thigh": ("ران کا اندرونی حصہ", "Raan ka andaroni hissa"),
    "Back of the thigh": ("ران کا پچھلا حصہ", "Raan ka pichla hissa"),
    "Front of the knee": ("گھٹنے کا اگلا حصہ", "Ghutnay ka agla hissa"),
    "Inside of the knee": ("گھٹنے کے اندر کی طرف", "Ghutnay ke andar ki taraf"),
    "Outside of the knee": ("گھٹنے کے باہر کی طرف", "Ghutnay ke bahar ki taraf"),
    "Back of the knee": ("گھٹنے کا پچھلا حصہ", "Ghutnay ka pichla hissa"),
    "Calf": ("پنڈلی", "Pindli"),
    "Ankle or heel": ("ٹخنہ یا ایڑی", "Takhna ya eri"),
    "It spreads or travels up or down the leg": ("درد ٹانگ میں اوپر یا نیچے کی طرف پھیلتا ہے", "Dard tang mein oopar ya neeche ki taraf phailta hai"),
    "It spreads or travels down the leg": ("درد ٹانگ میں نیچے کی طرف پھیلتا ہے", "Dard tang mein neeche ki taraf phailta hai"),
    "Somewhere else": ("کہیں اور", "Kahin aur"),
    "Front of the shin": ("ٹانگ کی اگلی ہڈی", "Tang ki agli haddi"),
    "Front of the ankle": ("ٹخنے کا اگلا حصہ", "Takhnay ka agla hissa"),
    "Top of the foot": ("پاؤں کا اوپر والا حصہ", "Paaon ka oopar wala hissa"),
    "Back of the calf": ("پنڈلی کا پچھلا حصہ", "Pindli ka pichla hissa"),
    "Back of the heel or Achilles tendon": ("ایڑی کا پچھلا حصہ یا اکیلیز ٹینڈن", "Eri ka pichla hissa ya Achilles tendon"),
    "Inside of the ankle": ("ٹخنے کا اندرونی حصہ", "Takhnay ka andaroni hissa"),
    "Outside of the ankle": ("ٹخنے کا بیرونی حصہ", "Takhnay ka beroni hissa"),
    "Sole of the foot": ("پاؤں کا تلوا", "Paaon ka talwa"),
    "Outer side of the lower leg": ("ٹانگ کے نچلے حصے کی باہر کی طرف", "Tang ke nichlay hissay ki bahar ki taraf"),
    "Inner side of the lower leg": ("ٹانگ کے نچلے حصے کی اندر کی طرف", "Tang ke nichlay hissay ki andar ki taraf"),
    "Outer edge of the foot": ("پاؤں کا باہر والا کنارہ", "Paaon ka bahar wala kinara"),
    "Arch of the foot": ("پاؤں کی محراب", "Paaon ki mehraab"),
    "Underside of the toes": ("انگلیوں کا نچلا حصہ", "Ungliyon ka nichla hissa"),
    "Low back, in the middle": ("کمر کا نچلا حصہ، بیچ میں", "Kamar ka nichla hissa, beech mein"),
    "Low back, on the painful side": ("کمر کا نچلا حصہ، دردناک طرف", "Kamar ka nichla hissa, dardnaak taraf"),
    "Low back": ("کمر کا نچلا حصہ", "Kamar ka nichla hissa"),
    "Buttock": ("کولہا", "Kolha"),
    "Outer hip": ("کولہے کا باہر والا حصہ", "Kolhay ka bahar wala hissa"),
    "Groin or front of the hip": ("پیڑو یا کولہے کا اگلا حصہ", "Pairoo ya kolhay ka agla hissa"),
    "Below the knee": ("گھٹنے سے نیچے", "Ghutnay se neeche"),
    "Foot or toes": ("پاؤں یا انگلیاں", "Paaon ya ungliyan"),
}
