"use client";
import { useLibrary } from "./Library";
import { createContext, useState, useRef, useEffect, useContext } from "react";
import Link from "next/link";
import { Plus, Check, ArrowUp, Trash2, Play } from "lucide-react";
import { exercises, dashboard, poster, groups, related } from "../lib/data";
export type Move = {
  id: number;
  sets: number;
  reps: number;
  kg?: number;
  unit?: "seconds" | "reps";
};
export type Routine = { moves: Move[]; name: string; date?: string };
export type Plan = Routine & { saved?: Routine[]; calendar?: Routine[] };
const blank: Plan = { moves: [], name: "My workout" };
type Entry = { id: number; seconds: number; finished: string; plan: Plan };
type Training = {
  experience: string;
  preferences: {
    goals: string[];
    duration: number;
    equipment: string;
    environment: string;
    limitations: string;
  };
  plan: Plan;
  goal: string;
  days: number;
  history: Entry[];
};
const Context = createContext({
  plan: blank,
  save: (p: Plan) => {},
  ready: false,
  status: "",
  account: null as Training | null,
  history: [] as Entry[],
  finish: async (seconds: number, plan: Routine) => {},
});
export const useWorkout = () => useContext(Context);

export function WorkoutProvider({ children }: { children: React.ReactNode }) {
  const { exercises, phase } = useLibrary();
  const [plan, set] = useState(blank),
    [ready, start] = useState(false);
  const [account, load] = useState<Training | null>(null);
  const [status, report] = useState("Loading workout…");
  const queue = useRef(Promise.resolve());
  const version = useRef(0);
  useEffect(() => {
    if (phase === "loading") return;
    const controller = new AbortController();
    function clean(p: Plan) {
      const filter = (r: Routine) => ({
        ...r,
        moves: r.moves.filter((m) => exercises[m.id]),
      });
      return {
        ...filter(p),
        saved: p.saved?.map(filter),
        calendar: p.calendar?.map(filter),
      };
    }
    async function init() {
      const r = await fetch("/api/v1/training", {
        signal: controller.signal,
        cache: "no-store",
      });
      if (r.ok) {
        const data: Training = await r.json();
        const moves = data.plan.moves.filter((m) => exercises[m.id]);
        set(clean(data.plan));
        load(data);
        report(
          moves.length === data.plan.moves.length
            ? "Saved to account"
            : "Archived exercises removed from this view",
        );
      } else if (r.status === 401) {
        window.location.replace("/login");
        return;
      } else throw Error();
      start(true);
    }
    init().catch(() => {
      if (!controller.signal.aborted)
        report("Workout unavailable · reload to retry");
    });
    return () => controller.abort();
  }, [phase, exercises]);
  function save(p: Plan) {
    if (!ready) return;
    set(p);
    if (!account) return;
    const current = ++version.current;
    report("Saving…");
    queue.current = queue.current.then(async () => {
      if (current !== version.current) return;
      const r = await fetch("/api/v1/plan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(p),
        keepalive: true,
      }).catch(() => null);
      if (r?.ok && current === version.current)
        window.dispatchEvent(new Event("fitai:quota"));
      if (current === version.current)
        report(r?.ok ? "Saved to account" : "Save failed · retry");
    });
  }
  async function finish(seconds: number, plan: Routine) {
    if (!account) throw Error();
    const r = await fetch("/api/v1/history", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan, seconds }),
    });
    if (!r.ok) throw Error();
    const item = await r.json();
    load((a) => a && { ...a, history: [item, ...a.history].slice(0, 30) });
  }
  return (
    <Context.Provider
      value={{
        plan,
        save,
        ready,
        account,
        status,
        finish,
        history: account?.history ?? [],
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function Add({ id }: { id: number }) {
  const { exercises, move } = useLibrary();
  const { plan, save, ready } = useWorkout(),
    added = plan.moves.some((x) => x.id === id);
  if (!ready) return null;
  return (
    <button
      className="chip"
      disabled={!ready}
      aria-pressed={added}
      aria-label={(added ? "Remove " : "Add ") + exercises[id][0]}
      onClick={() =>
        save({
          ...plan,
          moves: added
            ? plan.moves.filter((x) => x.id !== id)
            : [...plan.moves, move(id)],
        })
      }
    >
      {added ? <Check size={16} /> : <Plus size={16} />}
      {added ? "Added" : "Add"}
    </button>
  );
}
export function PlanLink() {
  const { plan, ready } = useWorkout();
  if (!ready) return null;
  return (
    <Link className="btn" href={dashboard(2)}>
      Build workout · {plan.moves.length}
    </Link>
  );
}
import { Planner, Replacement } from "./Planner";
export function Builder() {
  const { exercises, active, groups, poster, move, timed } = useLibrary();
  const { plan, save, ready, status, account } = useWorkout(),
    { moves } = plan;
  const [query, search] = useState(""),
    [limit, show] = useState(16);
  const [gear, filter] = useState("All equipment"),
    [focus, choose] = useState("All muscles");
  if (!ready) return <p>{status}</p>;
  const prefs = account?.preferences;
  const preferred = [...new Set(active.map((e) => e[4]))].filter(
    (x) =>
      prefs?.equipment
        .toLowerCase()
        .includes(x.toLowerCase().replace(/s$/, "")) ||
      (prefs?.environment === "Home" && x === "Bodyweight"),
  );
  const options = exercises
    .map((e, id) => ({ e, id }))
    .filter(
      ({ e }) =>
        (gear === "All equipment" || gear === e[4]) &&
        (focus === "All muscles" || related(e, focus)) &&
        e[0].toLowerCase().includes(query.trim().toLowerCase()),
    );
  const available = options.filter((o) => !moves.some((m) => m.id === o.id));
  function update(next: Move[]) {
    save({ ...plan, moves: next });
  }
  return (
    <>
      <Planner />
      <div id="editor" className="studio">
        <article>
          <div className="eyebrow">Workout builder</div>
          <label>
            Workout name
            <input
              maxLength={50}
              value={plan.name}
              onChange={(e) => save({ ...plan, name: e.target.value })}
            />
          </label>
          <small>
            <span role="status">{status}</span>{" "}
            {status.startsWith("Save failed") && (
              <button className="chip" onClick={() => save(plan)}>
                Retry
              </button>
            )}{" "}
            · {moves.length} exercises · {moves.reduce((a, m) => a + m.sets, 0)}{" "}
            sets
          </small>
          {!moves.length && (
            <p>
              Add exercises individually or use the filters to generate a sample
              session.
            </p>
          )}
          {moves.map((m, i) => (
            <div className="move" key={i + "-" + m.id}>
              <div className="line">
                <img src={poster(m.id)} alt="" />
                <strong>{exercises[m.id][0]}</strong>
                <button
                  aria-label="Move up"
                  disabled={!i}
                  onClick={() => {
                    const next = [...moves];
                    next.splice(i, 1);
                    next.splice(i - 1, 0, m);
                    update(next);
                  }}
                >
                  <ArrowUp size={18} />
                </button>
                <button
                  aria-label="Remove exercise"
                  onClick={() => update(moves.filter((x) => x !== m))}
                >
                  <Trash2 size={17} />
                </button>
              </div>
              <div className="line">
                <Replacement
                  id={m.id}
                  used={moves}
                  change={(id) =>
                    update(moves.map((x) => (x === m ? move(id) : x)))
                  }
                />
                {(["sets", "reps"] as const).map((k) => (
                  <label key={k}>
                    {k === "reps" && timed(m.id) ? "Seconds" : k}
                    <select
                      value={m[k]}
                      onChange={(e) =>
                        update(
                          moves.map((x) =>
                            x === m ? { ...m, [k]: Number(e.target.value) } : x,
                          ),
                        )
                      }
                    >
                      {Array.from({ length: k === "sets" ? 8 : 60 }, (_, n) => (
                        <option key={n}>{n + 1}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          ))}
          {!!moves.length && (
            <>
              <div className="pills">
                {[...new Set(moves.map((m) => exercises[m.id][1]))].map(
                  (group) => (
                    <small key={group}>
                      {group} ·{" "}
                      {moves
                        .filter((m) => exercises[m.id][1] === group)
                        .reduce((a, m) => a + m.sets, 0)}{" "}
                      sets
                    </small>
                  ),
                )}
              </div>
              <Link className="btn" href={dashboard(3)}>
                Start workout <Play size={16} />
              </Link>
            </>
          )}
        </article>
        <article>
          <h3>Find exercises</h3>
          <input
            className="mt-4"
            type="search"
            aria-label="Search exercises"
            placeholder="Search exercises"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              show(16);
            }}
          />
          {prefs && (
            <div className="my-4">
              <small>
                {prefs.environment} · {prefs.duration} minutes ·{" "}
                {prefs.goals.join(" / ") || account?.goal}
              </small>
              {preferred.map((item) => (
                <button
                  className="chip mr-2 mt-2"
                  key={item}
                  onClick={() => filter(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          )}
          <div className="filters">
            <select
              aria-label="Target"
              value={focus}
              onChange={(e) => choose(e.target.value)}
            >
              {["All muscles", ...groups].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <select
              aria-label="Equipment"
              value={gear}
              onChange={(e) => filter(e.target.value)}
            >
              {["All equipment", ...new Set(active.map((e) => e[4]))].map(
                (x) => (
                  <option key={x}>{x}</option>
                ),
              )}
            </select>
          </div>
          <button
            className="chip"
            disabled={!available.length}
            onClick={() =>
              update([
                ...moves,
                ...available.slice(0, 3).map((o) => move(o.id)),
              ])
            }
          >
            Generate & add {Math.min(3, available.length)} moves
          </button>
          <small>Uses the first matching exercises outside your plan.</small>
          {!options.length && (
            <p>No matches. Change the equipment or muscle.</p>
          )}
          {options.slice(0, limit).map(({ e, id }) => (
            <div className="line" key={id}>
              <img alt="" loading="lazy" src={poster(id)} />
              <div>
                <strong>{e[0]}</strong>
                <small>{e[4]}</small>
              </div>
              <Add id={id} />
            </div>
          ))}
          {options.length > limit && (
            <button className="chip mt-4" onClick={() => show(limit + 16)}>
              Show more exercises
            </button>
          )}
        </article>
      </div>
    </>
  );
}
