export const pages = [
  "Home",
  "Exercises",
  "Anatomy",
  "Resources",
  "Community",
  "About",
  "Login",
  "Register","Pricing",
];
export const modules = [
  "Overview",
  "AI Fitness Coach",
  "Workout Plans",
  "Live Workout",
  "Exercise Library",
  "3D Anatomy",
  "Nutrition",
  "Progress",
  "Community",
  "Profile & Settings",
];
export const path = (s: string) =>
  s.toLowerCase().replace(" & ", " ").replaceAll(" ", "-");
export const dashboard = (i: number) =>
  "/dashboard" + (i ? "/" + path(modules[i]) : "");
import links from "./streaming.json";
export const stream = (id: number): string[] | undefined =>
  (links as Record<string, string[]>)[id];
export const hasVideo = (id: number) => Boolean(rows[id][7] || stream(id));
import rows from "./catalog.json";
export const exercises: string[][] = rows;
export const groups = [...new Set(rows.map((e) => e[1]))];
export const equipment = [...new Set(rows.map((e) => e[4]))].sort();
export const poster = (id: number) =>
  id === 866
    ? "/spinal-stretch.jpg"
    : id < 12
      ? "/" + id + ".webp"
      : rows[id][7]
        ? "/demos/" + rows[id][7] + ".webp"
        : stream(id)
          ? "https://i.ytimg.com/vi/" + stream(id)[0] + "/hqdefault.jpg"
          : "/map0.webp";
export const related = (e: string[], name: string) =>
  !name || e[1] === name || e[2].split(" · ").includes(name);
export const slides = [
  [
    "Train smarter.",
    "Live stronger.",
    "Personalized workouts, AI coaching, and progress tracking in one place.",
    "eclipse",
    "Get started",
    "/register",
  ],
  [
    "Find your",
    "next move.",
    "Explore strength exercises by muscle group, equipment and experience level.",
    "0",
    "Browse library",
    "/exercises",
  ],
  [
    "Track every",
    "workout.",
    "Discover how planning, live workouts and progress tracking fit together.",
    "2",
    "See how it works",
    "#tour",
  ],
];
