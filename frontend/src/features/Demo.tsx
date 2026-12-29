"use client";
import BodyTracker from "./BodyTracker";
import { useWorkout } from "./Workout";
import dynamic from "next/dynamic";
import { useRef } from "react";
const BodyScene = dynamic(() => import("./BodyScene"), { ssr: false });
const CoachRig = dynamic(() => import("./CoachRig"), { ssr: false });
import { VideoChoices } from "./VideoPlayer";
import { useMembership } from "./Membership";
import { useEffect, useState } from "react";
import { useLibrary, type Full } from "./Library";
let guides: Promise<Record<string, string[]>> | undefined;
export function Demo({
  id,
  animated = false,
  apply,
}: {
  id: number;
  animated?: boolean;
  apply?: (n: number) => void;
}) {
  const { exercises, poster, phase, index } = useLibrary();
  const [tab, switchTo] = useState(animated ? "3D demo" : "Video"),
    [speed, rate] = useState(1),
    [step, advance] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const e = exercises[id];
  const rig = (
    {
      4: "alternating-standing-dumbbell-curl",
      21: "dumbbell-lateral-raise",
      8: "bodyweight-standing-calf-raise",
    } as Record<number, string>
  )[id];
  const member = !!useWorkout().account;
  const anatomy = useMembership().can("anatomy");
  const tabs =
    !member || !anatomy
      ? []
      : [
          "Video",
          ...(rig && rig === e[7] ? ["3D demo"] : []),
          "Muscle targets",
        ];
  const support = e[2]
    .split(" · ")
    .filter(Boolean)
    .map((x) => (x === "Lower legs" ? "Shins" : x));
  const local = e[7] || index.get(id)?.animation;
  useEffect(() => {
    const video = panel.current?.querySelector("video");
    if (video) video.playbackRate = speed;
  }, [speed, tab]);

  const [details, setDetails] = useState<Full["details"] | null>(null);
  const [steps, set] = useState<string[]>([]),
    [failed, fail] = useState(false);
  useEffect(() => {
    let active = true;
    if (phase === "loading") return;
    if (phase === "ready") {
      fetch("/api/v1/exercises/" + id)
        .then((r) => {
          if (!r.ok) throw Error();
          return r.json();
        })
        .then((row: Full) => {
          if (active) {
            setDetails(row.details);
            set(row.details.steps);
          }
        })
        .catch(() => {
          if (active) fail(true);
        });
    } else {
      guides ??= fetch("/guides.json").then((r) => r.json());
      guides
        .then((g) => {
          if (active) set(g[id] || []);
        })
        .catch(() => {
          guides = undefined;
          if (active) fail(true);
        });
    }
    return () => {
      active = false;
    };
  }, [id, phase]);
  return (
    <div className="demo" ref={panel}>
      <div className="coachHeader">
        <div className="eyebrow">
          {member && anatomy ? "Virtual instructor" : "Exercise guide"}
        </div>
        <div className="viewTools">
          {tabs.map((t) => (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() => switchTo(t)}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      {anatomy && tab === "Muscle targets" ? (
        <BodyScene
          name={e[1] === "Cardio" ? "Full body" : e[1]}
          secondary={support}
          compact
        />
      ) : anatomy && tab === "3D demo" ? (
        <CoachRig id={id} speed={speed} />
      ) : (
        <VideoChoices key={id} id={id} />
      )}
      {member && <BodyTracker key={id} id={id} apply={apply} />}
      {anatomy && tab === "3D demo" && (
        <div className="viewTools">
          <span>Speed</span>
          {[0.25, 0.5, 0.75, 1].map((v) => (
            <button key={v} aria-pressed={speed === v} onClick={() => rate(v)}>
              {v}×
            </button>
          ))}
        </div>
      )}
      {!local && tab === "Video" && (
        <small>
          Choose Playback speed in the player settings for slow motion where
          available.
        </small>
      )}
      <div className="targetKey" aria-label="Muscle groups">
        <small>Primary</small>
        <span>{e[1]}</span>
        {support.length > 0 && (
          <>
            <small>Supporting</small>
            <span>{support.join(" · ")}</span>
          </>
        )}
      </div>
      {steps.length > 0 && (
        <div className="cuePanel">
          <div className="row">
            <strong>
              Step {step + 1} of {steps.length}
            </strong>
            <div className="viewTools">
              <button disabled={!step} onClick={() => advance(step - 1)}>
                Previous
              </button>
              <button onClick={() => advance((step + 1) % steps.length)}>
                {step === steps.length - 1 ? "Restart" : "Next step"}
              </button>
            </div>
          </div>
          <p>{steps[step]}</p>
        </div>
      )}
      {failed && <p>Some media could not load. Try reopening this exercise.</p>}
      {(details?.description || e[6]) && <p>{details?.description || e[6]}</p>}
      {details && (
        <>
          <h3>Example session</h3>
          <div className="prescription">
            <span>
              Sets <b>{details.sets}</b>
            </span>
            <span>
              {details.unit === "seconds" ? "Seconds" : "Reps"}{" "}
              <b>{details.reps}</b>
            </span>
            <span>
              Rest <b>{details.rest}s</b>
            </span>
          </div>
          <small>
            Adjust to your experience and follow the movement-specific timing
            below.
          </small>
          <h3>How to perform it</h3>
        </>
      )}
      {steps.length > 0 && (
        <details>
          <summary>All instructions</summary>
          <ol>
            {steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </details>
      )}
      {details && (
        <div className="technique">
          <h3>Common mistakes</h3>
          <p>{details.mistakes}</p>
          <h3>Safety</h3>
          <p>{details.safety}</p>
        </div>
      )}
    </div>
  );
}
