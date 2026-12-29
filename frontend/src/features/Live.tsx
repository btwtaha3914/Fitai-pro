"use client";
import { useMembership, Locked } from "./Membership";
import { useEffect, useState, useRef } from "react";
import { useWorkout, type Move, type Routine } from "./Workout";
import { useLibrary } from "./Library";
import { Replacement } from "./Planner";
import BodyTracker from "./BodyTracker";
import { Demo } from "./Demo";
import { VideoChoices } from "./VideoPlayer";
import Link from "next/link";
import { dashboard } from "../lib/data";
const clock = (t: number) =>
  Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
export function Live() {
  const { plan, ready, status } = useWorkout();
  const { move, exercises } = useLibrary();
  if (!ready) return <p>{status}</p>;
  const fallback = exercises[1] ? 1 : exercises.findIndex(Boolean);
  if (fallback < 0) return <p>No available exercises</p>;
  return (
    <Session
      initial={
        plan.moves.length
          ? plan
          : { name: "Quick workout", moves: [{ ...move(fallback), sets: 3 }] }
      }
    />
  );
}
function Session({ initial }: { initial: Routine }) {
  const { can, show } = useMembership();
  const { exercises, poster, move, timed } = useLibrary();
  const { finish, account } = useWorkout();
  const [sequence, change] = useState(() =>
    initial.moves.flatMap((m) =>
      Array.from({ length: m.sets }, () => ({ ...m, sets: 1 })),
    ),
  );
  const [logged, record] = useState<Move[]>([]),
    [running, run] = useState(false),
    [time, tick] = useState(0),
    [until, rest] = useState(0),
    [start, mark] = useState(0),
    [duration, setDuration] = useState(60),
    [voice, speak] = useState(false),
    [teaching, teach] = useState(false),
    [status, report] = useState("");
  const index = logged.length,
    total = sequence.length,
    complete = index === total;
  const current = sequence[Math.min(index, total - 1)],
    exercise = exercises[current.id];
  const [load, setLoad] = useState("");
  const [actual, adjust] = useState(current.reps);
  const remaining = Math.max(0, until - time),
    work = Math.max(0, time - start);
  const countdown =
    remaining || (timed(current.id) ? Math.max(0, actual - work) : 0);
  const last = useRef("");
  useEffect(() => {
    if (!running) return;
    const begin = Date.now(),
      offset = time;
    const timer = setInterval(
      () => tick(offset + Math.floor((Date.now() - begin) / 1000)),
      200,
    );
    return () => clearInterval(timer);
  }, [running]);
  useEffect(() => {
    if (!can("voice") || !voice || !running || !("speechSynthesis" in window))
      return;
    const key = index + "-" + until + "-" + countdown;
    if (
      last.current !== key &&
      countdown <= 3 &&
      (remaining || timed(current.id) || (until === time && until > 0))
    ) {
      last.current = key;
      if (speechSynthesis.speaking) return;
      speechSynthesis.speak(
        new SpeechSynthesisUtterance(
          countdown ? String(countdown) : until === time ? "Begin" : "Time",
        ),
      );
    }
  }, [voice, running, countdown, index, until, time]);
  useEffect(
    () => () => {
      window.speechSynthesis?.cancel();
    },
    [],
  );
  async function log(rows: Move[]) {
    report("Saving session…");
    try {
      await finish(time, {
        name: initial.name,
        date: initial.date,
        moves: rows,
      });
      report(account ? "Session saved" : "Session saved in this tab");
    } catch {
      report("Could not save session");
    }
  }
  function finishSet() {
    const row: Move = {
      id: current.id,
      sets: 1,
      reps: actual,
      unit: timed(current.id) ? "seconds" : "reps",
      ...(!timed(current.id) && load !== "" ? { kg: Number(load) } : {}),
    };
    const rows = [...logged, row];
    if (sequence[index + 1]?.id !== current.id) setLoad("");
    record(rows);
    if (rows.length === total) {
      run(false);
      void log(rows);
      return;
    }
    adjust(sequence[index + 1].reps);
    rest(time + duration);
    mark(time + duration);
  }
  if (complete)
    return (
      <article className="weekLab">
        <div className="eyebrow">Workout summary · {initial.name}</div>
        <h2>Session complete</h2>
        <p>
          {total} / {total} sets · {clock(time)} elapsed ·{" "}
          {logged.reduce((s, m) => s + (timed(m.id) ? 0 : m.reps), 0)} reps
        </p>
        {logged.map((m, i) => (
          <div key={i} className="labItem">
            {i + 1} · {exercises[m.id][0]} · {m.reps}{" "}
            {timed(m.id) ? "seconds" : "reps"}
            {m.kg != null && " · " + m.kg + " kg"}
          </div>
        ))}
        <p role="status">{status}</p>
        {status.startsWith("Could") && (
          <button className="chip" onClick={() => log(logged)}>
            Retry
          </button>
        )}
        <div className="labRow">
          <Link className="btn" href={dashboard(7)}>
            Workout history
          </Link>
          <button
            className="chip"
            disabled={status.startsWith("Saving")}
            onClick={() => {
              record([]);
              tick(0);
              mark(0);
              rest(0);
              adjust(sequence[0].reps);
              report("");
            }}
          >
            Reset
          </button>
        </div>
      </article>
    );
  return (
    <article className="split live">
      {teaching ? (
        <div className="liveTeaching">
          <Demo key={index + "-" + current.id} id={current.id} apply={adjust} />
        </div>
      ) : (
        <div className="liveTeaching">
          <VideoChoices key={current.id} id={current.id} />
          <BodyTracker
            key={"track-" + index + "-" + current.id}
            id={current.id}
            apply={adjust}
          />
        </div>
      )}
      <div>
        <button
          className="chip mb-3"
          onClick={() => {
            run(false);
            teach(!teaching);
          }}
        >
          {teaching ? "Close instructor" : "Open instructor"}
        </button>
        <h2>{exercise[0]}</h2>
        <div className="labRow">
          <div
            className="timerRing"
            role="progressbar"
            aria-label="Sets completed"
            aria-valuenow={index}
            aria-valuemin={0}
            aria-valuemax={total}
          >
            <svg viewBox="0 0 110 110">
              <circle cx="55" cy="55" r="49" />
              <circle
                cx="55"
                cy="55"
                r="49"
                pathLength="100"
                strokeDasharray="100"
                strokeDashoffset={100 - (index / total) * 100}
              />
            </svg>
            <strong>
              {clock(remaining || (timed(current.id) ? countdown : work))}
            </strong>
          </div>
          <div>
            <small>
              {remaining
                ? "Rest"
                : timed(current.id)
                  ? "Time left"
                  : "Set timer"}
            </small>
            <p>
              {index} / {total} sets · {clock(time)} elapsed
            </p>
          </div>
        </div>
        <p>
          Target · {current.reps} {timed(current.id) ? "seconds" : "reps"}
          <br />
          Next ·{" "}
          {sequence[index + 1]
            ? exercises[sequence[index + 1].id][0]
            : "Finish session"}
        </p>
        <div className="labRow">
          <label>
            {timed(current.id) ? "Seconds" : "Reps"}
            <select value={actual} onChange={(e) => adjust(+e.target.value)}>
              {Array.from({ length: 60 }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>
          </label>
          {!timed(current.id) && (
            <label>
              Load (kg, optional)
              <input
                style={{ width: "9rem" }}
                type="number"
                inputMode="decimal"
                min="0"
                max="2000"
                step="any"
                placeholder="Unlogged"
                value={load}
                onChange={(e) => {
                  if (e.target.validity.valid) setLoad(e.target.value);
                }}
              />
            </label>
          )}
          <label>
            Rest
            <select
              value={duration}
              onChange={(e) => setDuration(+e.target.value)}
            >
              {[0, 15, 30, 45, 60, 90, 120, 180].map((t) => (
                <option key={t} value={t}>
                  {t}s
                </option>
              ))}
            </select>
          </label>
          <button
            className="chip"
            aria-pressed={voice}
            onClickCapture={(e) => {
              if (!can("voice")) {
                e.stopPropagation();
                show();
              }
            }}
            onClick={() => {
              if (!window.speechSynthesis) {
                report("Voice unavailable in this browser");
                return;
              }
              speechSynthesis.cancel();
              if (!voice)
                speechSynthesis.speak(
                  new SpeechSynthesisUtterance("Countdown on"),
                );
              speak(!voice);
            }}
          >
            Voice {!can("voice") ? "· Locked" : voice ? "on" : "off"}
          </button>
        </div>
        <div className="labRow">
          <button className="btn" onClick={() => run(!running)}>
            {running ? "Pause" : time || index ? "Resume" : "Start timer"}
          </button>
          {remaining ? (
            <button
              className="chip"
              onClick={() => {
                rest(0);
                mark(time);
              }}
            >
              Skip rest
            </button>
          ) : (
            <button className="chip" disabled={!running} onClick={finishSet}>
              Finish set
            </button>
          )}
        </div>
        {!running ? (
          <Replacement
            id={current.id}
            used={sequence}
            change={(id) => {
              change(
                sequence.map((m, i) =>
                  i >= index && m.id === current.id
                    ? { ...move(id), sets: 1 }
                    : m,
                ),
              );
              setLoad("");
              adjust(move(id).reps);
              mark(Math.max(time, until));
              teach(false);
            }}
          />
        ) : (
          <small>Pause to replace remaining sets.</small>
        )}
        <p role="status">{status}</p>
      </div>
    </article>
  );
}
