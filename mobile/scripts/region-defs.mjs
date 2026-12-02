// Data for the 12 non-shoulder regions: which pack regions and structures belong to a region, which sub-region each structure
// falls in (NAME RULES only, no geometry), where the joint anchor is (measured from the pack, per sex), and the point-to-sub-region
// boxes used by subRegionFromPoint. Read by scripts/build-region-maps.mjs. The shoulder keeps its own builder (build-region-map.mjs)
// so its output stays byte-identical.
//
// EVERYTHING HERE IS "draft, awaiting clinician review". Anatomical placements are textbook-by-name, boxes and radii are
// software policy / to confirm. Urdu and Roman Urdu labels need a native speaker's review.
export const REVIEW = 'draft, awaiting clinician review';

const L = (en, ur, roman) => ({ en, ur, roman });
export const GENERIC = {
  front: L('front', 'سامنے', 'samne'),
  back: L('back', 'پیچھے', 'peeche'),
  top: L('top', 'اوپر', 'upar'),
  bottom: L('bottom', 'نیچے', 'neeche'),
  inner: L('inner side', 'اندرونی طرف', 'andar ki taraf'),
  outer: L('outer side', 'بیرونی طرف', 'bahar ki taraf'),
  left: L('left side', 'بائیں طرف', 'bayan taraf'),
  right: L('right side', 'دائیں طرف', 'dayan taraf'),
};

/** Region names: "Right knee" style labels are built from `name` + side word. */
export const NAMES = {
  knee: L('knee', 'گھٹنا', 'ghutna'),
  lumbar: L('lower back', 'کمر کا نچلا حصہ', 'kamar ka nichla hissa'),
  ankle: L('ankle', 'ٹخنہ', 'takhna'),
  neck: L('neck', 'گردن', 'gardan'),
  hip: L('hip', 'کولہا', 'kulha'),
  elbow: L('elbow', 'کہنی', 'kohni'),
  wrist: L('wrist', 'کلائی', 'kalai'),
  chest: L('chest', 'سینہ', 'seena'),
  abdomen: L('abdomen', 'پیٹ', 'pait'),
  calf: L('calf', 'پنڈلی', 'pindli'),
  forearm: L('forearm', 'بازو کا نچلا حصہ', 'bazu ka nichla hissa'),
  head: L('head and jaw', 'سر اور جبڑا', 'sar aur jabra'),
};
export const SIDE_WORD = { right: L('Right', 'دایاں', 'Dayan'), left: L('Left', 'بایاں', 'Bayan') };
// Native review ZD-8 (Zaid): these regions take the oblique form of the side word. Other regions keep SIDE_WORD.
export const SIDE_WORD_BY_REGION = {
  elbow: { right: L('Right', 'دائیں', 'Daayin'), left: L('Left', 'بائیں', 'Baayin') },
  wrist: { right: L('Right', 'دائیں', 'Daayin'), left: L('Left', 'بائیں', 'Baayin') },
  calf: { right: L('Right', 'دائیں', 'Daayin'), left: L('Left', 'بائیں', 'Baayin') },
  forearm: { right: L('Right', 'دائیں', 'Daayein'), left: L('Left', 'بائیں', 'Baayein') },
};

// ---- boxes: [id, u, v, w] relative to the anchor. u = outward (sided) or the patient's left (midline), v = up, w = front. null = open. ----
const O = null;
const generic = (bu = 0.04, bv = 0.05, midline = false) => [
  ...(midline
    ? [['left', [bu, O], [-bv, bv], O], ['right', [O, -bu], [-bv, bv], O]]
    : [['inner', [O, -bu], [-bv, bv], O], ['outer', [bu, O], [-bv, bv], O]]),
  ['top', O, [bv, O], O],
  ['bottom', O, [O, -bv], O],
  ['front', [-bu, bu], [-bv, bv], [0, O]],
  ['back', [-bu, bu], [-bv, bv], [O, 0]],
];

