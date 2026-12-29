"use client";
import {
  useState,
  useEffect,
  useRef,
  type FormEvent,
  type CSSProperties,
} from "react";
import {
  ArrowUpRight,
  RefreshCw,
  CalendarDays,
  Users,
  Check,
  Clipboard,
  Play,
  Download,
} from "lucide-react";
import Link from "next/link";
import { useMembership } from "./Membership";
import { useWorkout, type Routine } from "./Workout";
import { useLibrary } from "./Library";
import { dashboard } from "../lib/data";
type Brand = { name: string; color: string; initials: string; welcome: string };
type Directory = {
  clubs: { id: number; name: string; owner: boolean }[];
  invites: { id: number; name: string; role: string; expires: string }[];
  canCreate: boolean;
};
type Person = {
  id: number;
  name: string;
  email: string;
  role: string;
  pending: boolean;
  expires: string;
  share: boolean;
  stats: null | { sessions: number; minutes: number; days: number };
};
type Item = {
  id: number;
  kind: string;
  created: string;
  seat: number | null;
  text: string;
  author: string;
  mine: boolean;
  routine?: Routine;
  meals?: {
    slot: string;
    title: string;
    ingredients: string[];
    steps: string;
  }[];
  minutes?: number;
  start?: string;
  status?: string;
  cents?: number;
  video?: number;
  second?: number;
  archived?: boolean;
  group?: boolean;
  hostName?: string;
};
type Room = {
  role: string;
  brand: Brand;
  people: Person[];
  records: Item[];
  features: string[];
  clients: number;
  trainers: number;
  selfSeat: number | null;
  recipes: { key: string; title: string; slot: string }[];
};
const root = "/api/v1/business";
const date = (s: string) =>
  new Date(s).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const money = (n: number) =>
  (n / 100).toLocaleString(undefined, { style: "currency", currency: "USD" });
