"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
const Chart = dynamic(() => import("./Chart"), { ssr: false });
function localDay(d: Date) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
const meals = ["breakfast", "lunch", "dinner", "snack"] as const;
type Diary = Record<(typeof meals)[number], string> & { glasses: number };
export function DiaryPanel({
  day,
  choose,
  mark,
  dirty,
  saving,
  wait,
  planned,
  onGlasses,
}: {
  day: string;
  choose: (d: string) => void;
  mark: (v: boolean) => void;
  dirty: boolean;
  saving: boolean;
  wait: (v: boolean) => void;
  planned: Partial<Record<string, string>>;
  onGlasses: (n: number) => void;
}) {
  const [data, set] = useState<Diary | null>(null);
  const [status, report] = useState("");

  useEffect(() => {
    const c = new AbortController();
    set(null);
    report("Loading diary…");
    fetch("/api/v1/nutrition/" + day, { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((d) => {
        if (!c.signal.aborted) {
          set(d);
          onGlasses(d.glasses);
          report("");
        }
      })
      .catch(() => {
        if (!c.signal.aborted) report("Unable to load diary. Reload to retry.");
      });
    return () => c.abort();
  }, [day]);
  function edit(d: Diary) {
    set(d);
    onGlasses(d.glasses);
    mark(true);
    report("Unsaved changes");
  }
  return (
    <article className="diaryBox" id="diary">
      <div className="row flex-wrap gap-4">
        <h3>Nutrition diary</h3>
        <label>
          Diary date
          <input
            type="date"
            value={day}
            disabled={saving}
            onChange={(e) => {
              if (e.target.value) choose(e.target.value);
            }}
          />
        </label>
      </div>
      {data && (
        <fieldset disabled={saving} className="min-w-0">
          <h3 className="water mt-5" key={data.glasses}>
            Water · {data.glasses} {data.glasses === 1 ? "glass" : "glasses"}
          </h3>
          <div className="actions my-5">
            <button
              className="chip"
              disabled={data.glasses >= 100}
              onClick={() => edit({ ...data, glasses: data.glasses + 1 })}
            >
              Add glass
            </button>
            <button
              className="chip"
              disabled={!data.glasses}
              onClick={() => edit({ ...data, glasses: data.glasses - 1 })}
            >
              Undo
            </button>
          </div>
          {!!Object.keys(planned).length && (
            <button
              className="chip mb-4"
              onClick={() => {
                const next = { ...data };
                for (const m of meals)
                  if (!next[m] && planned[m]) next[m] = planned[m]!;
                edit(next);
              }}
            >
              Copy planned meals into empty fields
            </button>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            {meals.map((m) => (
              <label key={m} className="capitalize">
                {m}
                <input
                  value={data[m]}
                  placeholder="What did you eat?"
                  maxLength={300}
                  onChange={(e) => edit({ ...data, [m]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <button
            className="btn mt-5"
            disabled={!dirty}
            onClick={async () => {
              wait(true);
              report("Saving…");
              const r = await fetch("/api/v1/nutrition/" + day, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data),
              }).catch(() => null);
              if (r?.ok) {
                mark(false);
                report("Diary saved");
              } else report("Could not save. Please retry.");
              wait(false);
            }}
          >
            Save diary
          </button>
        </fieldset>
      )}
      <p role="status">{status}</p>
    </article>
  );
}
type Entry = { finished: string; seconds: number; sets: number };
export function Insights({ target }: { target: number }) {
  const [rows, set] = useState<Entry[] | null>(null);
  const [failed, fail] = useState(false);
  const [offset, back] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/v1/activity", { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(set)
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, []);
  if (!rows)
    return (
      <p>
        {failed
          ? "Activity unavailable. Reload to retry."
          : "Loading activity…"}
      </p>
    );
  const now = new Date();
  const dates = Array.from(
    { length: 7 },
    (_, i) =>
      new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - ((now.getDay() + 6) % 7) - offset * 7 + i,
      ),
  );
  const groups = dates.map((d) =>
    rows.filter((r) => localDay(new Date(r.finished)) === localDay(d)),
  );
  const sessions = groups.flat();
  const days = groups.filter((g) => g.length).length;
  const minutes = groups.map(
    (g) => Math.round(g.reduce((s, r) => s + r.seconds, 0) / 6) / 10,
  );
  const sets = sessions.reduce((s, r) => s + r.sets, 0);
  const label = (d: Date) =>
    d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return (
    <>
      <div className="row mt-6 flex-wrap gap-3">
        <h3>
          {label(dates[0])} – {label(dates[6])}
        </h3>
        <div className="flex gap-2">
          <button
            className="chip"
            disabled={offset === 3}
            onClick={() => back(offset + 1)}
          >
            Earlier week
          </button>
          <button
            className="chip"
            disabled={!offset}
            onClick={() => back(offset - 1)}
          >
            Later week
          </button>
        </div>
      </div>
      <div className="summaryGrid">
        {[
          ["Workouts", sessions.length],
          [
            "Minutes",
            Math.round(sessions.reduce((s, r) => s + r.seconds, 0) / 6) / 10,
          ],
          ["Completed sets", sets],
        ].map(([key, v]) => (
          <div key={key} className="panel">
            <small>{key}</small>
            <h2>{v}</h2>
          </div>
        ))}
      </div>
      <div className="analytics">
        <article>
          <h3>Training minutes</h3>
          <Chart values={minutes} />
        </article>
        <article>
          <div className="eyebrow">Weekly target</div>
          <h2>
            {days} / {target}
          </h2>
          <p>Active days</p>
          <progress
            style={{ accentColor: "#ff7015", width: "100%" }}
            max={target}
            value={Math.min(days, target)}
          />
          <small>
            {days >= target ? "Goal reached" : target - days + " days to go"}
          </small>
        </article>
      </div>
    </>
  );
}