// Zaid's zone ids (shared/pain_zones_*.json) become the sub-region ids of knee, ankle and lumbar. Boxes in metres from the anchor.
const KNEE_BOXES = [
  ['knee_inner', [O, -0.04], [-0.05, 0.05], O],
  ['knee_outer', [0.04, O], [-0.05, 0.05], O],
  ['knee_front', [-0.04, 0.04], [-0.05, 0.05], [0.0, O]],
  ['knee_back', [-0.04, 0.04], [-0.05, 0.05], [O, 0.0]],
  ['inner_thigh', [O, -0.035], [0.05, 0.4], O],
  ['outer_thigh', [0.035, O], [0.05, 0.4], O],
  ['front_thigh', [-0.035, 0.035], [0.05, 0.4], [0.01, O]],
  ['back_thigh', [-0.035, 0.035], [0.05, 0.4], [O, 0.01]],
  ['calf', O, [-0.3, -0.05], O],
  ['ankle_heel', O, [O, -0.3], O],
];
const ANKLE_BOXES = [
  ['inner_ankle', [O, -0.03], [-0.03, 0.04], [-0.04, 0.04]],
  ['outer_ankle', [0.03, O], [-0.03, 0.04], [-0.04, 0.04]],
  ['achilles', [-0.03, 0.03], [-0.01, 0.12], [O, -0.03]],
  ['ankle_front', [-0.03, 0.03], [-0.02, 0.08], [-0.03, 0.04]],
  ['top_of_foot', [-0.04, 0.04], [-0.06, 0.03], [0.04, 0.2]],
  ['outer_foot', [0.04, O], [-0.06, 0.03], [0.0, 0.2]],
  ['arch_of_foot', [O, -0.02], [O, -0.03], [0.0, 0.12]],
  ['toes_underside', O, [O, -0.03], [0.12, O]],
  ['sole_of_foot', O, [O, -0.03], O],
  ['outer_lower_leg', [0.03, O], [0.08, 0.35], O],
  ['inner_lower_leg', [O, -0.03], [0.08, 0.35], O],
  ['shin_front', [-0.03, 0.03], [0.08, 0.35], [-0.01, O]],
  ['calf_back', [-0.03, 0.03], [0.1, 0.35], [O, -0.01]],
];
const LUMBAR_BOXES = [
  ['low_back_centre', [-0.04, 0.04], [-0.08, 0.1], [O, 0]],
  ['low_back_side', [0.04, O], [-0.08, 0.1], [O, 0]],
  ['low_back_side', [O, -0.04], [-0.08, 0.1], [O, 0]],
  ['buttock', O, [-0.22, -0.08], [O, 0]],
  ['outer_hip', [0.09, O], [-0.22, -0.08], O],
  ['outer_hip', [O, -0.09], [-0.22, -0.08], O],
  ['groin_front_hip', O, [-0.25, -0.1], [0.04, O]],
  ['front_thigh', O, [O, -0.25], [0.04, O]],
  ['back_thigh', O, [O, -0.22], [O, 0]],
];

// ---- anchors: measured from the pack, per sex ----
// sel: regex on the structure name (lower case, side removed). pack: a pack region name instead. layer: 'bone' to keep bones only.
// x/y/z: a fraction 0..1 of the matched meshes' bounding box (x runs from the outer edge to the inner edge for a sided region). off: metres.
// Only RIGHT-side meshes are measured for a sided region; the left anchor is the mirror image.
const A = (sel, x, y, z, off = [0, 0, 0], extra = {}) => ({ sel, x, y, z, off, ...extra });

