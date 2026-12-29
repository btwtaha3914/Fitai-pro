"use client";
import { useState, useEffect, useRef } from "react";
import { useLibrary } from "./Library";
import { useWorkout } from "./Workout";
import { useMembership } from "./Membership";
import BodyTracker from "./BodyTracker";
import Technique from "./Technique";
import PoseCheck from "./PoseCheck";
import { dashboard } from "../lib/data";
import Link from "next/link";
const lessons: Record<string, string[]> = {
  press: [
    "barbell-bench-press",
    "Letting the bar roll toward your fingers",
    "Wrap your thumbs around the bar. Keep it low in your palms, above your forearms. Use safeties and a spotter.",
  ],
  push: [
    "push-up",
    "Letting your hips drop",
    "Brace your middle. Lower your shoulders and hips together. Use a sturdy elevated surface if needed.",
  ],
  fly: [
    "dumbbell-flys",
    "Dropping the weights into a deep stretch",
    "Keep a soft bend in your elbows. Open only as far as feels comfortable, then hug inward.",
  ],
  incline: [
    "incline-dumbbell-bench-press",
    "Bending your wrists backward",
    "Plant your feet. Stack each wrist over its elbow as you lower the weights.",
  ],
  row: [
    "seated-cable-row",
    "Rocking backward to move the stack",
    "Keep your torso steady and wrists straight. Pull your elbows back toward your ribs.",
  ],
  face: [
    "cable-face-pull",
    "Shrugging or leaning back",
    "Set the pulley near face height. Grip both rope ends and draw them apart with a light load.",
  ],
  lat: [
    "v-bar-pull-down",
    "Jerking the handle behind your head",
    "Hold the handles with palms facing each other. Draw your elbows down toward your sides.",
  ],
  bench: [
    "chest-supported-dumbbell-row",
    "Lifting your chest away from the pad",
    "Keep your chest supported and pull your elbows back. Lower slowly.",
  ],
  curl: [
    "standing-barbell-curl",
    "Swinging your hips",
    "Use an underhand grip. Keep wrists straight and upper arms close to your sides.",
  ],
  hammer: [
    "standing-hammer-curl",
    "Turning the palms up",
    "Keep thumbs facing up. Bend your elbows without rocking.",
  ],
  cable: [
    "cable-curl",
    "Letting the cable pull your shoulders forward",
    "Set the pulley low. Hold the handle palms up and curl with elbows near your ribs.",
  ],
  tri: [
    "cable-tricep-extension-with-v-bar",
    "Using your shoulders to press down",
    "Set the pulley high. Grip both sides firmly, keep elbows by your sides and straighten your arms smoothly.",
  ],
  squat: [
    "dumbbell-goblet-squat",
    "Heels lifting as you lower",
    "Keep the weight close to your chest. Keep your whole foot down and knees tracking with toes.",
  ],
  hinge: [
    "dumbbell-romanian-deadlift",
    "Reaching for the floor by rounding your back",
    "Soften the knees, slide your hips back and keep the weights close to your legs. Stop before your back rounds.",
  ],
  bridge: [
    "bodyweight-glute-bridge",
    "Arching your lower back at the top",
    "Press through your feet. Squeeze your hips and stop when shoulders, hips and knees line up.",
  ],
  calf: [
    "bodyweight-standing-calf-raise",
    "Bouncing off the floor",
    "Use support for balance. Rise smoothly, pause, then lower slowly.",
  ],
  leg: [
    "seated-leg-curl",
    "Sliding forward in the seat",
    "Align the machine pivot with your knee. Hold the handles and keep your hips on the seat.",
  ],
  raise: [
    "dumbbell-lateral-raise",
    "Throwing the weights up",
    "Keep a slight elbow bend. Lift smoothly to a comfortable height without shrugging.",
  ],
  shoulder: [
    "seated-dumbbell-press",
    "Arching to finish the push",
    "Keep your back supported. Press up with wrists above elbows in a comfortable range.",
  ],
  crunch: [
    "cable-crunch",
    "Pulling the rope with your hands",
    "Hold the rope beside your head. Keep your hips steady and bring ribs toward hips.",
  ],
  chop: [
    "tall-kneeling-cable-chop",
    "Letting the stack snap back",
    "Use both hands on the handle. Stay tall on your knees and control the return.",
  ],
  lift: [
    "tall-kneeling-cable-lift",
    "Leaning back as the handle rises",
    "Set the cable low. Keep ribs over hips and lift diagonally with both hands.",
  ],
  dip: [
    "side-plank-with-hip-dip",
    "Collapsing onto your shoulder",
    "Place your elbow under your shoulder and push the floor away. Move your hips slowly.",
  ],
};
const groups: Record<string, string> = {
  "Full body": "squat push row bridge",
  Chest: "push incline press fly",
  Back: "row lat bench face",
  Legs: "squat bridge leg calf",
  Hinge: "hinge bridge leg calf",
  Arms: "curl tri hammer cable",
  Shoulders: "shoulder raise face incline",
  Core: "bridge crunch chop dip",
  Cables: "row tri cable face",
  Home: "push bridge calf dip",
};
export function focusFor(text: string) {
  if (/pain|injur|hurt|avoid|cannot|can't|surgery|pregnan|medical/i.test(text))
    return "";
  if (
    !/today|workout|train|4 exercises|four exercises|session|work on/i.test(
      text,
    )
  )
    return "";
  return (
    Object.keys(groups).find((k) =>
      new RegExp("\\b" + k.replace(/s$/, "") + "s?\\b", "i").test(text),
    ) ||
    (/biceps|triceps/i.test(text)
      ? "Arms"
      : /abs\b/i.test(text)
        ? "Core"
        : /glutes|quads|hamstrings/i.test(text)
          ? "Legs"
          : /four exercises|4 exercises/i.test(text)
            ? "Full body"
            : "")
  );
}
export default function FormTrainer({
  request,
}: {
  request: { text: string; id: number };
}) {
  const { exercises, phase } = useLibrary(),
    { plan, save, account, status, ready } = useWorkout(),
    { can, show } = useMembership();
  const [focus, pick] = useState("Full body"),
    [goal, target] = useState("General fitness"),
    [level, experience] = useState("Beginner"),
    [step, select] = useState(0),
    [cue, setCue] = useState(0),
    [note, say] = useState(""),
    [asked, ask] = useState("");
  const box = useRef<HTMLDetailsElement>(null),
    player = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (account?.experience) experience(account.experience);
  }, [account?.experience]);
  function readGoal(text: string) {
    if (
      /weight loss|lose weight|fat loss|weight management/.test(
        text.toLowerCase(),
      )
    )
      target("Weight management");
    else if (/gain weight|build muscle|muscle gain|bulk/i.test(text))
      target("Build muscle");
    else if (/strength|stronger/i.test(text)) target("Build strength");
    else if (/endurance/i.test(text)) target("Endurance");
  }
  function choose(k: string) {
    pick(k);
    select(0);
    say("");
    window.speechSynthesis?.cancel();
  }
  useEffect(() => {
    if (request.id && box.current) {
      readGoal(request.text);
      choose(focusFor(request.text) || "Full body");
      box.current.open = true;
      box.current.scrollIntoView({ block: "start" });
    }
  }, [request]);
  const list = groups[focus].split(" ").map((k) => {
    const [slug, wrong, right] = lessons[k];
    const id = exercises.findIndex((x) => x?.[7] === slug);
    return {
      slug,
      wrong,
      right,
      id,
      name: exercises[id]?.[0] || slug.replaceAll("-", " "),
    };
  });
  const current = list[step],
    sets = level === "Beginner" ? 1 : level === "Advanced" ? 3 : 2,
    reps =
      goal === "Build strength"
        ? 6
        : goal === "Build muscle"
          ? 10
          : goal === "Endurance"
            ? 12
            : 8;
  function coaching() {
    if (!can("voice")) return show();
    if (!window.speechSynthesis)
      return say("Voice is unavailable. Follow the written cues below.");
    speechSynthesis.cancel();
    const line = new SpeechSynthesisUtterance(
      current.name + ". Avoid " + current.wrong + ". " + current.right,
    );
    line.lang = "en-US";
    line.rate = 0.9;
    speechSynthesis.speak(line);
    const v = player.current;
    if (v) {
      v.currentTime = 0;
      v.play().catch(() => say("Press play to start the demonstration."));
    }
  }
  useEffect(() => {
    setCue(0);
    return () => {
      window.speechSynthesis?.cancel();
    };
  }, [current.slug]);
  return (
    <details
      className="formLab"
      ref={box}
      onToggle={(e) => {
        if (!e.currentTarget.open) {
          player.current?.pause();
          window.speechSynthesis?.cancel();
          box.current
            ?.querySelectorAll("details")
            .forEach((el) => el.removeAttribute("open"));
        }
      }}
    >
      <summary>Today’s four exercises · See the steps</summary>
      <div className="labInner">
        <div className="billActions">
          <input
            aria-label="Training request"
            placeholder="I want to train chest today"
            value={asked}
            onChange={(e) => ask(e.target.value)}
          />
          <button
            className="btn"
            onClick={() => {
              const k = focusFor("today " + asked);
              if (k) {
                readGoal(asked);
                choose(k);
              } else
                say(
                  "Choose a focus below. For pain or injuries, ask a qualified professional before training.",
                );
            }}
          >
            Show my exercises
          </button>
        </div>
        <PoseCheck practice={choose} />
        <div className="billFields">
          {(
            [
              ["Focus", focus, Object.keys(groups), choose],
              [
                "Goal",
                goal,
                [
                  "General fitness",
                  "Build muscle",
                  "Build strength",
                  "Endurance",
                  "Weight management",
                ],
                target,
              ],
              [
                "Experience",
                level,
                ["Beginner", "Intermediate", "Advanced"],
                experience,
              ],
            ] as const
          ).map(([label, value, options, fn]) => (
            <label key={label}>
              {label}
              <select
                aria-label={label}
                value={value}
                onChange={(e) => fn(e.target.value)}
              >
                {options.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <p>
          Do each exercise {reps} times. That’s one set. Complete {sets}{" "}
          {sets === 1 ? "set" : "sets"} for each exercise. Start light. Rest
          until ready. Stop if you feel pain.{" "}
          {goal === "Weight management"
            ? "Add a comfortable walk if you like. Extra reps alone do not determine weight loss."
            : goal === "Build muscle"
              ? "Increase resistance gradually when every rep feels controlled."
              : ""}
        </p>
        <div className="labTabs">
          {list.map((x, i) => (
            <button
              key={x.slug}
              aria-pressed={step === i}
              onClick={() => {
                select(i);
                say("");
              }}
            >
              {i + 1}. {x.name}
            </button>
          ))}
        </div>
        {current.id >= 0 && <BodyTracker key={current.id} id={current.id} />}
        <div className="labView">
          <div>
            {current.id >= 0 && (
              <video
                key={current.slug}
                ref={player}
                controls
                muted
                playsInline
                loop
                preload="metadata"
                poster={"/demos/" + current.slug + ".webp"}
                src={"/demos/" + current.slug + ".mp4"}
                aria-label={current.name + " technique demonstration"}
                onTimeUpdate={(e) => {
                  const v = e.currentTarget;
                  setCue(v.currentTime / v.duration < 0.38 ? 0 : 1);
                }}
              />
            )}
            <div className="formCaption">
              <strong>Correct demonstration</strong>
              <br />
              {cue
                ? "Do this · " + current.right
                : "Common mistake to avoid · " + current.wrong}
            </div>
          </div>
          <div>
            <h3>{current.name}</h3>
            <Technique slug={current.slug} />
            <p>
              <b>Avoid</b> · {current.wrong}
            </p>
            <p>
              <b>Try this</b> · {current.right}
            </p>
            <div className="billActions">
              <button className="chip" onClick={coaching}>
                Play with voice{can("voice") ? "" : " · Locked"}
              </button>
              <button
                className="chip"
                onClick={() => {
                  window.speechSynthesis?.cancel();
                  player.current?.pause();
                }}
              >
                Stop lesson
              </button>
            </div>
          </div>
        </div>
        <div className="billActions">
          <button
            className="btn"
            disabled={!ready || phase !== "ready" || list.some((x) => x.id < 0)}
            onClick={() => {
              if (
                plan.moves.length &&
                !confirm(
                  "Replace the current editor workout? Saved copies stay unchanged.",
                )
              )
                return;
              save({
                ...plan,
                name: focus + " · " + goal,
                date: undefined,
                moves: list.map((x) => ({ id: x.id, sets, reps })),
              });
              say("Loaded into your planner.");
            }}
          >
            Use all four
          </button>
          <Link href={dashboard(2)}>Open planner ↗</Link>
        </div>
        <small role="status">
          {note} {status}
        </small>
      </div>
    </details>
  );
}
