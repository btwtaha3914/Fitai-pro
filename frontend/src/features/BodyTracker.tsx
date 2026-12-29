"use client";
import { motionSampler, visualProfile } from "../lib/visualMotion";
import {
  consistency,
  defaultMeasure,
  signals,
  referenceRange,
  motionMeter,
  type Measure,
  type Signals,
} from "../lib/motionMeter";
import {
  calibrate,
  calibratedCounter,
  withSpacing,
  spacingKey,
  type Calibration,
} from "../lib/calibration";
import { useRef, useState, useEffect } from "react";
import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { useLibrary, type Full } from "./Library";
import { useMembership } from "./Membership";
import {
  nearest,
  pairedCounter,
  cameraFeedback,
  stableFeedback,
  joints,
  links,
  measure,
  profile,
  repJoint,
  visible,
  type Angles,
  type Point,
  type Side,
} from "../lib/tracking";

type Snapshot = {
  left: Angles;
  right: Angles;
  points: Point[];
  aspect: number;
};
function draw(c: HTMLCanvasElement, p: Point[], side: Side) {
  const ctx = c.getContext("2d")!;
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(2, c.width / 220);
  const color = (i: number) =>
    i < 11
      ? "#ffe5bf"
      : (i % 2 === 1) === (side === "left")
        ? "#ff912f"
        : "#69e6db";
  for (const [a, b] of links) {
    if (!visible(p[a]) || !visible(p[b])) continue;
    ctx.strokeStyle = color(b);
    ctx.beginPath();
    ctx.moveTo(p[a].x * c.width, p[a].y * c.height);
    ctx.lineTo(p[b].x * c.width, p[b].y * c.height);
    ctx.stroke();
  }
  p.forEach((v, i) => {
    if (visible(v)) {
      ctx.fillStyle = color(i);
      ctx.beginPath();
      ctx.arc(v.x * c.width, v.y * c.height, i < 11 ? 2 : 4, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export default function BodyTracker({
  id,
  apply,
}: {
  id: number;
  apply?: (count: number) => void;
}) {
  const { exercises, timed } = useLibrary(),
    { can, show } = useMembership();
  const name = exercises[id]?.[0] || "Exercise",
    mode = profile(name, exercises[id]?.[5] || ""),
    joint = repJoint(mode);
  const [kind, setKind] = useState<Measure>(() =>
    defaultMeasure(name, exercises[id]?.[5], timed(id)),
  );
  const stabilize = useRef(stableFeedback());
  const monitor = useRef(consistency()),
    metric = useRef(kind),
    meter = useRef(motionMeter()),
    range = useRef<Signals>({}),
    total = useRef(0),
    tipUntil = useRef(0),
    warning = useRef("");
  const captureQuality = useRef({ frames: 0, interrupted: false });
  const learned = useRef<Calibration | undefined>(undefined);
  const personal = useRef<ReturnType<typeof calibratedCounter> | undefined>(
    undefined,
  );
  const merge = useRef(withSpacing(name));
  const [assisted, enableAssist] = useState(false);
  const assisting = useRef(false),
    visual = useRef(motionSampler(name));
  function restart() {
    visual.current = motionSampler(name);
    personal.current = learned.current
      ? calibratedCounter(learned.current)
      : undefined;
    merge.current = withSpacing(name);
    stabilize.current = stableFeedback();
    monitor.current = consistency();
    total.current = 0;
    reps(0);
    cycle.current = pairedCounter(name);
    meter.current = motionMeter();
    warning.current = "";
    tipUntil.current = 0;
  }
  const [open, toggle] = useState(false),
    [busy, wait] = useState(false),
    [running, setRunning] = useState(false),
    [message, report] = useState(""),
    [voice, enable] = useState(false),
    [auto, setAuto] = useState(true),
    [side, choose] = useState<Side>("left"),
    [frame, display] = useState<Snapshot>(),
    [target, setTarget] = useState<Snapshot>(),
    [count, reps] = useState(0),
    [guide, setGuide] = useState<string[]>([]),
    [step, advance] = useState(0);
  const video = useRef<HTMLVideoElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    ghost = useRef<HTMLCanvasElement>(null);
  const camera = useRef<MediaStream | null>(null),
    detector = useRef<PoseLandmarker | null>(null),
    session = useRef(0);
  const sound = useRef(false),
    automatic = useRef(true),
    currentSide = useRef<Side>("left"),
    reference = useRef<Snapshot | undefined>(undefined),
    cycle = useRef(pairedCounter(name)),
    lastCue = useRef(""),
    previous = useRef(0);
  const samples = useRef<Snapshot[]>([]),
    until = useRef(0);
  const [recording, record] = useState(0),
    [motion, notice] = useState("");
  function resetMotion() {
    visual.current = motionSampler(name);
    captureQuality.current = { frames: 0, interrupted: false };
    learned.current = undefined;
    personal.current = undefined;
    range.current = {};
    samples.current = [];
    until.current = 0;
    record(0);
    notice("");
  }
  const [reading, read] = useState(false),
    serial = useRef(0),
    narrating = useRef(false);
  function silence() {
    narrating.current = false;
    serial.current++;
    read(false);
    window.speechSynthesis?.cancel();
  }
  function narrate() {
    if (reading) {
      silence();
      return;
    }
    if (!can("voice")) return show();
    if (!window.speechSynthesis)
      return report("Speech unavailable on this device.");
    sound.current = true;
    enable(true);
    silence();
    narrating.current = true;
    read(true);
    const token = serial.current;
    function next(i: number) {
      if (serial.current !== token) return;
      if (i === guide.length) {
        narrating.current = false;
        read(false);
        return;
      }
      advance(i);
      const line = new SpeechSynthesisUtterance(guide[i]);
      line.lang = "en-US";
      line.rate = 0.93;
      line.onend = () => {
        if (token === serial.current) window.setTimeout(() => next(i + 1), 900);
      };
      line.onerror = () => {
        if (token === serial.current) {
          narrating.current = false;
          read(false);
        }
      };
      window.speechSynthesis.speak(line);
    }
    next(0);
  }
  function speak(str: string) {
    if (!sound.current || !window.speechSynthesis) return;
    silence();
    const line = new SpeechSynthesisUtterance(str);
    line.lang = "en-US";
    line.rate = 0.97;
    window.speechSynthesis.speak(line);
  }
  function stop() {
    resetMotion();
    session.current++;
    camera.current?.getTracks().forEach((t) => t.stop());
    camera.current = null;
    if (video.current) video.current.srcObject = null;
    detector.current?.close();
    detector.current = null;
    if (canvas.current) canvas.current.width = 1;
    if (ghost.current) ghost.current.width = 1;
    if (sound.current) silence();
    reference.current = undefined;
    setTarget(undefined);
    setRunning(false);
    wait(false);
    display(undefined);
    report("");
    lastCue.current = "";
  }
  useEffect(() => {
    if (!can("voice") && voice) {
      enable(false);
      sound.current = false;
      silence();
    }
  }, [voice, can]);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetch("/api/v1/exercises/" + id, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((r: Full | null) => {
        if (r && !controller.signal.aborted)
          setGuide(
            [
              ...r.details.steps,
              r.details.mistakes
                ? "Common mistakes. " + r.details.mistakes
                : "",
              r.details.safety,
            ].filter(Boolean),
          );
      })
      .catch(() => {});
    const hide = () => {
      if (document.hidden) stop();
    };
    const dialog = canvas.current?.closest("dialog");
    dialog?.addEventListener("close", stop);
    window.addEventListener("fitai:stopcamera", stop);
    window.addEventListener("pagehide", stop);
    document.addEventListener("visibilitychange", hide);
    return () => {
      controller.abort();
      stop();

      dialog?.removeEventListener("close", stop);
      window.removeEventListener("fitai:stopcamera", stop);
      window.removeEventListener("pagehide", stop);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [id, open]);
  function compare(ref?: Snapshot) {
    resetMotion();
    reference.current = ref;
    setTarget(ref);
    restart();
    lastCue.current = "";
    paint(ref);
  }
  function paint(ref?: Snapshot) {
    if (!ref && ghost.current) ghost.current.width = 1;
    if (ref && ghost.current) {
      const c = ghost.current;
      c.width = 320;
      c.height = Math.round(320 / ref.aspect);
      draw(c, ref.points, currentSide.current);
    }
  }
  async function begin() {
    window.dispatchEvent(new Event("fitai:stopcamera"));

    stop();
    wait(true);
    reps(0);
    restart();
    const key = session.current;
    try {
      report("Waiting for camera permission…");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 720 },
          height: { ideal: 540 },
        },
        audio: false,
      });
      if (session.current !== key) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      camera.current = stream;
      stream.getVideoTracks()[0].onended = () => {
        if (session.current === key) stop();
      };
      const v = video.current!,
        c = canvas.current!,
        ctx = c.getContext("2d")!;
      v.srcObject = stream;
      await v.play();
      report("Loading the on-device tracker…");
      const { FilesetResolver, PoseLandmarker } =
        await import("@mediapipe/tasks-vision");
      if (session.current !== key) return;
      const model = await PoseLandmarker.createFromOptions(
        await FilesetResolver.forVisionTasks("/pose"),
        {
          baseOptions: { modelAssetPath: "/pose/pose.task" },
          runningMode: "VIDEO",
          numPoses: 2,
          minPoseDetectionConfidence: 0.58,
          minTrackingConfidence: 0.55,
        },
      );
      if (session.current !== key) {
        model.close();
        return;
      }
      detector.current = model;
      wait(false);
      setRunning(true);
      previous.current = 0;
      let received = performance.now(),
        stalled = false,
        last = -1,
        pending = "",
        since = 0;
      function tick() {
        if (session.current !== key) return;
        try {
          const now = performance.now();
          if (!stalled && now - received > 950) {
            stalled = true;
            pending = "";
            since = now;
            stabilize.current("", now, false);
            warning.current = "";
            tipUntil.current = 0;
            lastCue.current = "";
            if (sound.current && !narrating.current) silence();
            display(undefined);
            report("Camera paused. Waiting for new frames.");
          }
          if (v.readyState >= 2 && last !== v.currentTime) {
            if (stalled) report("Checking movement…");
            received = now;
            stalled = false;
            last = v.currentTime;
            const poseResult = model.detectForVideo(v, now);
            const people = poseResult.landmarks;
            poseResult.close();
            const p = people.length === 1 ? people[0] : [];
            const w = v.videoWidth,
              h = v.videoHeight;
            if (c.width !== w || c.height !== h) {
              c.width = w;
              c.height = h;
            }
            ctx.drawImage(v, 0, 0, w, h);
            const snap = {
              points: p,
              left: measure(p, w / h, "left"),
              right: measure(p, w / h, "right"),
              aspect: w / h,
            };
            const side = currentSide.current,
              a = snap[side],
              other = snap[side === "left" ? "right" : "left"];
            draw(c, p, side);
            const index = side === "left" ? 0 : 1;
            const full =
              [11, 23, 25, 27].every((i) => visible(p[i + index])) &&
              [0, 7, 8].some((i) => visible(p[i]));
            if (until.current) {
              if (now < until.current) {
                captureQuality.current.frames++;
                if (people.length > 1)
                  captureQuality.current.interrupted = true;
                if (full && Object.keys(a).length >= 3)
                  samples.current.push(snap);
                record(Math.ceil((until.current - now) / 1000));
              } else {
                until.current = 0;
                record(0);
                report("Checking your movement…");
                const examples = samples.current.map((s) =>
                  signals(s, side, name),
                );
                range.current = referenceRange(examples);
                learned.current =
                  !captureQuality.current.interrupted &&
                  examples.length >= 0.8 * captureQuality.current.frames
                    ? calibrate(examples, spacingKey(name) ?? joint)
                    : undefined;
                personal.current = learned.current
                  ? calibratedCounter(learned.current)
                  : undefined;
                if (!Object.keys(range.current).length) {
                  learned.current = undefined;
                  personal.current = undefined;
                  samples.current = [];
                  notice(
                    "No clear movement detected. Try again, or save a single pose.",
                  );
                } else {
                  notice(
                    "Comparing with the closest frame in your reference movement. " +
                      (learned.current
                        ? "Personal rep range ready for " +
                          learned.current.key +
                          "."
                        : "Standard counting active. To calibrate, start and finish at the same position."),
                  );
                  speak(
                    "Reference ready. Repeat the movement from the same view.",
                  );
                }
              }
            }
            const matching = samples.current.length > 0 && !until.current;
            if (matching && !full && reference.current) {
              reference.current = undefined;
              setTarget(undefined);
              paint();
            }
            if (matching && full) {
              const match = nearest(a, side, samples.current);
              reference.current = match;
              setTarget(match);
              paint(match);
            }
            const counting = metric.current === "Repetitions";
            const poseFeedback = cameraFeedback(
              name,
              mode,
              snap,
              side,
              reference.current,
            );
            const upperBody =
              counting &&
              !reference.current &&
              !matching &&
              ["elbow", "curl", "raise", "fly"].includes(mode) &&
              a.elbow != null &&
              a.shoulder != null;
            const usable = full || upperBody;
            const trackable =
              usable && !until.current && (!matching || !!reference.current);
            const sample = trackable ? signals(snap, side, name) : undefined;
            const result = meter.current(
              sample,
              now,
              metric.current,
              range.current,
              !poseFeedback ||
                poseFeedback === "Visible angles are close to your reference.",
            );
            const byJoint = !!joint && !matching && !reference.current;
            let detected = false;
            if (counting && byJoint) {
              detected = cycle.current(
                mode,
                snap.left,
                snap.right,
                now,
                until.current ? 0 : people.length,
                automatic.current ? undefined : side,
                p,
              );
            } else if (counting) detected = result.rep;
            if (counting && matching && personal.current) {
              const sameView = !poseFeedback.startsWith("Match the camera");
              if (!sameView || people.length > 1)
                personal.current = calibratedCounter(learned.current!);
              detected = personal.current(sameView ? sample : undefined, now);
            } else if (
              counting &&
              !matching &&
              !reference.current &&
              !until.current &&
              automatic.current &&
              spacingKey(name)
            ) {
              detected = merge.current(
                detected,
                people.length === 1
                  ? (sample ?? signals(snap, side, name))
                  : undefined,
                now,
              );
            }
            const usingMotion =
              counting &&
              assisting.current &&
              automatic.current &&
              !matching &&
              !reference.current &&
              !until.current &&
              !!visualProfile(name);
            if (usingMotion)
              detected = visual.current(detected, v, now, people.length);
            const change = counting
              ? monitor.current(sample, detected, now)
              : "";
            if (change) {
              tipUntil.current = now + 2700;
              warning.current = change;
            }
            if (
              (!byJoint || !counting) &&
              !(counting && matching && personal.current)
            ) {
              if (result.tip) {
                tipUntil.current = now + 2300;
                warning.current = result.tip;
              }
            }
            const hint =
              people.length > 1
                ? "Keep just one person in view."
                : usingMotion && !usable
                  ? "Motion estimate only. Show your whole body for form feedback."
                  : !p.length
                    ? "Step into view with your whole body visible."
                    : !Object.keys(a).length && Object.keys(other).length
                      ? "Switch sides or turn your selected side toward the camera."
                      : !usable
                        ? "Move back until your head, hips and feet are visible."
                        : until.current
                          ? "Capturing reference landmarks…"
                          : matching && !reference.current
                            ? "Show more joints for comparison."
                            : poseFeedback &&
                                !poseFeedback.startsWith("Visible angles")
                              ? poseFeedback
                              : tipUntil.current > now
                                ? warning.current
                                : poseFeedback;
            display(usable ? snap : undefined);
            if (hint !== pending) {
              pending = hint;
              since = now;
              if (usable && !until.current && !hint)
                report("Checking movement…");
            }
            const stable =
              stabilize.current(hint, now, true) === hint &&
              now - since >= (hint ? 650 : 240);
            if (stable || !usable) {
              report(
                hint ||
                  (reference.current
                    ? "Comparing visible joints."
                    : metric.current !== "Repetitions"
                      ? "Timing visible " + metric.current.toLowerCase() + "."
                      : "Tracking motion. Keep each rep controlled."),
              );
              if (!hint) lastCue.current = "";
              if (
                stable &&
                hint &&
                hint !== lastCue.current &&
                now - previous.current > 5200
              ) {
                if (
                  !until.current &&
                  sound.current &&
                  !narrating.current &&
                  !window.speechSynthesis?.speaking
                ) {
                  speak(hint);
                  previous.current = now;
                  lastCue.current = hint;
                }
              }
            }
            const value = counting
              ? total.current + (detected ? 1 : 0)
              : result.seconds;
            if (value !== total.current) {
              total.current = value;
              reps(value);
              if (
                value > 0 &&
                (counting || value % 10 === 0) &&
                (!hint ||
                  hint === "Visible angles are close to your reference.") &&
                !narrating.current &&
                sound.current &&
                !window.speechSynthesis?.speaking
              )
                speak(String(value) + (counting ? "" : " seconds"));
            }
          }
          setTimeout(tick, 80);
        } catch {
          stop();
          report(
            "Tracking stopped. Retry in good light with one person in view.",
          );
        }
      }
      tick();
    } catch {
      if (key === session.current) {
        stop();
        report(
          "Camera unavailable. Check permission, close other camera apps or use the demonstration.",
        );
      }
    }
  }
  const focus = frame?.[side];
  return (
    <details
      className="bodyTracker"
      onToggle={(e) => {
        toggle(e.currentTarget.open);
        if (!e.currentTarget.open) stop();
      }}
    >
      <summary>Live form check · Full body</summary>
      <div className="trackPanel">
        <strong>{name}</strong>
        <p>
          {/^(barbell |dumbbell |weighted ball )?side bend$/i.test(name)
            ? "Face the camera"
            : "Place your camera sideways to your movement"}
          , with your head and feet in frame. Select the side nearest the lens
          for form cues. Camera images stay on this device.
        </p>
        <div className="trackActions">
          {!busy && !running ? (
            <button type="button" className="btn" onClick={begin}>
              Start tracking
            </button>
          ) : (
            <button type="button" className="chip" onClick={stop}>
              Stop camera
            </button>
          )}
          <button
            type="button"
            className="chip"
            aria-pressed={voice}
            onClick={() => {
              if (!can("voice")) return show();
              if (!window.speechSynthesis)
                return report("Speech unavailable on this device.");
              sound.current = !voice;
              enable(!voice);
              lastCue.current = "";
              if (!voice)
                speak(
                  name +
                    ". " +
                    (guide[step] ||
                      "Turn sideways and keep your full body in view."),
                );
              else silence();
            }}
          >
            Voice guidance {can("voice") ? (voice ? "on" : "off") : "· Locked"}
          </button>
          {(["left", "right"] as Side[]).map((s) => (
            <button
              type="button"
              className="chip"
              aria-pressed={side === s}
              key={s}
              onClick={() => {
                currentSide.current = s;
                choose(s);
                compare();
                reps(0);
              }}
            >
              {s} side
            </button>
          ))}
        </div>
        {joint && kind === "Repetitions" && !target && (
          <label>
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => {
                automatic.current = e.target.checked;
                setAuto(e.target.checked);
                restart();
              }}
            />{" "}
            Count reps automatically across both sides. Turn off for
            selected-side counting. Changing this resets the count.
          </label>
        )}
        {visualProfile(name) &&
          kind === "Repetitions" &&
          auto &&
          !recording &&
          !target &&
          !samples.current.length && (
            <label>
              <input
                type="checkbox"
                checked={assisted}
                onChange={(e) => {
                  assisting.current = e.target.checked;
                  enableAssist(e.target.checked);
                  restart();
                }}
              />{" "}
              Motion assist · experimental
              <small>
                Use a fixed camera with only you in view. This can count
                movement when joints are hidden. Other motion can cause extra
                counts. Changing this resets the count.
              </small>
            </label>
          )}
        <div className="trackActions" role="group" aria-label="Counting mode">
          {(["Repetitions", "Hold", "Activity"] as Measure[]).map((k) => (
            <button
              type="button"
              className="chip"
              key={k}
              aria-pressed={kind === k}
              onClick={() => {
                metric.current = k;
                setKind(k);
                restart();
                report("");
              }}
            >
              {k}
            </button>
          ))}
        </div>
        <small>
          {kind === "Hold"
            ? "Start in the hold. The timer pauses if your pose shifts. Reset after getting in position."
            : kind === "Activity"
              ? "Times visible activity, including any rests in view."
              : "Start still. Complete one movement and return to the starting position. Use a trainer reference for unfamiliar movements."}
        </small>
        {(running || count > 0) && !recording && (
          <div className="trackMeter">
            <output aria-live="off">
              {count}{" "}
              {kind === "Repetitions"
                ? count === 1
                  ? "estimated rep"
                  : "estimated reps"
                : count === 1
                  ? "second"
                  : "seconds"}
            </output>
            <div className="trackActions">
              <button type="button" className="chip" onClick={restart}>
                Reset count
              </button>
              {apply &&
                timed(id) === (kind !== "Repetitions") &&
                count > 0 &&
                count <= 60 && (
                  <button
                    type="button"
                    className="chip"
                    onClick={() => apply(count)}
                  >
                    Use for set
                  </button>
                )}
            </div>
          </div>
        )}
        <video hidden ref={video} playsInline muted />
        <div className="trackScreen">
          <canvas
            ref={canvas}
            hidden={!running}
            aria-label="Live body landmarks"
          />
          <canvas
            ref={ghost}
            hidden={!target}
            aria-label="Saved reference skeleton"
          />
        </div>
        <div role="status">{message}</div>
        {running && (
          <>
            <div className="angleGrid">
              {joints.map((k) => (
                <div key={k}>
                  <small>{k}</small>
                  <b>{focus?.[k] == null ? "—" : focus[k] + "°"}</b>
                  {target && (
                    <small>
                      Ref{" "}
                      {target[side][k] == null ? "—" : target[side][k] + "°"}
                    </small>
                  )}
                </div>
              ))}
            </div>
            <div className="trackActions">
              {!target && !recording && !samples.current.length && (
                <button
                  type="button"
                  className="chip"
                  disabled={
                    !frame || !visible(frame.points[side === "left" ? 27 : 28])
                  }
                  onClick={() => {
                    compare();
                    until.current = performance.now() + 8000;
                    record(8);
                    speak("Capture one slow example now.");
                  }}
                >
                  Capture reference movement
                </button>
              )}
              {recording > 0 && <strong>{recording}s remaining</strong>}

              {target || samples.current.length || recording ? (
                <button
                  type="button"
                  className="chip"
                  onClick={() => compare()}
                >
                  Clear reference
                </button>
              ) : (
                <button
                  type="button"
                  className="chip"
                  disabled={
                    !frame ||
                    !visible(frame.points[side === "left" ? 27 : 28]) ||
                    Object.keys(frame[side]).length < 2
                  }
                  onClick={() => compare(frame)}
                >
                  Save reference pose
                </button>
              )}
            </div>
          </>
        )}
        {motion && <p>{motion}</p>}
        <small>
          Calibrate with one trainer-checked rep in 8 seconds. Pause for a
          second at the start and finish in the same position. Keep the camera
          steady. Clear the reference to remove your session calibration. Only
          joint positions and movement measurements stay in memory.
        </small>
        <small>
          {mode === "guide"
            ? "Estimates repeated movement from visible landmarks. Small movements and equipment-only actions may not register."
            : mode === "push" || mode === "plank"
              ? "Checks hip alignment."
              : mode === "curl"
                ? "Checks upper arm drift."
                : mode === "raise"
                  ? "Checks elbow bend."
                  : "Tracks " + joint + " motion for estimated reps."}{" "}
          Save a trainer-checked position and compare only at the same point in
          the movement. Clearing the camera deletes the reference. Angles are
          estimates, not safety targets. The camera cannot verify grip, load or
          cable tension.
        </small>
        {!!guide.length && (
          <div>
            <div className="trackActions">
              <button
                type="button"
                className="chip"
                aria-pressed={reading}
                onClick={narrate}
              >
                {reading ? "Stop narration" : "Read full guide"}
              </button>
              <b>
                Guide {step + 1}/{guide.length}
              </b>
              <button
                type="button"
                className="chip"
                disabled={!step}
                onClick={() => {
                  advance(step - 1);
                  speak(guide[step - 1]);
                }}
              >
                Back
              </button>
              <button
                type="button"
                className="chip"
                onClick={() => {
                  const i = (step + 1) % guide.length;
                  advance(i);
                  speak(guide[i]);
                }}
              >
                {step === guide.length - 1 ? "Repeat guide" : "Next cue"}
              </button>
            </div>
            <p>{guide[step]}</p>
          </div>
        )}
      </div>
    </details>
  );
}