export const REGION_DEFS = {
  knee: {
    sided: true,
    packRegions: ['knee'],
    // thigh, shin and calf structures the knee zones refer to (the tapped area is the thigh and the calf as well as the joint)
    extra: /^(rectus femoris|vastus |biceps femoris|long head of biceps femoris|short head of biceps femoris|semitendinosus|semimembranosus|sartorius|gracilis|tensor fasciae latae|fascia lata|femur$|popliteus|tibia$|fibula$|lateral head of gastrocnemius|medial head of gastrocnemius|fibular collateral|superficial part of tibial collateral|deep part of tibial collateral|adductor magnus|adductor longus|popliteofibular)/,
    zoneFile: 'pain_zones_knee.json', zonePrefix: 'knee.', muscleKey: 'knee',
    rules: [
      ['patella', /^patella$/, ['knee_front']],
      ['femur', /^femur$/, ['front_thigh', 'back_thigh', 'inner_thigh', 'outer_thigh', 'knee_front', 'knee_back', 'knee_inner', 'knee_outer']],
      ['tibia', /^tibia$/, ['calf', 'knee_front', 'knee_inner', 'knee_outer']],
      ['fibula', /^fibula$/, ['calf', 'knee_outer']],
      ['cruciate', /cruciate ligament/, ['knee_front', 'knee_back']],
      ['medial-knee', /medial meniscus|medial patellar retinaculum|tibial collateral/, ['knee_inner']],
      ['lateral-knee', /lateral meniscus|lateral patellar retinaculum|fibular collateral/, ['knee_outer']],
      ['posterior-knee', /oblique popliteal|posterior meniscotibial|popliteofibular/, ['knee_back']],
      ['anterior-knee', /infrapatellar|meniscopatellar|transverse ligament of knee|anterior meniscotibial/, ['knee_front']],
      ['capsule', /articular capsule of knee/, ['knee_front', 'knee_back', 'knee_inner', 'knee_outer']],
      ['fascia-lata', /^fascia lata$/, ['outer_thigh']],
      ['adductors', /^adductor (magnus|longus)/, ['inner_thigh']],
    ],
    subRegionIds: ['front_thigh', 'back_thigh', 'inner_thigh', 'outer_thigh', 'knee_front', 'knee_back', 'knee_inner', 'knee_outer', 'calf', 'ankle_heel'],
    anchor: A(/^patella$/, 0.5, 0.5, 0.5, [0, 0, -0.03]),
    radius: 0.4, boxes: KNEE_BOXES, camera: { offset: [-0.45, 0.1, 1.3], zoom: 1, fov: 45 },
  },
  ankle: {
    sided: true,
    packRegions: ['ankle_foot'],
    extra: /^(tibialis anterior|tibialis posterior|extensor digitorum longus|extensor hallucis longus|flexor digitorum longus|flexor hallucis longus|flexor digitorum brevis$|extensor digitorum brevis$|fibularis |lateral head of gastrocnemius|medial head of gastrocnemius|soleus|tibia$|fibula$|anterior tibiofibular|transverse tibiofibular|calcaneofibular)/,
    // the pack tags the HAND's "abductor digiti minimi" as ankle_foot; the foot's own muscle is "abductor digiti minimi of foot" and stays
    exclude: /^abductor digiti minimi$/,
    zoneFile: 'pain_zones_ankle.json', zonePrefix: 'ankle.', muscleKey: 'ankle',
    rules: [
      ['tibia', /^tibia$/, ['shin_front', 'inner_lower_leg', 'inner_ankle']],
      ['fibula', /^fibula$/, ['outer_lower_leg', 'outer_ankle']],
      ['talus', /^talus$/, ['ankle_front', 'inner_ankle', 'outer_ankle']],
      ['calcaneus', /^calcaneus$/, ['achilles', 'sole_of_foot']],
      ['calcaneal-tendon', /calcaneal tendon/, ['achilles']],
      ['lateral-ligaments', /talofibular|calcaneofibular|lateral talocalcaneal|anterior tibiofibular|transverse tibiofibular/, ['outer_ankle']],
      ['medial-ligaments', /tibiocalcaneal|tibionavicular|medial talocalcaneal/, ['inner_ankle']],
      ['posterior-ligaments', /posterior talocalcaneal|talocalcaneal interosseus/, ['achilles', 'inner_ankle', 'outer_ankle']],
      ['fifth-metatarsal', /^5th metatarsal/, ['outer_foot', 'top_of_foot']],
      ['metatarsals', /^[1-4](st|d|rd|th) metatarsal/, ['top_of_foot']],
      ['phalanges', /phalanx/, ['top_of_foot', 'toes_underside']],
      ['cuboid', /^cuboid bone/, ['top_of_foot', 'outer_foot']],
      ['inner-tarsals', /navicular bone|cuneiform bone/, ['top_of_foot', 'arch_of_foot']],
      ['dorsal', /^dorsal |dorsal$/, ['top_of_foot']],
      ['plantar', /plantar/, ['sole_of_foot']],
      ['long-plantar', /long plantar ligament/, ['sole_of_foot', 'arch_of_foot']],
      ['spring-ligament', /calcaneonavi/, ['arch_of_foot']],
      ['calcaneocuboid', /calcaneocuboid/, ['outer_foot', 'sole_of_foot']],
      ['talonavicular', /talonavicular/, ['top_of_foot', 'inner_ankle']],
      ['sesamoids', /sesamoid/, ['toes_underside']],
      ['small-foot-ligaments', /interosseus ligament|metatarsal interosseus/, ['top_of_foot']],
      ['deep-transverse', /deep transverse metatarsal/, ['sole_of_foot', 'toes_underside']],
      ['sinus-tarsi', /anterior talocalcaneal/, ['outer_ankle']],
      ['great-toe-capsule', /interphalangeal joint of great toe/, ['toes_underside']],
      ['digiti-minimi', /abductor digiti minimi/, ['outer_foot', 'sole_of_foot']],
      // ZD-5 question 5 (Zaid, 2026-12-01)
      ['toe-joints', /^(articular capsules of (distal|proximal) interphalangeal joints|collateral interphalangeal ligaments) of foot$/, ['toes_underside']],
      ['front-ankle-ligaments', /^anterior (talofibular|tibiofibular)/, ['ankle_front']],
      // foot muscles the pack tags forearm_wrist
      ['short-toe-flexor', /^flexor digitorum brevis$/, ['sole_of_foot']],
      ['short-toe-extensor', /^extensor digitorum brevis$/, ['top_of_foot']],
      ['fibularis-tertius', /fibularis tertius/, ['ankle_front', 'outer_lower_leg']],
      ['foot-muscles', /of foot$|abductor hallucis|flexor hallucis brevis|extensor hallucis brevis|lumbrical|interossei muscles/, ['sole_of_foot']],
    ],
    subRegionIds: ['shin_front', 'ankle_front', 'top_of_foot', 'calf_back', 'achilles', 'inner_ankle', 'outer_ankle', 'sole_of_foot', 'outer_lower_leg', 'outer_foot', 'inner_lower_leg', 'arch_of_foot', 'toes_underside'],
    anchor: A(/^talus$/, 0.5, 0.5, 0.5),
    radius: 0.4, boxes: ANKLE_BOXES, camera: { offset: [-0.4, 0.15, 1.1], zoom: 1, fov: 45 },
  },
  lumbar: {
    sided: false,
    packRegions: ['lower_back_spine'],
    extra: /^(gluteus (maximus|medius|minimus)|piriformis|psoas|iliacus|hip bone|sacro ?iliac|iliolumbar|iliocostalis lumborum|longissimus thoracis|quadratus lumborum|multifidus|latissimus dorsi)/,
    // the pack's spine region holds the WHOLE spine; the lower-back map keeps the lumbar and sacral levels and drops the neck and chest levels
    exclude: /^intervertebral disc (c|t)\d|colli|capitis|cervicis|interspinales thoracis|intertransversarii (colli|thoracis)|rotatores thoracis|semispinalis|spinalis thoracis|transversus thoracis|^t(\d+)?( generated.*)?$|^t\d+$|^c\d/,
    zoneFile: 'pain_zones_lumbar.json', zonePrefix: 'lumbar.', muscleKey: 'lumbar',
    rules: [
      ['latissimus', /latissimus dorsi/, ['low_back_side']],
      ['vertebrae', /^(l[1-5]|vertebra|sacrum|coccyx)\b|lumbar vertebra/, ['low_back_centre']],
      ['spinal-ligaments', /supraspinous|interspinous|iliolumbar|ligamentum flavum|longitudinal ligament/, ['low_back_centre']],
      ['sacroiliac', /sacro ?iliac/, ['buttock', 'low_back_side']],
      ['lumbar-discs', /^intervertebral disc (l\d|t12 l1)|nucleus pulposus/, ['low_back_centre']],
      ['lumbar-small-muscles', /interspinales lumborum|intertransversarii lumborum/, ['low_back_centre', 'low_back_side']],
      ['sacrospinous', /sacrospinous/, ['low_back_centre', 'buttock']],
      ['pelvic-floor', /coccygeus|iliococcygeus/, ['buttock']],
      ['gluteus-minimus', /gluteus minimus/, ['buttock', 'outer_hip']],
      ['hip-bone', /^hip bone/, ['buttock', 'outer_hip', 'groin_front_hip']],
      ['iliolumbar-side', /iliolumbar ligament/, ['low_back_side']], // ZD-5 question 5 (Zaid, 2026-12-01)
    ],
    subRegionIds: ['low_back_centre', 'low_back_side', 'buttock', 'back_thigh', 'outer_hip', 'groin_front_hip', 'front_thigh'],
    anchor: A(/^l[1-5]$/, 0.5, 0.5, 0.5),
    radius: 0.45, boxes: LUMBAR_BOXES, camera: { offset: [0, 0.1, -1.6], zoom: 1, fov: 45 },
  },
  hip: {
    sided: true,
    packRegions: ['hip_glute'],
    extra: /^(psoas|iliacus|pectineus|rectus femoris|sartorius|tensor fasciae latae|fascia lata$|gracilis|adductor |femur$|obturator|gemell|quadratus femoris|piriformis)/,
    // the pack tags "adductor pollicis longus" as thigh; its meshes are out on the arm (the "adductor " rule above would take it)
    exclude: /^adductor pollicis/,
    rules: [
      ['glutes', /^gluteus (maximus|medius|minimus)/, ['back', 'outer']],
      ['deep-rotators', /piriformis|obturator|gemell|quadratus femoris/, ['back']],
      ['front-flexors', /psoas|iliacus|pectineus|rectus femoris|sartorius/, ['front']],
      ['tfl', /tensor fasciae latae/, ['outer', 'front']],
      ['fascia-lata', /^fascia lata$/, ['outer']],
      ['adductors', /adductor|gracilis/, ['inner']],
      ['hip-bone', /^hip bone/, ['front', 'back', 'outer', 'inner']],
      ['femur', /^femur$/, ['outer', 'front']],
      ['pubic', /pubic|interpubic/, ['front', 'inner']],
      ['hip-capsule', /iliofemoral|ischiofemoral|pubofemoral|acetabul|ligament of head of femur|articular capsule of hip/, ['front', 'back', 'inner']],
    ],
    subRegionIds: ['front', 'back', 'inner', 'outer', 'top', 'bottom'],
    anchor: A(/^hip bone$/, 0.38, 0.3, 0.5, [0, 0, 0], { layer: 'bone' }),
    radius: 0.25, boxes: generic(0.05, 0.06), camera: { offset: [-0.5, 0.1, 1.3], zoom: 1, fov: 45 },
  },
  elbow: {
    sided: true,
    packRegions: ['elbow'],
    // many muscle names start with the head ("long head of biceps brachii"), so those are listed too
    extra: /^(biceps brachii|brachialis|triceps brachii|(long|short|medial|lateral) head of (biceps|triceps) brachii|(superficial|deep|humeral|ulnar) head of pronator teres|extensor digitorum$|brachioradialis|pronator teres|anconeus|humerus$|radius$|ulna$|supinator|flexor carpi|extensor carpi radialis|(humeral|ulnar) head of (flexor|extensor) carpi ulnaris|palmaris longus)/,
    // the pack tags the wrist's collateral ligaments as elbow; they sit at the wrist and stay in the wrist map
    exclude: /of wrist joint/,
    rules: [
      ['extensor-carpi-ulnaris', /head of extensor carpi ulnaris/, ['outer']],
      ['extensor-digitorum', /^extensor digitorum$/, ['outer']], // narrowing_elbow: outer
      ['palmaris-longus', /palmaris longus/, ['inner']],
      ['front-flexors', /biceps brachii|brachialis|pronator teres/, ['front']],
      ['triceps', /triceps brachii|anconeus/, ['back']],
      ['outer-forearm', /brachioradialis|extensor carpi radialis|supinator|radial collateral|annular/, ['outer']],
      ['inner-forearm', /flexor carpi|ulnar collateral|pronator teres/, ['inner']],
      ['humerus', /^humerus$/, ['front', 'back', 'inner', 'outer', 'top']],
      ['radius', /^radius$/, ['outer', 'bottom']],
      ['ulna', /^ulna$|^ulnar$/, ['back', 'inner', 'bottom']],
      ['capsule', /articular capsule of elbow|elbow joint/, ['front', 'back', 'inner', 'outer']],
    ],
    subRegionIds: ['front', 'back', 'inner', 'outer', 'top', 'bottom'],
    anchor: A(/^humerus$/, 0.5, 0.02, 0.5),
    radius: 0.2, boxes: generic(0.03, 0.04), camera: { offset: [-0.4, 0.05, 1.0], zoom: 1, fov: 45 },
  },
  neck: {
    sided: false,
    packRegions: ['neck_cervical'],
    extra: /^(sternocleidomastoid|scalen|longissimus capitis|longus colli|longus capitis|splenius|semispinalis (capitis|cervicis)|levator scapulae|rectus capitis|obliquus capitis|digastric|sternohyoid|sternothyroid|thyrohyoid|omohyoid|descending part of trapezius|platysma|nuchal ligament)/,
    rules: [
      ['scm', /sternocleidomastoid/, ['front', '@side']],
      ['scalenes', /scalen/, ['@side']],
      ['longissimus-capitis', /longissimus capitis/, ['back', '@side']],
      ['prevertebral', /longus colli|longus capitis|hyoid|thyrohyoid|sternothyroid|digastric/, ['front']],
      ['posterior-neck', /splenius|semispinalis|rectus capitis|obliquus capitis|levator scapulae/, ['back', '@side']],
      ['upper-trapezius', /descending part of trapezius/, ['back', 'top']], // narrowing_neck trapezius_upper: back_top
      ['platysma', /platysma/, ['front', '@side']],
      ['nuchal-ligament', /nuchal ligament/, ['back']],
      ['thyroid-cartilage', /thyroid cartilage/, ['front']],
      ['cervical-vertebrae', /^(c[1-7]|atlas|axis|vertebra prominens|cervical vertebra)/, ['back']],
    ],
    subRegionIds: ['front', 'back', 'left', 'right', 'top', 'bottom'],
    anchor: A(/^c[3-7]$/, 0.5, 0.5, 0.5),
    radius: 0.16, boxes: generic(0.04, 0.05, true), camera: { offset: [0, 0.05, 1.0], zoom: 1, fov: 45 },
  },
  wrist: {
    sided: true,
    packRegions: [],
    extra: /^(abductor digiti minimi$|abductor pollicis brevis|opponens pollicis|(flexor|opponens) digiti minimi of hand|(dorsal|palmar) interossei muscles of hand|lumbricals muscles of hand|palmaris longus|(humeral|ulnar) head of (flexor|extensor) carpi ulnaris|scaphoid|lunate|triquetr|pisiform|trapezium|trapezoid|capitate|hamate|flexor retinaculum|extensor retinaculum|palmar radiocarpal|dorsal radiocarpal|radiocarpal|ulnocarpal|radial collateral ligament of wrist|ulnar collateral ligament of wrist|carpal|intercarpal|pisohamate|pisometacarpal|palmar carpometacarpal|dorsal carpometacarpal)/,
    // "trapezoid ligament" is at the collar bone, not the wrist (the "trapezoid" carpal rule would take it)
    exclude: /^trapezoid ligament$/,
    rules: [
      ['carpal-bones', /scaphoid|lunate|triquetr|pisiform|trapezium|trapezoid|capitate|hamate/, ['front', 'back']],
      ['palmar', /palmar|flexor retinaculum|pisohamate|pisometacarpal/, ['front']],
      ['dorsal', /dorsal|extensor retinaculum/, ['back']],
      ['radial-side', /radial collateral/, ['outer']],
      ['ulnar-side', /ulnar collateral|ulnocarpal/, ['inner']],
      // muscle placements follow the subRegion of each muscle in shared/narrowing_wrist.json
      ['thumb-side-muscles', /abductor pollicis brevis|opponens pollicis/, ['outer']],
      ['little-finger-muscles', /(flexor|opponens) digiti minimi of hand|^abductor digiti minimi$/, ['inner']],
      ['interossei', /interossei muscles of hand/, ['front', 'back']],
      ['palm-muscles', /lumbricals muscles of hand|palmaris longus/, ['front']],
      ['flexor-carpi-ulnaris', /head of flexor carpi ulnaris/, ['inner']],
      ['extensor-carpi-ulnaris', /head of extensor carpi ulnaris/, ['inner']],
    ],
    subRegionIds: ['front', 'back', 'inner', 'outer', 'top', 'bottom'],
    anchor: A(/^radius$/, 0.5, 0.0, 0.5, [0, 0.02, 0], { layer: 'bone' }),
    radius: 0.12, boxes: generic(0.03, 0.03), camera: { offset: [-0.3, 0.05, 0.8], zoom: 1, fov: 45 },
  },
  chest: {
    sided: false,
    packRegions: ['chest_ribcage'],
    extra: /^(subclavius|diaphragm|pectoralis|serratus anterior|intercostal|sternum|thoracic vertebra|t[1-9]$|t1[0-2]$)/,
    rules: [
      ['sternum', /^sternum|costal cartilage|sternocostal|xiphoid/, ['front']],
      ['ribs', /(?:^| |$)rib(?:^| |$)|costotransverse|radiate ligament|intra articular ligament of head of rib|^rib|costal/, ['front', 'back', '@side']],
      ['manubrium', /manubrium/, ['front']],
      ['pectorals', /pectoralis/, ['front', '@side']],
      ['subclavius', /subclavius/, ['front', '@side']],
      ['diaphragm', /^diaphragm/, ['bottom']],
      ['intercostals', /intercostal/, ['front', '@side']],
      ['serratus', /serratus anterior/, ['@side']],
      ['thoracic-vertebrae', /^(t[1-9]|t1[0-2])$|^t( generated.*)?$|^t[1-9] generated|thoracic vertebra/, ['back']],
    ],
    subRegionIds: ['front', 'back', 'left', 'right', 'top', 'bottom'],
    anchor: A(/^sternum$/, 0.5, 0.5, 0.5),
    radius: 0.3, boxes: generic(0.06, 0.08, true), camera: { offset: [0, 0.1, 1.5], zoom: 1, fov: 45 },
  },
  abdomen: {
    sided: false,
    packRegions: ['core_abdomen'],
    extra: /^(rectus abdominis|external oblique|internal oblique|transversus abdominis|linea alba|inguinal)/,
    // the pack tags some meshes "core_abdomen" that are not there: eye muscles (head height) and the forearm's oblique cord (on the arm)
    exclude: /(superior|inferior) oblique|oblique cord/,
    rules: [
      ['rectus', /rectus abdominis|linea alba/, ['front']],
      ['obliques', /oblique|transversus abdominis/, ['front', '@side']],
      ['inguinal', /inguinal/, ['front', 'bottom']],
    ],
    subRegionIds: ['front', 'back', 'left', 'right', 'top', 'bottom'],
    anchor: A(null, 0.5, 0.5, 0.5, [0, 0, 0], { pack: 'core_abdomen' }),
    // 0.4, not 0.3: with the lower back's 0.45, a smaller radius gives most taps on the front of the belly to the lower back (software policy / to confirm)
    radius: 0.4, boxes: generic(0.07, 0.07, true), camera: { offset: [0, 0.1, 1.5], zoom: 1, fov: 45 },
  },
  calf: {
    sided: true,
    packRegions: ['lower_leg_calf_shin'],
    extra: /^(plantaris|flexor digitorum longus|extensor digitorum longus)/,
    rules: [
      ['calf-muscles', /gastrocnemius|soleus|plantaris|flexor digitorum longus/, ['back']],
      ['popliteus', /popliteus/, ['back', 'top']],
      ['tibialis-anterior', /tibialis anterior|extensor digitorum longus|fibularis tertius/, ['front']],
      ['tibialis-posterior', /tibialis posterior/, ['back', 'inner']],
      ['fibularis', /fibularis (longus|brevis)/, ['outer']],
      ['tibia', /^tibia$/, ['front', 'inner']],
      ['fibula', /^fibula$/, ['outer']],
      ['calf-ligaments-top', /tibial collateral|fibular head|superior tibiofibular|fibular collateral|popliteofibular/, ['top', 'outer']],
      ['calf-ligaments-bottom', /tibiofibular ligament|calcaneofibular/, ['bottom', 'outer']],
    ],
    subRegionIds: ['front', 'back', 'inner', 'outer', 'top', 'bottom'],
    anchor: A(/gastrocnemius/, 0.5, 0.5, 0.5),
    radius: 0.25, boxes: generic(0.04, 0.1), camera: { offset: [-0.45, 0.05, 1.2], zoom: 1, fov: 45 },
  },
  forearm: {
    sided: true,
    packRegions: ['forearm_wrist'],
    extra: /^(extensor digiti minimi$|extensor indicis|palmaris longus)/,
    // the pack tags the toe flexors and extensors (lower leg and foot) forearm_wrist; they are in the calf and ankle maps
    // "carp" drops the carpal bones and their joints; "carpi" (the wrist flexor and extensor muscles of the forearm) stays
    exclude: /(flexor|extensor) digitorum (longus|brevis)|abductor pollicis brevis|ligament|capsule|retinaculum|scaphoid|lunate|triquetr|pisiform|trapezium|trapezoid|capitate|hamate|carp(?!i (ulnaris|radialis))/,
    rules: [
      ['ulnar-side-muscles', /head of (flexor|extensor) carpi ulnaris/, ['inner']],
      ['flexors', /flexor|pronator|palmaris/, ['front']],
      ['extensors', /extensor|supinator|anconeus|abductor pollicis longus/, ['back']],
      ['brachioradialis', /brachioradialis/, ['outer']],
      ['radial-wrist-extensors', /extensor carpi radialis/, ['outer']], // also 'back' (extensors above): narrowing_forearm says outer_back
      ['interosseus-membrane', /interosseus membrane of forearm/, ['front', 'back']],
      ['distal-radioulnar-disc', /distal radio ulnar/, ['bottom']],
      ['radius', /^radius$/, ['outer', 'front', 'back']],
      ['ulna', /^ulna$|^ulnar$/, ['inner', 'back']],
    ],
    subRegionIds: ['front', 'back', 'inner', 'outer', 'top', 'bottom'],
    anchor: A(/^(radius|ulna|ulnar)/, 0.5, 0.5, 0.5, [0, 0, 0], { layer: 'bone' }),
    radius: 0.22, boxes: generic(0.03, 0.08), camera: { offset: [-0.35, 0.05, 1.0], zoom: 1, fov: 45 },
  },
  head: {
    sided: false,
    packRegions: ['head_face_jaw'],
    // face muscles the packs list as "unmapped"
    extra: /^(frontalis|corrugator supercilii|(orbital|palpebral) part of orbicularis oculi|epicranial aponeurosis)/,
    rules: [
      ['jaw', /mandible|temporomandibular|masseter|temporalis|pterygoid/, ['@side', 'bottom']],
      ['scalp-sheet', /epicranial aponeurosis/, ['top', 'back']],
      ['frontal', /frontal bone|frontalis|procerus|orbicularis oculi|corrugator/, ['front', 'top']],
      ['cranium', /parietal|occipital|temporal bone|cranium|skull|occipitalis/, ['back', 'top', '@side']],
      ['teeth', /incisor|canine|premolar|molar/, ['front', 'bottom']],
      ['jaw-muscles-extra', /digastric|bucinator|buccinator/, ['bottom', 'front']],
      ['face-bones', /maxilla|nasal|ethmoid|lacrimal|palatine|sphenoid|^vome|septal cartilage/, ['front']],
      ['face-muscles', /orbicularis oris|zygomatic|risorius|buccinator|mentalis|nasalis|levator labii|depressor|levator anguli/, ['front']],
    ],
    subRegionIds: ['front', 'back', 'left', 'right', 'top', 'bottom'],
    anchor: A(null, 0.5, 0.5, 0.5, [0, 0, 0], { pack: 'head_face_jaw', layer: 'bone' }),
    radius: 0.2, boxes: generic(0.05, 0.06, true), camera: { offset: [0, 0.05, 1.2], zoom: 1, fov: 45 },
  },
};

export const REGION_ORDER = ['knee', 'ankle', 'lumbar', 'hip', 'elbow', 'neck', 'wrist', 'chest', 'abdomen', 'calf', 'forearm', 'head'];
