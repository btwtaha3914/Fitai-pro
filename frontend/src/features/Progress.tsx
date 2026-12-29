"use client";
import { useMembership, Locked } from "./Membership";
import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Trophy,
  LockKeyhole,
  ChevronLeft,
  ChevronRight,
  Share2,
  Trash2,
  BrainCircuit,
} from "lucide-react";
import { day } from "./Planner";
import { useWorkout, type Plan } from "./Workout";
import { useLibrary } from "./Library";
import { dashboard } from "../lib/data";
const Graph = dynamic(() => import("./Chart"), { ssr: false });
type Session = { finished: string; plan: Plan; seconds: number; id: number };
type Result = {
  history: Session[];
  badges: {
    earned: string | null;
    title: string;
    metric: string;
    target: number;
    value: number;
  }[];
  measurements: { day: string; value: number; metric: string; id: number }[];
};
const display = (d: string) =>
  new Date(d + "T12:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const total = (a: number[]) => a.reduce((s, v) => s + v, 0);
const unit = (name: string) => (name === "Weight" ? "kg" : "cm");
const fmt = (s: number) => Math.floor(s / 60) + "m " + (s % 60) + "s";
export function Progress({ target }: { target: number }) {
  const { can } = useMembership();
  const { exercises, timed } = useLibrary();
  const { save, plan } = useWorkout();
  const [data, set] = useState<Result | null>(null),
    [error, fail] = useState(""),
    [reload, refresh] = useState(0);
  const [monthly, mode] = useState(false),
    [offset, back] = useState(0),
    [metric, select] = useState("Minutes"),
    [focus, choose] = useState(-1),
    [calendarDate, pick] = useState(""),
    [limit, more] = useState(10);
  const [summary, show] = useState(""),
    [busy, wait] = useState(false),
    [measure, change] = useState("Weight"),
    [value, type] = useState(""),
    [date, when] = useState(day()),
    [note, notify] = useState("");
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/v1/progress", { cache: "no-store", signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((d) => {
        set(d);
        fail("");
      })
      .catch(() => {
        if (!c.signal.aborted) fail("Progress unavailable. Try again.");
      });
    return () => c.abort();
  }, [reload]);
  async function request(path: string, method: string, body?: unknown) {
    wait(true);
    notify("");
    try {
      const r = await fetch("/api/v1/" + path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw Error();
      if (method === "GET") {
        const response = await r.json();
        show(
          response.text +
            "\n" +
            response.model +
            " · Last 7 days compared with the previous 7",
        );
      } else {
        refresh((n) => n + 1);
        type("");
        notify(
          method === "DELETE" ? "Measurement removed" : "Private entry saved",
        );
      }
    } catch {
      notify("Could not complete your request. Try again.");
    } finally {
      wait(false);
    }
  }
  if (!data || error)
    return (
      <p role="status">
        {error || "Loading your progress…"}
        {error && (
          <button className="chip" onClick={() => refresh((n) => n + 1)}>
            Retry
          </button>
        )}
      </p>
    );
  const now = new Date();
  const first = monthly
    ? new Date(now.getFullYear(), now.getMonth() - offset, 1)
    : new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - ((now.getDay() + 6) % 7) - 7 * offset,
      );
  const length = monthly
    ? new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
    : 7;
  const dates = Array.from({ length }, (_, i) => day(i, first));
  const byDay = new Map<string, Session[]>();
  const exerciseIds = new Set<number>();
  for (const session of data.history) {
    const d = day(0, new Date(session.finished));
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d)!.push(session);
    session.plan.moves.forEach((m) => exerciseIds.add(m.id));
  }
  const buckets = dates.map((s) => byDay.get(s) || []);
  const sessions = buckets.flat();
  const days = buckets.filter((x) => x.length).length;
  const sets = (entries: Session[]) =>
    total(entries.flatMap((r) => r.plan.moves.map((m) => m.sets)));
  const minutes = (entries: Session[]) =>
    Math.round(total(entries.map((r) => r.seconds)) / 6) / 10;
  const numbers = buckets.map((rows) =>
    metric === "Minutes"
      ? minutes(rows)
      : metric === "Sets"
        ? sets(rows)
        : rows.length,
  );
  const active = exerciseIds.has(focus) ? focus : [...exerciseIds][0];
  const performance = data.history.flatMap((r) => {
    const moves = r.plan.moves.filter((m) => m.id === active);
    if (!moves.length) return [];
    const holds = moves.filter(
      (m) => (m.unit ?? (timed(active) ? "seconds" : "reps")) === "seconds",
    );
    const reps = moves.filter((m) => !holds.includes(m));
    const loads = reps.flatMap((m) => (m.kg == null ? [] : [m.kg]));
    return [
      {
        date: day(0, new Date(r.finished)),
        id: r.id,
        reps: total(reps.map((m) => m.reps * m.sets)),
        seconds: total(holds.map((m) => m.reps * m.sets)),
        kg: loads.length ? Math.max(...loads) : null,
        sets: total(moves.map((m) => m.sets)),
      },
    ];
  });
  const availableLoads = performance.flatMap((r) =>
    r.kg == null ? [] : [r.kg],
  );
  const hold = performance.some((r) => r.seconds > 0);
  const [current, prior] = performance;
  const shown = calendarDate ? byDay.get(calendarDate) || [] : data.history;
  const records = data.measurements.filter((m) => m.metric === measure);
  const earned = data.badges.filter((x) => x.earned);
  function period(month: boolean, n: number) {
    mode(month);
    back(n);
    pick("");
    more(10);
  }
  return (
    <div className="pulsePage">
      <section className="pBox activityHero">
        <div className="pRow">
          <div className="pActions">
            {["Weekly", "Monthly"].map((label, i) => (
              <button
                className="chip"
                key={label}
                aria-pressed={monthly === !!i}
                onClick={() => period(!!i, 0)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="pActions">
            <button
              aria-label="Earlier period"
              onClick={() => period(monthly, offset + 1)}
            >
              <ChevronLeft />
            </button>
            <button onClick={() => period(monthly, 0)}>Today</button>
            <button
              aria-label="Later period"
              disabled={!offset}
              onClick={() => period(monthly, offset - 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
        <div className="eyebrow">
          {monthly
            ? first.toLocaleDateString("en-US", {
                month: "long",
                year: "numeric",
              })
            : display(dates[0]) + " – " + display(dates[6])}
        </div>
        <div className="pMetrics">
          {[
            ["Workouts", sessions.length],
            ["Minutes", minutes(sessions)],
            ["Completed sets", sets(sessions)],
            [
              monthly ? "Active days" : "Days / goal",
              monthly ? days : days + " / " + target,
            ],
          ].map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
        <div className="pRow">
          <h3>Training activity</h3>
          <select
            aria-label="Activity metric"
            value={metric}
            onChange={(e) => select(e.target.value)}
          >
            {["Minutes", "Sets", "Sessions"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        <Graph
          values={numbers}
          labels={monthly ? dates.map((d) => String(+d.slice(-2))) : undefined}
          metric={metric}
        />
        {!sessions.length && (
          <p>
            No workouts recorded for this period.{" "}
            <Link href={dashboard(2)}>Plan a workout ↗</Link>
          </p>
        )}
      </section>
      {can("reports") ? (
        <>
          <div className="pPair">
            <section className="pBox">
              <h3>Consistency</h3>
              <p>Choose a date to filter your history.</p>
              <div className="heatGrid">
                {["M", "T", "W", "T", "F", "S", "S"].map((x, i) => (
                  <small key={i}>{x}</small>
                ))}
                {dates.map((d, i) => (
                  <button
                    key={d}
                    style={
                      i === 0
                        ? { gridColumnStart: ((first.getDay() + 6) % 7) + 1 }
                        : undefined
                    }
                    aria-pressed={calendarDate === d}
                    aria-label={d + " · " + buckets[i].length + " workouts"}
                    className={buckets[i].length ? "trained" : ""}
                    onClick={() => {
                      pick(calendarDate === d ? "" : d);
                      more(10);
                    }}
                  >
                    {+d.slice(-2)}
                  </button>
                ))}
              </div>
              {calendarDate && (
                <a href="#history">
                  {display(calendarDate)} · {shown.length} sessions ↓
                </a>
              )}
            </section>
            <section className="pBox coachBrief">
              <BrainCircuit size={32} />
              <h3>Coach recap</h3>
              <p>
                {summary ||
                  "Compare your last seven days with the week before using your recorded sessions, sets and time."}
              </p>
              <button
                className="chip"
                disabled={busy}
                onClick={() =>
                  request(
                    "progress/summary?today=" +
                      day() +
                      "&offset=" +
                      new Date().getTimezoneOffset(),
                    "GET",
                  )
                }
              >
                {summary ? "Refresh summary" : "Generate summary"}
              </button>
              <Link className="more" href={dashboard(1)}>
                Talk to coach ↗
              </Link>
              {note.startsWith("Could") && <p role="alert">{note}</p>}
            </section>
          </div>
          <section className="pBox">
            <div className="pRow">
              <h3>Exercise performance</h3>
              {exerciseIds.size > 0 && (
                <select
                  aria-label="Exercise history"
                  value={active}
                  onChange={(e) => choose(+e.target.value)}
                >
                  {[...exerciseIds].map((id) => (
                    <option key={id} value={id}>
                      {exercises[id]?.[0] || "Archived exercise " + id}
                    </option>
                  ))}
                </select>
              )}
            </div>
            {current ? (
              <>
                <div className="pMetrics">
                  <div>
                    <small>Sessions</small>
                    <strong>{performance.length}</strong>
                  </div>
                  <div>
                    <small>
                      {hold ? "Best total hold" : "Most reps in a session"}
                    </small>
                    <strong>
                      {Math.max(
                        ...performance.map((r) => (hold ? r.seconds : r.reps)),
                      )}
                      {hold ? "s" : ""}
                    </strong>
                  </div>
                  <div>
                    <small>Heaviest logged set</small>
                    <strong>
                      {availableLoads.length
                        ? Math.max(...availableLoads) + " kg"
                        : "—"}
                    </strong>
                  </div>
                </div>
                {prior && (
                  <p>
                    Last two sessions ·{" "}
                    {hold
                      ? prior.seconds + "s → " + current.seconds + "s"
                      : prior.reps + " → " + current.reps + " reps"}
                    {prior.kg != null && current.kg != null
                      ? " · " + prior.kg + " → " + current.kg + " kg"
                      : ""}
                  </p>
                )}
                <Graph
                  values={performance
                    .slice(0, 12)
                    .reverse()
                    .map((r) => (hold ? r.seconds : r.reps))}
                  labels={performance
                    .slice(0, 12)
                    .reverse()
                    .map((r) => r.date.slice(5))}
                  metric={hold ? "Timed seconds" : "Reps"}
                />
                <p>
                  Last 12 sessions · Totals reflect logged sets. Add weight in
                  Live Workout to track your heaviest set.
                </p>
                <details>
                  <summary>All exercise records</summary>
                  {performance.map((r) => (
                    <div className="pRow pLine" key={r.id}>
                      {display(r.date)}
                      <span>
                        {r.sets} sets · {r.reps} reps · {r.seconds}s{" "}
                        {r.kg != null && " · " + r.kg + " kg"}
                      </span>
                    </div>
                  ))}
                </details>
              </>
            ) : (
              <p>
                Complete your first session to compare reps, timed sets and
                weight by exercise.
              </p>
            )}
          </section>
        </>
      ) : (
        <Locked name="Exercise performance & coach recap" />
      )}
      <section className="pBox">
        <div className="pRow">
          <h3>Milestones</h3>
          <small>
            {earned.length} / {data.badges.length} unlocked
          </small>
        </div>
        <div className="badgeGrid">
          {data.badges.map((b, i) => (
            <div
              key={b.title}
              className={b.earned ? "won" : ""}
              style={{ animationDelay: i * 0.045 + "s" }}
            >
              {b.earned ? <Trophy /> : <LockKeyhole />}
              <h4>{b.title}</h4>
              <small>
                {Math.min(b.value, b.target)} / {b.target} {b.metric}
              </small>
              <progress max={b.target} value={Math.min(b.target, b.value)} />
              {b.earned && (
                <>
                  <small>{new Date(b.earned).toLocaleDateString()}</small>
                  <Link
                    className="more"
                    href={
                      dashboard(8) + "?badge=" + encodeURIComponent(b.title)
                    }
                  >
                    <Share2 size={14} /> Share badge
                  </Link>
                </>
              )}
            </div>
          ))}
        </div>
      </section>
      <section className="pBox">
        <div className="pRow">
          <h3>Personal measurements</h3>
          <small>Optional · Only you</small>
        </div>
        <form
          className="pActions"
          onSubmit={(e) => {
            e.preventDefault();
            if (
              records.some((m) => m.day === date) &&
              !confirm("Update this measurement for " + date + "?")
            )
              return;
            void request("measurements", "PUT", {
              day: date,
              metric: measure,
              value: Number(value),
            });
          }}
        >
          <label>
            Measurement
            <select
              value={measure}
              onChange={(e) => {
                change(e.target.value);
                type("");
              }}
            >
              {["Weight", "Waist", "Chest", "Hips", "Upper arm", "Thigh"].map(
                (x) => (
                  <option key={x}>{x}</option>
                ),
              )}
            </select>
          </label>
          <label>
            Recorded on
            <input
              required
              type="date"
              max={day()}
              value={date}
              onChange={(e) => when(e.target.value)}
            />
          </label>
          <label>
            Value ({unit(measure)})
            <input
              required
              type="number"
              min="0.01"
              max="2000"
              step="0.01"
              value={value}
              onChange={(e) => type(e.target.value)}
            />
          </label>
          <button className="btn" disabled={busy}>
            Save measurement
          </button>
        </form>
        <p role="status">{note}</p>
        {records.map((m) => (
          <div className="pRow pLine" key={m.id}>
            {display(m.day)}
            <strong>
              {m.value} {unit(m.metric)}
            </strong>
            <button
              aria-label={"Delete " + m.metric + " " + m.day}
              disabled={busy}
              onClick={() => {
                if (confirm("Delete this private entry?"))
                  void request("measurements/" + m.id, "DELETE");
              }}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </section>
      <section id="history" className="pBox">
        <div className="pRow">
          <h3>Training history</h3>
          {calendarDate && (
            <button className="chip" onClick={() => pick("")}>
              Clear date filter
            </button>
          )}
        </div>
        {!shown.length && <p>No recorded sessions.</p>}
        {shown.slice(0, limit).map((r) => (
          <details key={r.id}>
            <summary>
              {r.plan.name || "Workout"} ·{" "}
              {new Date(r.finished).toLocaleString()} · {fmt(r.seconds)}
            </summary>
            {r.plan.moves.map((m, i) => (
              <p key={i}>
                {exercises[m.id]?.[0] || "Archived exercise"} · {m.sets} ×{" "}
                {m.reps} {m.unit || (timed(m.id) ? "seconds" : "reps")}
                {m.kg != null && " · " + m.kg + " kg"}
              </p>
            ))}
            <Link
              className="chip"
              href={dashboard(2)}
              onClick={() =>
                save({
                  ...plan,
                  name: r.plan.name,
                  date: undefined,
                  moves: r.plan.moves
                    .filter((x) => exercises[x.id])
                    .map(({ id, sets, reps }) => ({ id, sets, reps })),
                })
              }
            >
              Reuse workout
            </Link>
          </details>
        ))}
        {shown.length > limit && (
          <button className="chip" onClick={() => more(limit + 10)}>
            Show more sessions
          </button>
        )}
      </section>
    </div>
  );
}
