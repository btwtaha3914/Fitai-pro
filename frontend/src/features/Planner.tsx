"use client";
import { useMembership, Locked } from "./Membership";
import { useState, useEffect } from "react";
import { useLibrary } from "./Library";
import { useWorkout, type Routine, type Move } from "./Workout";

export function Replacement({
  id,
  used,
  change,
}: {
  id: number;
  used: Move[];
  change: (id: number) => void;
}) {
  const { exercises } = useLibrary();
  const [query, set] = useState<string | null>(null);
  if (query === null)
    return (
      <button className="chip" onClick={() => set("")}>
        Replace
      </button>
    );
  return (
    <div className="swapBox">
      <input
        type="search"
        placeholder="Find replacement"
        aria-label="Find replacement"
        value={query}
        onChange={(e) => set(e.target.value)}
      />
      <select
        aria-label="Choose replacement"
        value=""
        onChange={(e) => {
          change(+e.target.value);
          set(null);
        }}
      >
        <option disabled value="">
          Choose exercise
        </option>
        {exercises
          .map((e, i) => ({ e, i }))
          .filter(
            ({ e, i }) =>
              !used.some((m) => m.id === i) &&
              e[0].toLowerCase().includes(query.toLowerCase()),
          )
          .sort(
            (a, b) =>
              Number(b.e[1] === exercises[id][1]) -
              Number(a.e[1] === exercises[id][1]),
          )
          .map(({ i, e }) => (
            <option value={i} key={i}>
              {e[0]} · {e[4]}
            </option>
          ))}
      </select>
      <button className="chip" onClick={() => set(null)}>
        Cancel
      </button>
    </div>
  );
}
export function day(delta = 0, base = new Date()) {
  const d = new Date(base);
  d.setDate(d.getDate() + delta);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
const labels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const levels = ["Beginner", "Intermediate", "Advanced"];
const upper = [
  "Chest",
  "Back",
  "Lats",
  "Shoulders",
  "Biceps",
  "Triceps",
  "Forearms",
  "Traps",
];
const lower = [
  "Quadriceps",
  "Hamstrings",
  "Glutes",
  "Calves",
  "Adductors",
  "Abductors",
];
const splits: Record<string, string[][]> = {
  "Full body": [[...upper, ...lower, "Core", "Obliques", "Cardio"]],
  "Upper / lower": [upper, lower],
  "Push / pull / legs": [
    ["Chest", "Shoulders", "Triceps"],
    ["Back", "Lats", "Biceps", "Forearms", "Traps"],
    lower,
  ],
};
export function Planner() {
  const { rules, refresh, show } = useMembership();
  const { plan, account, save, history } = useWorkout();
  const { exercises, groups, equipment, move, timed } = useLibrary();
  const { calendar = [], saved = [] } = plan;
  const prefs = account?.preferences;
  const [date, pick] = useState(day()),
    [split, style] = useState("Full body"),
    [goal, target] = useState(
      prefs?.goals[0] || account?.goal || "General fitness",
    ),
    [level, rank] = useState(account?.experience || levels[0]),
    [duration, length] = useState(prefs?.duration || 30),
    [gear, kit] = useState(
      equipment.filter(
        (x) =>
          x === "Bodyweight" ||
          prefs?.equipment
            .toLowerCase()
            .includes(x.toLowerCase().replace(/s$/, "")),
      ),
    ),
    [preferred, prefer] = useState(""),
    [excluded, avoid] = useState(""),
    [gap, rest] = useState(1),
    [days, choose] = useState(
      Array.from(
        { length: account?.days || 3 },
        (_, i) =>
          (new Date().getDay() + Math.floor((i * 7) / (account?.days || 3))) %
          7,
      ),
    ),
    [draft, preview] = useState<Routine[]>([]),
    [message, tell] = useState("");
  const [templates, offer] = useState<
    (Routine & { description: string; key: string })[]
  >([]);
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/v1/workout-templates", { signal: c.signal })
      .then((r) => (r.ok ? r.json() : []))
      .then(offer)
      .catch(() => {});
    return () => c.abort();
  }, []);
  const routine = { name: plan.name, moves: plan.moves };
  const done = (r: Routine) => history.some((h) => h.plan.date === r.date);
  const sorted = [...calendar].sort((a, b) => a.date!.localeCompare(b.date!));
  function open(r: Routine) {
    save({ ...plan, ...r, date: r.date });
    document.getElementById("editor")?.scrollIntoView({ behavior: "smooth" });
  }
  function schedule(rows: Routine[]) {
    const next = [
      ...calendar.filter((c) => !rows.some((r) => c.date === r.date)),
      ...rows,
    ];
    if (next.length > 100)
      return tell("Remove older dates first. Calendar holds 100 sessions.");
    save({
      ...plan,
      calendar: next,
      ...(rows.length === 1 && rows[0].moves === plan.moves
        ? { date: rows[0].date }
        : {}),
    });
    preview([]);
    tell("Calendar updated.");
  }
  const recent = history
    .slice(0, 10)
    .flatMap((h) => h.plan.moves.map((m) => exercises[m.id]))
    .filter(Boolean);
  async function generate() {
    if (rules) {
      try {
        const r = await fetch("/api/v1/membership/generate", {
          method: "POST",
        });
        if (!r.ok)
          return tell(
            (await r.json()).detail || "Plan generation unavailable.",
          );
        refresh();
      } catch {
        return tell("Unable to check your daily allowance.");
      }
    }
    const parts = splits[split] || [[split]];
    const tokens = (s: string) =>
      s
        .toLowerCase()
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
    const eligible = exercises
      .map((e, id) => ({ e, id }))
      .filter(
        ({ e }) =>
          gear.includes(e[4]) &&
          levels.indexOf(e[3]) <= levels.indexOf(level) &&
          !tokens(excluded).some((t) => e[0].toLowerCase().includes(t)),
      );
    const result: Routine[] = [];
    const occupied = [
      ...calendar.map((c) => c.date!),
      ...history.map((h) => day(0, new Date(h.finished))),
    ];
    const used = new Set<number>();
    let skipped = 0;
    for (let i = 0; i < 7; i++) {
      const d = day(i);
      if (!days.includes(new Date(d + "T12:00").getDay())) continue;
      if (occupied.some((o) => o >= day(i - gap) && o <= day(i + gap))) {
        skipped++;
        continue;
      }
      const group = parts[result.length % parts.length];
      const pool = eligible
        .filter(({ e }) => group.includes(e[1]))
        .map(({ e, id }) => {
          // Content-based nearest neighbours from completed sessions.
          const affinity =
            recent
              .map(
                (x) =>
                  Number(x[1] === e[1]) * 2 +
                  Number(x[4] === e[4]) +
                  Number(x[5] === e[5]) +
                  Number(x[0] === e[0]),
              )
              .sort((a, b) => b - a)
              .slice(0, 3)
              .reduce((a, b) => a + b, 0) / 4;
          const match = /mobil|flex|recover/i.test(goal)
            ? /Stretch|Recovery|Mobility/
            : /cardio|fat|endurance|weight loss/i.test(goal)
              ? /Cardio|Compound|Stability/
              : /Strength|Push|Pull|Compound|Lower body|Isolation/;
          return {
            id,
            e,
            score:
              affinity +
              Number(match.test(e[5])) * 5 +
              Number(
                tokens(preferred).some((t) => e[0].toLowerCase().includes(t)),
              ) *
                10 -
              Number(used.has(id)) * 6 +
              Number(e[3] === level),
          };
        });
      const moves: Move[] = [];
      const sets = level === "Beginner" ? 2 : 3;
      const count = Math.min(
        split in splits ? 8 : 4,
        Math.max(1, Math.floor(duration / (sets * 2))),
      );
      while (pool.length && moves.length < count) {
        function score(x: (typeof pool)[number]) {
          const muscles = moves.map((m) => exercises[m.id][1]);
          return (
            x.score -
            9 * Number(muscles.includes(x.e[1])) -
            5 *
              Number(
                split === "Full body" &&
                  [upper, lower].some(
                    (g) =>
                      g.includes(x.e[1]) && muscles.some((m) => g.includes(m)),
                  ),
              )
          );
        }
        pool.sort((a, b) => score(b) - score(a));
        const { id, e } = pool.shift()!;
        used.add(id);
        const base = move(id);
        moves.push({
          ...base,
          sets: Math.min(base.sets, sets),
          reps: timed(id)
            ? base.reps
            : Math.min(base.reps, /strength/i.test(goal) ? 6 : 12),
        });
      }
      if (!moves.length) {
        preview([]);
        tell(
          "No matches for " +
            group.join(", ") +
            ". Adjust equipment, split or preferences.",
        );
        return;
      }
      occupied.push(d);
      result.push({
        name: (split + " · " + labels[new Date(d + "T12:00").getDay()]).slice(
          0,
          50,
        ),
        date: d,
        moves,
      });
    }
    preview(result);
    tell(
      result.length
        ? skipped
          ? skipped + " day(s) skipped for recovery or existing bookings."
          : "Review your week before saving."
        : "Choose available days or adjust the recovery gap. Existing sessions are protected.",
    );
  }
  const next = Array.from({ length: 28 }, (_, i) => i).find(
    (i) =>
      ![
        ...calendar.map((c) => c.date!),
        ...history.map((h) => day(0, new Date(h.finished))),
      ].some((d) => d >= day(i - gap) && d <= day(i + gap)) &&
      days.includes(new Date(day(i) + "T12:00").getDay()),
  );
  function select(
    label: string,
    value: string,
    options: string[],
    change: (s: string) => void,
  ) {
    return (
      <label>
        {label}
        <select value={value} onChange={(e) => change(e.target.value)}>
          {[...new Set([value, ...options])].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <article className="weekLab">
      <div className="eyebrow">Training calendar · Next 7 days</div>
      <h2>Plan your week</h2>
      {templates.length > 0 && (
        <details>
          <summary>Coach templates · {templates.length}</summary>
          {templates.map((t) => (
            <div className="labItem" key={t.key}>
              <strong>{t.name}</strong>
              <p>{t.description}</p>
              <p>
                {t.moves
                  .map(
                    (m) =>
                      exercises[m.id]?.[0] +
                      " · " +
                      m.sets +
                      " × " +
                      m.reps +
                      (timed(m.id) ? "s" : ""),
                  )
                  .join(" • ")}
              </p>
              <button
                className="chip"
                onClick={() => {
                  if (
                    !plan.moves.length ||
                    confirm(
                      "Replace the current editor workout with this template?",
                    )
                  )
                    open({ name: t.name, moves: t.moves });
                }}
              >
                Load template
              </button>
            </div>
          ))}
        </details>
      )}
      <div className="dayGrid">
        {Array.from({ length: 7 }, (_, i) => {
          const d = day(i),
            r = calendar.find((c) => c.date === d),
            dt = new Date(d + "T12:00");
          return (
            <button
              key={d}
              aria-pressed={date === d}
              onClick={() => {
                pick(d);
                if (r) open(r);
              }}
            >
              <small>{labels[dt.getDay()]}</small>
              <strong>{dt.getDate()}</strong>
              <span>{r ? (done(r) ? "Completed" : r.name) : "Open"}</span>
            </button>
          );
        })}
      </div>
      <details
        open
        onChangeCapture={() => preview([])}
        onClickCapture={(e) => {
          if ((e.target as Element).closest("button.chip")) preview([]);
        }}
      >
        <summary>AI workout planner</summary>
        <p>
          Ranked locally by goal, preferences and similarity to {recent.length}{" "}
          previously logged movements. Duration is approximate.
        </p>
        <div className="labFields">
          {select(
            "Training goal",
            goal,
            [
              "General fitness",
              "Build muscle",
              "Strength",
              "Endurance",
              "Mobility",
            ],
            target,
          )}
          {select("Experience", level, levels, rank)}
          {select(
            "Workout split or muscle",
            split,
            [...Object.keys(splits), ...groups],
            style,
          )}
          {select(
            "Minutes",
            String(duration),
            ["10", "15", "20", "30", "45", "60", "75", "90"],
            (v) => length(+v),
          )}
          {select(
            "Rest days between sessions",
            String(gap),
            ["0", "1", "2", "3"],
            (v) => rest(+v),
          )}
          <label>
            Prefer exercises
            <input
              placeholder="Squat, curl"
              value={preferred}
              onChange={(e) => prefer(e.target.value)}
            />
          </label>
          <label>
            Exclude by name
            <input
              placeholder="Jump, burpee"
              value={excluded}
              onChange={(e) => avoid(e.target.value)}
            />
          </label>
        </div>
        {prefs?.limitations && (
          <p>
            Profile notes · {prefs.limitations}. Review exercise suitability
            yourself. Exclusions use name matching only.
          </p>
        )}
        <small>Available days</small>
        <div className="labRow">
          {labels.map((l, i) => (
            <button
              key={l}
              className="chip"
              aria-pressed={days.includes(i)}
              onClick={() =>
                choose(
                  days.includes(i) ? days.filter((x) => x !== i) : [...days, i],
                )
              }
            >
              {l}
            </button>
          ))}
        </div>
        <details>
          <summary>Equipment · {gear.join(", ") || "Choose equipment"}</summary>
          <div className="labRow">
            {equipment.map((x) => (
              <button
                key={x}
                className="chip"
                aria-pressed={gear.includes(x)}
                onClick={() =>
                  kit(
                    gear.includes(x)
                      ? gear.filter((v) => v !== x)
                      : [...gear, x],
                  )
                }
              >
                {x}
              </button>
            ))}
          </div>
        </details>
        <button className="btn" onClick={generate}>
          Generate week
        </button>
        {draft.map((r) => (
          <div className="labItem" key={r.date}>
            <strong>
              {r.date} · {r.name}
            </strong>
            <p>
              {r.moves
                .map((m) => exercises[m.id][0] + " × " + m.sets + " sets")
                .join(" • ")}
            </p>
          </div>
        ))}
        {!!draft.length && (
          <button
            className="btn"
            onClick={() =>
              draft.some((d) => calendar.some((c) => c.date === d.date))
                ? tell("Calendar changed. Generate again.")
                : schedule(draft)
            }
          >
            Save week
          </button>
        )}
      </details>
      <p role="status">{message}</p>
      <div className="labRow">
        <label>
          Training date
          <input
            type="date"
            value={date}
            onChange={(e) => pick(e.target.value)}
          />
        </label>
        <button
          className="chip"
          disabled={!plan.moves.length || !date}
          onClick={() => schedule([{ ...routine, date }])}
        >
          {calendar.some((r) => r.date === date)
            ? "Replace scheduled workout"
            : "Schedule current workout"}
        </button>
        <button
          className="chip"
          disabled={!plan.moves.length || saved.length >= 50}
          onClick={() =>
            rules?.routines && saved.length >= rules.routines
              ? show()
              : save({ ...plan, saved: [routine, ...saved] })
          }
        >
          Save a copy{" "}
          {rules?.routines ? " · " + saved.length + "/" + rules.routines : ""}
        </button>
        <button
          className="chip"
          onClick={() => open({ name: "My workout", moves: [] })}
        >
          New workout
        </button>
      </div>
      {[sorted, saved].map((rows, k) => (
        <details key={k} open={!!rows.length}>
          <summary>
            {k ? "Saved plans" : "Schedule"} · {rows.length}
          </summary>
          {rows.map((r, i) => (
            <div className="labRow" key={i}>
              <strong>
                {r.date} {r.name} · {r.moves.length} moves
              </strong>
              {!k &&
                (done(r) ? (
                  <small>Completed</small>
                ) : r.date! < day() ? (
                  <span>
                    Missed ·{" "}
                    {next !== undefined ? (
                      <button
                        className="chip"
                        onClick={() =>
                          save({
                            ...plan,
                            calendar: calendar.map((c) =>
                              c === r ? { ...r, date: day(next) } : c,
                            ),
                          })
                        }
                      >
                        Move to {day(next)}
                      </button>
                    ) : (
                      "Keep as rest"
                    )}
                  </span>
                ) : null)}
              <button
                className="chip"
                onClick={() => {
                  if (r.date) pick(r.date);
                  open(r);
                }}
              >
                Load
              </button>
              <button
                className="chip"
                disabled={!plan.moves.length}
                onClick={() =>
                  save(
                    k
                      ? {
                          ...plan,
                          saved: saved.map((c) => (c === r ? routine : c)),
                        }
                      : {
                          ...plan,
                          calendar: calendar.map((c) =>
                            c === r ? { ...routine, date: r.date } : c,
                          ),
                        },
                  )
                }
              >
                Update from editor
              </button>
              <button
                className="chip"
                onClick={() =>
                  save(
                    k
                      ? { ...plan, saved: saved.filter((c) => c !== r) }
                      : { ...plan, calendar: calendar.filter((c) => c !== r) },
                  )
                }
              >
                Remove
              </button>
            </div>
          ))}
        </details>
      ))}
    </article>
  );
}
