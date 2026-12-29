import fs from "node:fs";
const read = (x) =>
  JSON.parse(fs.readFileSync("scripts/sources/" + x + ".json"));
const exercises = read("original"),
  videos = read("videos"),
  library = read("library");
const aliases = [
  "barbell-back-squat",
  "dumbbell-bench-press",
  "wide-grip-pull-up",
  null,
  "alternating-standing-dumbbell-curl",
  "seated-dumbbell-press",
  "push-up",
  null,
  "bodyweight-standing-calf-raise",
  "dumbbell-romanian-deadlift",
  null,
  "seated-cable-row",
];
const upper = (x) => x[0].toUpperCase() + x.slice(1);
const key = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
const group = (x) =>
  ({
    middleBack: "Back",
    upperBack: "Back",
    "middle back": "Back",
    lowerBack: "Lower back",
    thoracic: "Back",
    forearm: "Forearms",
    rotatorCuff: "Shoulders",
    rearDelts: "Shoulders",
    abs: "Core",
    abdominals: "Core",
    quads: "Quadriceps",
    tibialis: "Shins",
    hipFlexors: "Hip flexors",
    itBand: "Abductors",
    palmar: "Hands",
    plantar: "Feet",
  })[x] || upper(x);
const gear = (x) =>
  ({
    "body only": "Bodyweight",
    dumbbell: "Dumbbells",
    pullupBar: "Pull-up bar",
    ezBar: "E-Z curl bar",
    dipBars: "Dip bars",
    roller: "Foam roll",
    lacrosse: "Massage ball",
    ball: "Exercise ball",
  })[x] || upper(x);
const known = new Map(exercises.map((e, i) => [key(e[0]), i]));
const guides = {};
for (const v of videos) {
  const i = aliases.indexOf(v.slug);
  const id = i < 0 ? exercises.length : i;
  if (i < 0)
    exercises.push([
      v.name,
      group(v.primaryMuscle),
      "",
      upper(v.level),
      gear(v.equipment[0]),
      upper(v.type),
      v.overview,
    ]);
  const e = exercises[id];
  e[2] = [
    ...new Set([
      ...e[2].split(" · "),
      group(v.primaryMuscle),
      ...v.secondaryMuscles.map(group),
    ]),
  ]
    .filter((x) => x && x !== e[1])
    .join(" · ");
  e[7] = v.slug;
  e[8] = v.name;
  e[9] = v.equipment.map(gear).join(" + ");
  guides[id] = v.instructions;
  known.set(key(v.name), id);
}
for (const v of library) {
  const k = key(v.name);
  if (known.has(k)) {
    guides[known.get(k)] ??= v.instructions;
    continue;
  }
  const id = exercises.length;
  known.set(k, id);
  exercises.push([
    v.name,
    group(v.primaryMuscles[0]),
    [...v.primaryMuscles.slice(1), ...v.secondaryMuscles]
      .map(group)
      .join(" · "),
    v.level === "expert" ? "Advanced" : upper(v.level),
    gear(v.equipment || "other"),
    upper(v.category),
    "",
  ]);
  guides[id] = v.instructions;
}
fs.writeFileSync("src/lib/catalog.json", JSON.stringify(exercises));
fs.writeFileSync("public/guides.json", JSON.stringify(guides));
console.log(
  exercises.length,
  "records",
  exercises.filter((x) => x[7]).length,
  "videos",
);
for (const name of new Set(exercises.map((e) => e[1]))) {
  const list = exercises.filter((e) => e[1] === name);
  console.log(name, list.length, list.filter((e) => e[7]).length);
}
