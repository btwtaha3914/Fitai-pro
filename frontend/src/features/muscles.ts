export const anatomy: Record<string, [string, string, string]> = {
  "Full body": [
    "Multiple regions",
    "Coordinates the trunk and limbs across several joints.",
    "Browse all exercises or choose a region for more specific matches.",
  ],
  Chest: [
    "Pectoralis major and minor",
    "The major brings the upper arm across the chest. The minor moves the shoulder blade.",
    "Compare flat and incline pressing. Keep each repetition controlled.",
  ],
  Back: [
    "Rhomboids and upper back",
    "Draws the shoulder blades toward the spine and supports posture.",
    "Try rows with a stable torso. Explore the lats and traps separately.",
  ],
  Shoulders: [
    "Deltoids and rotator cuff",
    "Raise and rotate the arm while helping stabilize the shoulder.",
    "Choose a comfortable range and avoid swinging the weight.",
  ],
  Biceps: [
    "Biceps brachii and brachialis",
    "Bend the elbow. The biceps also turns the palm upward.",
    "Start with a light curl and keep the torso still.",
  ],
  Triceps: [
    "Triceps brachii",
    "Straightens the elbow and assists pressing.",
    "Keep your upper arms steady during a pushdown.",
  ],
  Forearms: [
    "Wrist flexors, extensors and rotators",
    "Control the wrist, grip and rotation of the forearm.",
    "Keep the wrist aligned during loaded carries.",
  ],
  Core: [
    "Rectus and transversus abdominis",
    "Flex and brace the trunk to control spinal movement.",
    "Breathe steadily through a plank. Shorten the hold if position slips.",
  ],
  Obliques: [
    "Internal and external obliques",
    "Rotate and side-bend the trunk and resist unwanted rotation.",
    "Practice both sides with controlled motion.",
  ],
  Lats: [
    "Latissimus dorsi",
    "Pulls the upper arm down and back toward the torso.",
    "On pulldowns, guide the elbows toward the ribs.",
  ],
  Traps: [
    "Trapezius",
    "Elevates, retracts, lowers and rotates the shoulder blades.",
    "Let the shoulder blades move naturally without forcing your neck forward.",
  ],
  "Lower back": [
    "Lumbar extensors and quadratus lumborum",
    "Support the spine and assist trunk extension and side bending.",
    "Practice a comfortable unloaded hip hinge before adding weight.",
  ],
  Glutes: [
    "Gluteus maximus and deep hip rotators",
    "Extend and rotate the hip.",
    "Finish a bridge with hip extension and avoid arching the lower back.",
  ],
  Quadriceps: [
    "Rectus femoris and vastus muscles",
    "Straighten the knee. Rectus femoris also assists hip flexion.",
    "Keep your feet planted and knees tracking with your toes in squats.",
  ],
  Hamstrings: [
    "Biceps femoris, semitendinosus and semimembranosus",
    "Bend the knee and help extend the hip.",
    "Use a slow return during curls and hinges.",
  ],
  Adductors: [
    "Adductors and gracilis",
    "Draw the thigh toward the midline.",
    "Begin with a modest range in side lunges.",
  ],
  Abductors: [
    "Gluteus medius, minimus and tensor fasciae latae",
    "Move the thigh outward and steady the pelvis on one leg.",
    "Keep the pelvis steady during side leg raises.",
  ],
  "Hip flexors": [
    "Iliopsoas and sartorius",
    "Bring the thigh toward the torso.",
    "Try a supported march without leaning backward.",
  ],
  Calves: [
    "Gastrocnemius and soleus",
    "Point the foot downward and lift the heel.",
    "Pause at the top of a calf raise and lower slowly.",
  ],
  Shins: [
    "Tibialis anterior and adjacent lower-leg muscles",
    "The anterior group lifts the forefoot. Other lower-leg muscles turn the foot.",
    "Keep the heels down during toe raises.",
  ],
  Neck: [
    "Cervical muscles",
    "Turn, bend and stabilize the head.",
    "Use gentle movement and avoid forcing end positions.",
  ],
  Hands: [
    "Intrinsic hand muscles",
    "Control individual fingers and the thumb.",
    "Use light resistance and release the grip between efforts.",
  ],
  Feet: [
    "Intrinsic foot muscles",
    "Move the toes and help support the arches.",
    "Practice comfortable toe movements with the foot supported.",
  ],
};
export const parts: Record<string, Record<string, string>> = {
  Chest: {
    "Upper chest": "clavicular",
    "Middle chest": "sternocostal",
    "Lower chest": "abdominal",
  },
  Shoulders: {
    "Front deltoid": "clavicular",
    "Side deltoid": "acromial",
    "Rear deltoid": "spinal part",
  },
  Traps: {
    "Upper traps": "descending",
    "Middle traps": "transverse",
    "Lower traps": "ascending",
  },
  Back: { Rhomboids: "rhomboid", "Thoracic extensors": "thoracis" },
  Biceps: { "Long head": "long head", "Short head": "short head" },
  Triceps: {
    "Long head": "long head",
    "Lateral head": "lateral head",
    "Medial head": "medial head",
  },
  Calves: { Gastrocnemius: "gastrocnemius", Soleus: "soleus" },
  Quadriceps: {
    "Rectus femoris": "rectus femoris",
    "Outer quad": "vastus lateralis",
    "Inner quad": "vastus medialis",
  },
};
const rules: [string, RegExp][] = [
  ["Chest", /pectoralis|subclavius/],
  ["Traps", /trapezius/],
  ["Lats", /latissimus/],
  [
    "Shoulders",
    /deltoid|supraspinatus|infraspinatus|subscapularis|teres minor/,
  ],
  ["Biceps", /biceps brachii|brachialis|coracobrachialis/],
  ["Triceps", /triceps brachii|anconeus/],
  ["Hands", /of hand|pollicis brevis|opponens pollicis|adductor pollicis/],
  [
    "Feet",
    /of foot|hallucis brevis|abductor hallucis|adductor hallucis|digitorum brevis/,
  ],
  [
    "Calves",
    /gastrocnemius|soleus|plantaris|calcaneal|tibialis posterior|flexor (hallucis|digitorum) longus/,
  ],
  ["Shins", /tibialis anterior|fibularis|extensor (digitorum|hallucis) longus/],
  [
    "Forearms",
    /carpi|wrist|palmaris|pronator|supinator|brachioradialis|digitorum|pollicis|extensor indicis|extensor digiti/,
  ],
  ["Glutes", /gluteus maximus|piriformis|gemellus|obturator|quadratus femoris/],
  ["Abductors", /gluteus medius|gluteus minimus|tensor fasciae|iliotibial/],
  ["Hamstrings", /biceps femoris|semitendinosus|semimembranosus|popliteus/],
  ["Quadriceps", /rectus femoris|vastus/],
  ["Adductors", /adductor|gracilis|pectineus/],
  ["Hip flexors", /psoas|iliacus|sartorius/],
  ["Obliques", / oblique/],
  ["Core", /abdominis|linea alba|serratus anterior|intercostal/],
  ["Lower back", /lumborum|thoracolumbar|rotatores/],
  ["Back", /thoracis|rhomboid|serratus posterior|teres major|levator scapulae/],
  ["Neck", /capitis|cervicis|sternocleido|scalenus|hyoid|sternothyroid/],
];
export function muscle(name: string) {
  const n = name.toLowerCase(),
    group = rules.find(([, re]) => re.test(n))?.[0] || "";
  const part =
    Object.entries(parts[group] || {}).find(([, term]) =>
      n.includes(term),
    )?.[0] || "";
  return { group, part };
}