async function api(
  path = "",
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
) {
  const file = body instanceof File;
  const response = await fetch(root + path, {
    method,
    cache: "no-store",
    headers:
      file || body === undefined ? {} : { "Content-Type": "application/json" },
    body: file ? body : JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result)
    throw Error(
      typeof result?.detail === "string"
        ? result.detail
        : "Unable to load this workspace.",
    );
  return result;
}
export default function Business() {
  const { show } = useMembership();
  const [directory, set] = useState<Directory>(),
    [cid, select] = useState(0),
    [room, load] = useState<Room>(),
    [busy, wait] = useState(false),
    [message, tell] = useState(""),
    [token, code] = useState("");
  const [tab, choose] = useState("Overview"),
    [person, pick] = useState(0),
    [query, search] = useState(""),
    [mode, change] = useState("workout");
  const [pair, compare] = useState([0, 0]);
  const { plan, save } = useWorkout(),
    { exercises } = useLibrary();
  const sequence = useRef(0);
  const main = useRef<HTMLDivElement>(null);
  function open(name: string) {
    choose(name);
    tell("");
    code("");
    main.current?.scrollIntoView({ behavior: "instant", block: "start" });
  }
  async function sync(id?: number) {
    const step = ++sequence.current;
    const d: Directory = await api();
    if (step !== sequence.current) return;
    set(d);
    const target = id ?? d.clubs[0]?.id ?? 0;
    select(target);
    if (!target) {
      load(undefined);
      return;
    }
    try {
      const r: Room = await api("/" + target);
      if (step !== sequence.current) return;
      load(r);
      if (!r.people.some((x) => x.id === person && !x.pending))
        pick(r.role === "client" ? r.selfSeat || 0 : 0);
    } catch (e) {
      if (step === sequence.current) load(undefined);
      throw e;
    }
  }
  useEffect(() => {
    sync().catch((e) => tell(e.message));
    return () => {
      sequence.current++;
    };
  }, []);
  useEffect(() => {
    if (!cid) return;
    const refresh = () => {
      if (!document.hidden && !busy) sync(cid).catch((e) => tell(e.message));
    };
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [cid, person, busy]);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    tell("");
    try {
      await fn();
    } catch (e) {
      tell(e instanceof Error ? e.message : "Request failed.");
    } finally {
      wait(false);
    }
  }
  function form(task: (data: FormData) => Promise<void>) {
    return (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const f = e.currentTarget;
      const data = new FormData(f);
      void run(async () => {
        await task(data);
        f.reset();
      });
    };
  }
  const path = "/" + cid;
  async function post(
    suffix: string,
    data?: unknown,
    method = "POST",
    msg = "Saved.",
  ) {
    const result = await api(path + suffix, data, method);
    await sync(cid);
    tell(msg);
    return result;
  }
  function seat(id: number, action: string) {
    if (
      action === "remove" &&
      !confirm("End this workspace connection? Access will stop immediately.")
    )
      return;
    void run(async () => {
      await api(path + "/seat/" + id + "?action=" + action, undefined, "PUT");
      if (id === room?.selfSeat && action === "remove") {
        load(undefined);
        select(0);
        choose("Overview");
        await sync();
      } else await sync(cid);
      tell("Access updated.");
    });
  }
  const role = room?.role,
    owner = role === "owner",
    client = role === "client",
    coach = owner || role === "trainer",
    scheduler = role === "scheduler";
  const people = room?.people || [],
    entries = room?.records || [],
    clients = people.filter((p) => p.role === "client" && !p.pending);
  const byId = (id: number | null) => people.find((p) => p.id === id);
  const current = byId(person);
  const name = (id: number | null) => byId(id)?.name || "Former member";
  const filtered = entries.filter((x) => !person || x.seat === person);
  const status = (x: Item, action: string) => {
    if (
      ["Archive", "Void", "Cancelled"].includes(action) &&
      !confirm(action + " this record?")
    )
      return;
    void run(async () => {
      await post("/records/" + x.id + "?action=" + action, undefined, "PUT");
    });
  };
  const video = (x: Item) => root + path + "/clips/" + x.id;
  const clips = filtered.filter((x) => x.kind === "video" && !x.archived);
  const library = entries.filter(
    (x) => x.kind === "video" && !x.seat && !x.archived,
  );
  const comparable = [...clips, ...(coach && person ? library : [])];
  const [metric, measure] = useState("Attendance");
  const [dateFilter, onDate] = useState("");
  const monthData = Array.from({ length: 6 }, (_, index) => {
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 1);
    const inside = (stamp: string) =>
      new Date(stamp) >= first && new Date(stamp) < last;
    const value =
      metric === "Revenue"
        ? paymentsForChart()
        : filtered.filter((x) =>
            metric === "Attendance"
              ? x.kind === "appointment" &&
                x.status === "Attended" &&
                inside(x.start!)
              : x.kind === "check-in" && inside(x.created),
          ).length;
    function paymentsForChart() {
      return filtered
        .filter(
          (x) =>
            x.kind === "payment" && x.status !== "Void" && inside(x.created),
        )
        .reduce((s, x) => s + (x.cents || 0), 0);
    }
    return {
      name: first.toLocaleDateString(undefined, { month: "short" }),
      value,
    };
  });
  const schedule = filtered
    .filter((x) => x.kind === "appointment")
    .sort((a, b) => a.start!.localeCompare(b.start!));
  const payments = filtered.filter(
    (x) => x.kind === "payment" && x.status !== "Void",
  );
  const total = payments.reduce((n, x) => n + (x.cents || 0), 0);
  const assignments = filtered.filter((x) =>
    ["workout", "meals"].includes(x.kind),
  );
  const slots = people.filter((x) => x.role === "client").length;
  const staff = people.length - slots;
  const tabs = [
    "Overview",
    ...(!client ? ["People"] : []),
    "Schedule",
    ...(!scheduler
      ? [
          "Plans",
          "Check-ins",
          "Messages",
          ...(room?.features.includes("uploads") ? ["Videos"] : []),
        ]
      : []),
    ...(owner
      ? [
          "Revenue",
          ...(room?.features.includes("branding") ? ["Branding"] : []),
        ]
      : []),
  ];
  const routineOptions = [plan, ...(plan.saved || [])];
  const brand = room?.brand;
  const amount = (x: Person) =>
    entries
      .filter(
        (i) => i.kind === "payment" && i.status !== "Void" && i.seat === x.id,
      )
      .reduce((n, i) => n + (i.cents || 0), 0);
  function recipients(multi = false) {
    if (client) return null;
    return (
      <fieldset className="bizTargets">
        <legend>{multi ? "Select clients" : "Client"}</legend>
        {multi ? (
          clients.map((p) => (
            <label key={p.id}>
              <input
                type="checkbox"
                name="to"
                value={p.id}
                defaultChecked={p.id === person}
              />
              {p.name} · #{p.id}
            </label>
          ))
        ) : (
          <select name="to" required defaultValue={person || ""}>
            <option value="">Select client</option>
            {clients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · #{p.id}
              </option>
            ))}
          </select>
        )}
        {!clients.length && (
          <p>Clients appear after they accept an invitation.</p>
        )}
      </fieldset>
    );
  }
  function editor(kind: string, label: string, multi = false) {
    return (
      <form
        key={kind + "-" + person}
        className="bizPanel bizForm"
        onSubmit={form(async (data) => {
          const seats = client
            ? [room!.selfSeat]
            : data.getAll("to").map(Number);
          if (!seats.length) throw Error("Select at least one client.");
          const body = {
            seats,
            kind,
            text: data.get("text"),
            routine: data.has("routine") ? Number(data.get("routine")) : -1,
            recipes: data.getAll("recipe"),
            start: data.get("start")
              ? new Date(String(data.get("start"))).toISOString()
              : null,
            host: Number(data.get("host") || 0),
            minutes: Number(data.get("minutes") || 45),
            cents: Math.round(Number(data.get("amount")) * 100),
            video: data.get("video") ? Number(data.get("video")) : null,
            second: Number(data.get("second")),
          };
          await post(
            "/records",
            body,
            "POST",
            kind === "message"
              ? "Message saved."
              : "Saved for " + seats.length + " client(s).",
          );
        })}
      >
        <h3>{label}</h3>
        {recipients(multi)}
        {kind === "workout" && (
          <>
            <label>
              Workout template
              <select name="routine" required>
                {routineOptions.map((r, i) => (
                  <option key={i} value={i - 1} disabled={!r.moves.length}>
                    {i === 0 ? "Current · " : ""}
                    {r.name} ({r.moves.length} exercises)
                  </option>
                ))}
              </select>
            </label>
            <div className="bizActions">
              <Link href={dashboard(2)}>Build or save a template ↗</Link>
              <Link href={dashboard(1)}>Plan with AI ↗</Link>
            </div>
          </>
        )}
        {kind === "meals" && (
          <fieldset className="bizTargets">
            <legend>Recipes · up to 12</legend>
            {room?.recipes.map((r) => (
              <label key={r.key}>
                <input type="checkbox" name="recipe" value={r.key} />
                {r.slot} · {r.title}
              </label>
            ))}
          </fieldset>
        )}
        {kind === "appointment" && (
          <div className="bizFields">
            <label>
              Start · local time
              <input type="datetime-local" name="start" required />
            </label>
            {role !== "trainer" && (
              <label>
                Session coach
                <select name="host">
                  <option value="0">Gym owner</option>
                  {people
                    .filter((x) => x.role === "trainer" && !x.pending)
                    .map((x) => (
                      <option value={x.id} key={x.id}>
                        {x.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <label>
              Duration in minutes
              <input
                type="number"
                name="minutes"
                defaultValue={45}
                min={5}
                max={480}
                required
              />
            </label>
          </div>
        )}
        {kind === "payment" && (
          <label>
            Amount received · USD
            <input
              name="amount"
              type="number"
              min="0.01"
              max={1000000}
              step="0.01"
              required
            />
          </label>
        )}
        {kind === "video" && (
          <label>
            Private demonstration
            <select name="video" required>
              <option value="">Select a video</option>
              {library.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.text}
                </option>
              ))}
            </select>
          </label>
        )}
        {kind === "feedback" && (
          <>
            <label>
              Video to annotate
              <select name="video" required>
                {clips
                  .filter((x) => x.seat)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.text} · {name(x.seat)}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Timestamp in seconds
              <input
                name="second"
                type="number"
                min={0}
                max={86400}
                required
                defaultValue={0}
              />
            </label>
          </>
        )}
        {kind === "membership" ? (
          <label>
            Membership status
            <select name="text">
              <option>Active</option>
              <option>Paused</option>
              <option>Ended</option>
            </select>
          </label>
        ) : (
          <label>
            {kind === "appointment"
              ? "Session or class name"
              : kind === "note"
                ? "Private staff note"
                : kind === "payment"
                  ? "Payment reference"
                  : "Details"}
            <textarea
              name="text"
              required
              rows={3}
              maxLength={2000}
              placeholder={
                kind === "assessment"
                  ? "Goals, training experience and agreed restrictions"
                  : kind === "check-in"
                    ? "How did training go? What needs adjusting?"
                    : "Write details here"
              }
            />
          </label>
        )}
        <button className="btn" disabled={!clients.length}>
          {label}
        </button>
      </form>
    );
  }
  function display(items: Item[], title: string) {
    return (
      <section className="bizPanel">
        <h3>{title}</h3>
        {!items.length && <p>No entries yet.</p>}
        {items.map((x) => (
          <article className="bizRecord" key={x.id}>
            <small>
              {x.kind} · {x.author}{" "}
              {x.seat && !client ? " → " + name(x.seat) : ""} ·{" "}
              {date(x.created)}
            </small>
            {x.start && (
              <strong>
                {date(x.start)} · {x.minutes} min {x.group ? " · Class" : ""} ·{" "}
                {x.hostName}
              </strong>
            )}
            {x.cents && <strong>{money(x.cents)}</strong>}
            <p>{x.text}</p>
            {x.routine && (
              <details open>
                <summary>{x.routine.name}</summary>
                {x.routine.moves.map((m, i) => (
                  <p key={i}>
                    {exercises[m.id]?.[0] || "Archived exercise"} · {m.sets} ×{" "}
                    {m.reps}
                    {m.unit === "seconds" ? "s" : ""} {m.kg ? m.kg + " kg" : ""}
                  </p>
                ))}
                {client && (
                  <Link
                    className="chip"
                    href={dashboard(2)}
                    onClick={(e) => {
                      if (
                        x.routine!.moves.some((m) => !exercises[m.id]) ||
                        !confirm(
                          "Replace your current workout in the editor? Saved routines will stay.",
                        )
                      ) {
                        e.preventDefault();
                        return;
                      }
                      save({ ...plan, ...x.routine!, date: undefined });
                    }}
                  >
                    Open in planner ↗
                  </Link>
                )}
              </details>
            )}
            {x.meals?.map((m, i) => (
              <details key={i}>
                <summary>
                  {m.slot} · {m.title}
                </summary>
                <p>{m.ingredients.join(", ")}</p>
                <p>{m.steps}</p>
              </details>
            ))}
            {x.kind === "video" && !x.archived && (
              <video
                id={"bizClip" + x.id}
                controls
                playsInline
                preload="metadata"
                src={video(x)}
              />
            )}
            {x.video && (
              <button
                className="chip"
                onClick={() => {
                  const v = document.getElementById(
                    "bizClip" + x.video,
                  ) as HTMLVideoElement | null;
                  if (v) {
                    v.scrollIntoView({ block: "center" });
                    v.currentTime = x.second || 0;
                    v.play().catch(() => tell("Press play to continue."));
                  } else tell("This video is no longer available.");
                }}
              >
                <Play size={14} /> Jump to {x.second}s
              </button>
            )}
            <div className="bizActions">
              {x.status && <b>{x.status}</b>}
              {x.kind === "appointment" &&
                x.status !== "Cancelled" &&
                (client ? ["Cancelled"] : ["Attended", "Absent", "Cancelled"])
                  .filter((a) => x.status !== a)
                  .map((a) => (
                    <button
                      className="chip"
                      key={a}
                      onClick={() => status(x, a)}
                    >
                      {a === "Cancelled" ? "Cancel booking" : a}
                    </button>
                  ))}
              {client && ["workout", "meals"].includes(x.kind) && !x.status && (
                <button className="chip" onClick={() => status(x, "Complete")}>
                  <Check size={14} />
                  Mark complete
                </button>
              )}
              {x.kind === "video" && (owner || x.mine) && (
                <button className="chip" onClick={() => status(x, "Archive")}>
                  Archive
                </button>
              )}
              {owner && x.kind === "payment" && !x.status && (
                <button className="chip" onClick={() => status(x, "Void")}>
                  Void entry
                </button>
              )}
            </div>
          </article>
        ))}
      </section>
    );
  }
  function report(p: Person) {
    const logs = entries.filter(
      (x) =>
        x.seat === p.id &&
        ["assessment", "workout", "meals", "check-in", "appointment"].includes(
          x.kind,
        ),
    );
    const file = new Blob(
      [
        [
          brand?.name,
          p.name,
          new Date().toLocaleDateString(),
          p.stats ? JSON.stringify(p.stats) : "Activity private",
          ...logs.map(
            (x) =>
              date(x.created) +
              " · " +
              x.kind +
              " · " +
              x.text +
              " " +
              (x.status || ""),
          ),
        ].join("\n"),
      ],
      { type: "text/plain" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = "progress-" + p.id + ".txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 500);
  }
  return (
    <div
      className="biz"
      style={{ "--club": brand?.color || "#ff914e" } as CSSProperties}
      ref={main}
    >
      <div className="bizActions">
        {directory?.clubs.map((c) => (
          <button
            key={c.id}
            className="chip"
            aria-pressed={cid === c.id}
            onClick={() =>
              run(async () => {
                load(undefined);
                pick(0);
                compare([0, 0]);
                open("Overview");
                measure("Attendance");
                onDate("");
                await sync(c.id);
              })
            }
          >
            {c.name}
          </button>
        ))}
        <button
          className="chip"
          disabled={busy}
          onClick={() => run(() => sync(cid || undefined))}
        >
          <RefreshCw size={14} />
          Refresh workspace
        </button>
      </div>
      <p role="status" aria-live="polite">
        {busy ? "Updating…" : message}
      </p>
      <fieldset disabled={busy} className="bizStack">
        {directory &&
          (!directory.clubs.length ||
            directory.invites.length > 0 ||
            (directory.canCreate && !directory.clubs.some((c) => c.owner))) && (
            <div className="bizGrid">
              {directory.canCreate && !directory.clubs.some((c) => c.owner) && (
                <form
                  className="bizPanel bizForm"
                  onSubmit={form(async (f) => {
                    const result = await api("", { name: f.get("name") });
                    open("Overview");
                    await sync(result.id);
                  })}
                >
                  <h3>Create your gym</h3>
                  <label>
                    Workspace name
                    <input name="name" minLength={2} maxLength={60} required />
                  </label>
                  <button className="btn">Create workspace</button>
                </form>
              )}
              {!directory.canCreate && !directory.clubs.length && (
                <section className="bizPanel">
                  <h3>Coach with FitAI</h3>
                  <p>
                    Business owners can run a private gym workspace. Invited
                    clients and trainers can join on their current plan.
                  </p>
                  <button className="chip" onClick={show}>
                    Compare plans
                  </button>
                </section>
              )}
              <form
                className="bizPanel bizForm"
                onSubmit={form(async (f) => {
                  const result = await api("/join", {
                    code: f.get("code"),
                    share: f.has("share"),
                  });
                  open("Overview");
                  await sync(result.id);
                })}
              >
                <h3>Join a workspace</h3>
                {directory.invites.map((x) => (
                  <p key={x.id}>
                    {x.name} · {x.role} · expires {date(x.expires)}
                  </p>
                ))}
                <label>
                  Invitation code
                  <input
                    required
                    name="code"
                    autoComplete="off"
                    maxLength={80}
                  />
                </label>
                <label>
                  <input type="checkbox" name="share" /> As a client, share
                  workout totals since joining for the last 30 days with
                  coaching staff.
                </label>
                <button className="btn">Join workspace</button>
              </form>
            </div>
          )}
        {room && brand && (
          <div key={cid} className="bizStack">
            <header className="bizHero">
              <div className="bizMark">{brand.initials}</div>
              <div>
                <small>{role} · Private workspace</small>
                <h2>{brand.name}</h2>
                <p>{brand.welcome || "Training, scheduling and coaching"}</p>
              </div>
            </header>
            <div className="bizNav">
              {tabs.map((t) => (
                <button
                  key={t}
                  aria-pressed={tab === t}
                  onClick={() => open(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            {!client && tab !== "Branding" && (
              <label className="bizPick">
                Client view
                <select
                  value={person}
                  onChange={(e) => {
                    pick(Number(e.target.value));
                    compare([0, 0]);
                  }}
                >
                  <option value={0}>All clients</option>
                  {clients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · #{p.id}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {tab === "Overview" && (
              <>
                <div className="bizStats">
                  {[
                    [
                      client ? "Sessions shared" : "Joined clients",
                      client
                        ? (current?.stats?.sessions ?? "Private")
                        : clients.length,
                    ],
                    [
                      "Scheduled",
                      schedule.filter((x) => x.status === "Scheduled").length,
                    ],
                    [
                      "Attended",
                      schedule.filter((x) => x.status === "Attended").length,
                    ],
                    ...(scheduler
                      ? []
                      : [
                          [
                            "Plans complete",
                            assignments.filter((x) => x.status === "Complete")
                              .length +
                              " / " +
                              assignments.length,
                          ],
                        ]),
                    ...(owner ? [["Recorded revenue", money(total)]] : []),
                  ].map(([label, value]) => (
                    <article key={label}>
                      <small>{label}</small>
                      <strong>{value}</strong>
                    </article>
                  ))}
                </div>
                {!client && (
                  <section className="bizPanel">
                    <div className="bizActions">
                      <h3>Last six months</h3>
                      {[
                        "Attendance",
                        ...(!scheduler ? ["Check-ins"] : []),
                        ...(owner ? ["Revenue"] : []),
                      ].map((t) => (
                        <button
                          key={t}
                          className="chip"
                          aria-pressed={metric === t}
                          onClick={() => measure(t)}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                    <div className="bizBars" key={metric}>
                      {monthData.map((x) => (
                        <div key={x.name}>
                          <small>
                            {metric === "Revenue" ? money(x.value) : x.value}
                          </small>
                          <i
                            style={{
                              height: Math.max(
                                2,
                                (104 * x.value) /
                                  Math.max(1, ...monthData.map((y) => y.value)),
                              ),
                            }}
                          />
                          <small>{x.name}</small>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
                {client && current && (
                  <section className="bizPanel">
                    <h3>My coaching profile</h3>
                    <p>
                      Training totals ·{" "}
                      {current.share ? "Shared with coaches" : "Private"}
                    </p>
                    <button
                      className="chip"
                      onClick={() =>
                        seat(current.id, current.share ? "private" : "share")
                      }
                    >
                      {current.share ? "Stop sharing" : "Share 30-day totals"}
                    </button>{" "}
                    <button className="chip" onClick={() => report(current)}>
                      <Download size={15} /> Progress report
                    </button>
                  </section>
                )}
                {owner && !clients.length && (
                  <button className="btn" onClick={() => open("People")}>
                    Invite your first client <ArrowUpRight size={16} />
                  </button>
                )}
                {display(
                  schedule
                    .filter(
                      (x) =>
                        x.status === "Scheduled" &&
                        Date.parse(x.start!) > Date.now(),
                    )
                    .slice(0, 5),
                  "Coming up",
                )}
                {!scheduler &&
                  display(
                    filtered
                      .filter((x) =>
                        [
                          "check-in",
                          "membership",
                          "message",
                          "assessment",
                        ].includes(x.kind),
                      )
                      .slice(0, 5),
                    "Recent updates",
                  )}
              </>
            )}
            {tab === "People" && !client && (
              <>
                {owner && (
                  <form
                    className="bizPanel bizForm"
                    onSubmit={form(async (f) => {
                      const result = await post(
                        "/invite",
                        { email: f.get("email"), role: f.get("role") },
                        "POST",
                        "Invitation ready. Share the code privately.",
                      );
                      code(result.code);
                    })}
                  >
                    <h3>Invite a member</h3>
                    <p>
                      {slots} / {room.clients} client seats · {staff} /{" "}
                      {room.trainers} staff seats including invitations
                    </p>
                    <div className="bizFields">
                      <label>
                        Email address
                        <input type="email" name="email" required />
                      </label>
                      <label>
                        Invite as
                        <select name="role">
                          <option value="client">Client</option>
                          <option value="trainer">Trainer</option>
                          <option value="scheduler">Scheduler</option>
                        </select>
                      </label>
                    </div>
                    <button className="btn">Create invitation</button>
                    {token && (
                      <div>
                        <p>One-time code · valid 7 days · no email sent</p>
                        <code>{token}</code>{" "}
                        <button
                          type="button"
                          className="chip"
                          onClick={() =>
                            navigator.clipboard
                              .writeText(token)
                              .then(() => tell("Code copied."))
                              .catch(() => tell("Select and copy the code."))
                          }
                        >
                          <Clipboard size={14} />
                          Copy code
                        </button>
                      </div>
                    )}
                  </form>
                )}
                <section className="bizPanel">
                  <h3>People & progress</h3>
                  <input
                    type="search"
                    aria-label="Search people"
                    placeholder="Name or email"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  <p>Shared activity covers up to 30 days since joining.</p>
                  {people
                    .filter(
                      (p) =>
                        (!person || p.id === person) &&
                        (p.email + " " + p.name)
                          .toLowerCase()
                          .includes(query.toLowerCase()),
                    )
                    .map((p) => (
                      <article className="bizRecord" key={p.id}>
                        <strong>
                          {p.name} · {p.role} #{p.id}
                        </strong>
                        <small>
                          {p.email}{" "}
                          {p.pending && "· pending until " + date(p.expires)}
                        </small>
                        {!p.pending && p.role === "client" && !scheduler && (
                          <p>
                            {entries.find(
                              (x) => x.seat === p.id && x.kind === "membership",
                            )?.text || "Active"}{" "}
                            ·{" "}
                            {p.stats
                              ? p.stats.sessions +
                                " sessions · " +
                                p.stats.days +
                                " days · " +
                                p.stats.minutes +
                                " minutes"
                              : "Activity private"}
                          </p>
                        )}
                        <div className="bizActions">
                          {!p.pending && p.role === "client" && (
                            <>
                              <button
                                className="chip"
                                onClick={() => {
                                  pick(p.id);
                                  open(scheduler ? "Schedule" : "Check-ins");
                                }}
                              >
                                Open profile
                              </button>
                              {coach && (
                                <button
                                  className="chip"
                                  onClick={() => report(p)}
                                >
                                  Download report
                                </button>
                              )}
                            </>
                          )}
                          {owner && !p.pending && p.role !== "client" && (
                            <button
                              className="chip"
                              onClick={() =>
                                seat(
                                  p.id,
                                  p.role === "trainer"
                                    ? "scheduler"
                                    : "trainer",
                                )
                              }
                            >
                              Switch to{" "}
                              {p.role === "trainer" ? "scheduler" : "trainer"}
                            </button>
                          )}
                          {owner && (
                            <button
                              className="chip"
                              onClick={() => seat(p.id, "remove")}
                            >
                              {p.pending
                                ? "Cancel invitation"
                                : "Remove access"}
                            </button>
                          )}
                        </div>
                      </article>
                    ))}
                </section>
                {owner &&
                  !!clients.length &&
                  editor("membership", "Update membership")}
              </>
            )}
            {tab === "Schedule" && (
              <>
                {!client &&
                  editor("appointment", "Book session or class", true)}
                <div className="bizActions">
                  <label>
                    Filter by day
                    <input
                      type="date"
                      value={dateFilter}
                      onChange={(e) => onDate(e.target.value)}
                    />
                  </label>
                  <button className="chip" onClick={() => onDate("")}>
                    All dates
                  </button>
                </div>
                {display(
                  schedule.filter(
                    (x) =>
                      !dateFilter ||
                      new Date(x.start!).toDateString() ===
                        new Date(dateFilter + "T12:00").toDateString(),
                  ),
                  "Appointments & attendance",
                )}
              </>
            )}
            {tab === "Plans" && !scheduler && (
              <>
                {coach && (
                  <>
                    <div className="bizActions">
                      {["workout", "meals"].map((t) => (
                        <button
                          className="chip"
                          key={t}
                          aria-pressed={mode === t}
                          onClick={() => change(t)}
                        >
                          {t === "workout" ? "Workout" : "Nutrition"}
                        </button>
                      ))}
                    </div>
                    {editor(
                      mode,
                      mode === "workout"
                        ? "Assign workout"
                        : "Assign meal plan",
                      true,
                    )}
                  </>
                )}
                {display(assignments, "Assigned plans")}
              </>
            )}
            {tab === "Check-ins" && !scheduler && (
              <>
                {client ? (
                  editor("check-in", "Submit check-in")
                ) : (
                  <div className="bizGrid">
                    {editor("assessment", "Share assessment")}
                    {editor("note", "Save staff note")}
                  </div>
                )}
                {display(
                  filtered.filter((x) =>
                    ["note", "assessment", "check-in"].includes(x.kind),
                  ),
                  "Client history",
                )}
              </>
            )}
            {tab === "Messages" && !scheduler && (
              <>
                {editor("message", "Send in workspace")}
                {display(
                  filtered.filter((x) => x.kind === "message"),
                  "Client & coaching staff",
                )}
              </>
            )}
            {tab === "Revenue" && owner && (
              <>
                {editor("payment", "Record payment")}
                <section className="bizPanel">
                  <h3>{money(total)} recorded</h3>
                  <p>
                    Manual ledger only. FitAI does not collect or refund funds.
                  </p>
                  {clients
                    .filter((p) => !person || p.id === person)
                    .map((p) => (
                      <p key={p.id}>
                        {p.name} · {money(amount(p))}
                      </p>
                    ))}
                </section>
                {display(
                  filtered.filter((x) => x.kind === "payment"),
                  "Ledger",
                )}
              </>
            )}
            {tab === "Branding" && owner && (
              <form
                className="bizPanel bizForm"
                onSubmit={form(async (f) => {
                  await post("/brand", Object.fromEntries(f), "PUT");
                })}
              >
                <h3>Branded client portal</h3>
                <label>
                  Gym name
                  <input
                    name="name"
                    defaultValue={brand.name}
                    minLength={2}
                    required
                    maxLength={60}
                  />
                </label>
                <label>
                  Monogram
                  <input
                    name="initials"
                    defaultValue={brand.initials}
                    maxLength={4}
                    required
                  />
                </label>
                <label>
                  Brand color
                  <input name="color" type="color" defaultValue={brand.color} />
                </label>
                <label>
                  Welcome message
                  <textarea
                    name="welcome"
                    defaultValue={brand.welcome}
                    maxLength={180}
                  />
                </label>
                <button className="btn">Save branding</button>
              </form>
            )}
            {tab === "Videos" &&
              room.features.includes("uploads") &&
              !scheduler && (
                <>
                  <form
                    className="bizPanel bizForm"
                    onSubmit={form(async (f) => {
                      await post(
                        "/clips?title=" +
                          encodeURIComponent(String(f.get("title"))),
                        f.get("file"),
                      );
                    })}
                  >
                    <h3>
                      {client
                        ? "Send a technique video"
                        : "Private coaching library"}
                    </h3>
                    <label>
                      Clip title
                      <input name="title" maxLength={120} required />
                    </label>
                    <label>
                      MP4 or WebM · up to 80 MB
                      <input
                        type="file"
                        name="file"
                        accept="video/mp4,video/webm"
                        required
                      />
                    </label>
                    <button className="btn">Upload clip</button>
                  </form>
                  {coach &&
                    !!library.length &&
                    editor("video", "Assign video", true)}
                  {comparable.length > 1 && (
                    <section className="bizPanel">
                      <h3>Compare technique</h3>
                      <div className="bizActions">
                        {["Play together", "Pause both", "Restart"].map((k) => (
                          <button
                            key={k}
                            className="chip"
                            onClick={(e) => {
                              e.currentTarget
                                .closest("section")
                                ?.querySelectorAll("video")
                                .forEach((v) => {
                                  if (k === "Restart") v.currentTime = 0;
                                  else if (k === "Pause both") v.pause();
                                  else {
                                    v.muted = true;
                                    v.play().catch(() =>
                                      tell("Could not start playback."),
                                    );
                                  }
                                });
                            }}
                          >
                            {k}
                          </button>
                        ))}
                      </div>
                      <div className="bizGrid">
                        {pair.map((v, i) => (
                          <div key={i}>
                            <select
                              aria-label={"Comparison clip " + (i + 1)}
                              value={v}
                              onChange={(e) =>
                                compare(
                                  pair.map((a, j) =>
                                    i === j ? +e.target.value : a,
                                  ),
                                )
                              }
                            >
                              <option value={0}>Select clip</option>
                              {comparable.map((x) => (
                                <option key={x.id} value={x.id}>
                                  {x.text} · {x.author}
                                </option>
                              ))}
                            </select>
                            {v > 0 && comparable.some((x) => x.id === v) && (
                              <video
                                key={v}
                                controls
                                playsInline
                                src={video({ id: v } as Item)}
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                  {clips.some((x) => x.seat) &&
                    editor("feedback", "Add timed feedback")}
                  {display(
                    [...clips, ...(coach && person ? library : [])],
                    "Clips",
                  )}
                  {display(
                    filtered.filter((x) => x.kind === "feedback"),
                    "Timed feedback",
                  )}
                </>
              )}
            {room.selfSeat && (
              <button
                className="chip"
                onClick={() => seat(room.selfSeat!, "remove")}
              >
                Leave workspace
              </button>
            )}
          </div>
        )}
      </fieldset>
    </div>
  );
}
