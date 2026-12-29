"use client";
import { useState, useEffect } from "react";
import {
  LayoutDashboard,
  Users,
  Dumbbell,
  CalendarDays,
  Apple,
  ShieldCheck,
  ChartColumn,
  Settings,
  KeyRound,
  History,
  Brain,
  Wallet,
  Film,
  PanelLeft,
  Sun,
  Bell,
  Search,
  RefreshCw,
  Trash2,
  Plus,
  ArrowUp,
  ArrowRight,
} from "lucide-react";
import dynamic from "next/dynamic";
import { FieldReviews } from "./FieldReviews";
import { VideoManager } from "./VideoManager";
import { Finance } from "./Billing";
import { Plans } from "./Membership";
import { LibraryAdmin } from "./LibraryAdmin";
import { useLibrary } from "./Library";
const Chart = dynamic(() => import("./Chart"), { ssr: false });
const names = [
  "Overview",
  "Users",
  "Exercises",
  "Workouts",
  "Nutrition",
  "Moderation",
  "Analytics",
  "Settings",
  "Roles",
  "Audit",
  "AI usage",
  "Finance",
  "Plans",
  "Videos",
  "Reviews",
];
const icons = [
  LayoutDashboard,
  Users,
  Dumbbell,
  CalendarDays,
  Apple,
  ShieldCheck,
  ChartColumn,
  Settings,
  KeyRound,
  History,
  Brain,
  Wallet,
  KeyRound,
  Film,
  ShieldCheck,
];
const gates = [
  "",
  "users",
  "exercises",
  "workouts",
  "nutrition",
  "moderation",
  "analytics",
  "settings",
  "roles",
  "audit",
  "ai",
  "finance",
  "plans",
  "videos",
  "reviews",
];
const visible = (access: string[], i: number) =>
  i === 0 || access.includes(gates[i]);
type Summary = {
  access: string[];
  role: string;
  labels: Record<string, string>;
  grants: Record<string, string[]>;
  staff: Record<string, number>;
  conversations: number;
  selfId: number;
  users: number;
  suspended: number;
  active: number;
  sessions: number;
  reports: number;
  exercises: number;
  series: { day: string; members: number; workouts: number; posts: number }[];
  events: { actor: number | null; at: string; operation: string }[];
  settings: {
    banner?: string;
    featured?: boolean;
    tour?: boolean;
    faq?: boolean;
    signup: boolean;
    posting: boolean;
    notice: string;
  };
  revision: number;
};
type Member = {
  membership?: {
    tier: string;
    revision: number;
    expires: string | null;
    source: string;
  };
  id: number;
  name: string;
  email: string;
  role: string;
  suspended: boolean;
  access: string[];
  created: string;
};
type Flag = {
  id: number;
  content: string;
  author: string;
  reasons: string[];
  hidden: boolean;
  created: string;
  parent: number | null;
};
type Line = { id: number; sets?: number; reps?: number; grams?: number };
type RecordInfo = {
  key: string;
  published: boolean;
  revision: number;
  title?: string;
  name?: string;
  slot?: string;
  description?: string;
  steps?: string;
  minutes?: number;
  moves?: Line[];
  ingredients?: Line[];
};
type Catalog = {
  workouts: RecordInfo[];
  recipes: RecordInfo[];
  foods: { name: string; id: number; allergen: string }[];
};
type Mutate = (route: string, payload: object, msg: string) => Promise<boolean>;
async function api(path: string, body?: object, signal?: AbortSignal) {
  const res = await fetch("/api/v1/admin/" + path, {
    signal,
    cache: "no-store",
    method: body ? "PUT" : "GET",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) location.replace("/login");
  const result = await res.json();
  if (!res.ok) throw Error(result.detail || "Unable to complete the request.");
  return result;
}
function Editor({
  food,
  items,
  save,
}: {
  food: boolean;
  items: Catalog;
  save: Mutate;
}) {
  const { exercises, timed } = useLibrary();
  const empty = (): RecordInfo => ({
    key: "",
    revision: 0,
    published: false,
    slot: "breakfast",
    minutes: 15,
  });
  const [draft, edit] = useState(empty),
    [q, query] = useState(""),
    [search, filter] = useState("");
  const lines = (food ? draft.ingredients : draft.moves) || [];
  const rows = food ? items.recipes : items.workouts;
  const pool = food
    ? items.foods
    : exercises
        .map((e, id) => ({ id, name: e[0], allergen: "" }))
        .filter(Boolean);
  const label = (id: number) =>
    pool.find((x) => x.id === id)?.name || "Unavailable #" + id;
  const matches = pool.filter(
    (x) =>
      x.name.toLowerCase().includes(search.trim().toLowerCase()) &&
      !lines.some((l) => l.id === x.id),
  );
  const tags = [
    ...new Set(
      pool
        .filter((x) => x.allergen && lines.some((l) => l.id === x.id))
        .map((x) => x.allergen),
    ),
  ];
  const change = (list: Line[]) =>
    edit({ ...draft, [food ? "ingredients" : "moves"]: list });
  function update(i: number, patch: Partial<Line>) {
    change(lines.map((l, n) => (i === n ? { ...l, ...patch } : l)));
  }
  function start(r: RecordInfo) {
    edit(r);
    filter("");
  }
  async function store(published: boolean) {
    const body = food
      ? {
          title: draft.title,
          steps: draft.steps,
          slot: draft.slot,
          minutes: draft.minutes,
          ingredients: lines,
        }
      : { name: draft.name, description: draft.description, moves: lines };
    const url =
      (food ? "recipes" : "workouts") +
      "?published=" +
      published +
      "&revision=" +
      draft.revision +
      "&key=" +
      encodeURIComponent(draft.key);
    if (
      published &&
      draft.published &&
      !confirm("Update this entry for all members?")
    )
      return;
    if (
      !published &&
      draft.published &&
      !confirm("Archive this entry? It will no longer be suggested to members.")
    )
      return;
    if (
      await save(
        url,
        body,
        published ? "Published to members" : "Saved in archive",
      )
    )
      start(empty());
  }
  return (
    <div className="editPair">
      <section className="pBox">
        <h3>{food ? "Recipe library" : "Workout templates"}</h3>
        <button className="chip" type="button" onClick={() => start(empty())}>
          <Plus size={14} /> New {food ? "recipe" : "workout"}
        </button>
        <input
          type="search"
          placeholder="Filter content"
          aria-label="Filter content"
          value={q}
          onChange={(e) => query(e.target.value)}
        />
        <div className="contentList">
          {!rows.length && <p>Create the first template.</p>}
          {rows
            .filter((r) =>
              (r.title || r.name || "").toLowerCase().includes(q.toLowerCase()),
            )
            .map((r) => (
              <button
                type="button"
                key={r.key}
                aria-pressed={draft.key === r.key}
                onClick={() => start(r)}
              >
                {r.title || r.name}
                <small>
                  {r.published ? "Published" : "Archived"} · v{r.revision}
                </small>
              </button>
            ))}
        </div>
      </section>
      <form
        className="pBox"
        onSubmit={(e) => {
          e.preventDefault();
          void store(true);
        }}
      >
        <div className="eyebrow">
          {draft.key ? "Edit" : "Create"} {food ? "recipe" : "workout"}
        </div>
        <label>
          {food ? "Recipe title" : "Workout name"}
          <input
            required
            maxLength={food ? 100 : 50}
            value={(food ? draft.title : draft.name) || ""}
            onChange={(e) =>
              edit({ ...draft, [food ? "title" : "name"]: e.target.value })
            }
          />
        </label>
        {food && (
          <div className="pActions">
            <label>
              Meal
              <select
                disabled={!!draft.key}
                value={draft.slot}
                onChange={(e) => edit({ ...draft, slot: e.target.value })}
              >
                {["breakfast", "lunch", "dinner", "snack"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Minutes
              <input
                type="number"
                required
                min={1}
                max={720}
                value={draft.minutes || ""}
                onChange={(e) => edit({ ...draft, minutes: +e.target.value })}
              />
            </label>
          </div>
        )}
        <label>
          {food ? "Preparation steps" : "Description"}
          <textarea
            required
            rows={4}
            maxLength={food ? 3000 : 500}
            value={(food ? draft.steps : draft.description) || ""}
            onChange={(e) =>
              edit({
                ...draft,
                [food ? "steps" : "description"]: e.target.value,
              })
            }
          />
        </label>
        <p>
          {food
            ? "Ingredients per portion · Use the listed cooked or raw weights."
            : "Members can copy a published template into their planner."}
        </p>
        {lines.map((l, i) => (
          <div className="editLine" key={l.id}>
            <strong>
              {i + 1}. {label(l.id)}
            </strong>
            <div className="pActions">
              {food ? (
                <label>
                  Grams
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    required
                    value={l.grams || ""}
                    onChange={(e) => update(i, { grams: +e.target.value })}
                  />
                </label>
              ) : (
                <>
                  <label>
                    Sets
                    <input
                      type="number"
                      min={1}
                      max={8}
                      required
                      value={l.sets || ""}
                      onChange={(e) => update(i, { sets: +e.target.value })}
                    />
                  </label>
                  <label>
                    {timed(l.id) ? "Seconds" : "Reps"}
                    <input
                      type="number"
                      min={1}
                      max={60}
                      required
                      value={l.reps || ""}
                      onChange={(e) => update(i, { reps: +e.target.value })}
                    />
                  </label>
                </>
              )}
              <button
                type="button"
                disabled={!i}
                aria-label="Move up"
                onClick={() => {
                  const next = [...lines];
                  next.splice(i, 1);
                  next.splice(i - 1, 0, l);
                  change(next);
                }}
              >
                <ArrowUp size={16} />
              </button>
              <button
                type="button"
                aria-label="Remove item"
                onClick={() => change(lines.filter((x) => x.id !== l.id))}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
        <input
          type="search"
          aria-label="Search available items"
          placeholder={food ? "Search ingredients" : "Search exercises"}
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
        <select
          value=""
          aria-label="Add item"
          disabled={lines.length >= 30}
          onChange={(e) => {
            const id = +e.target.value;
            change([
              ...lines,
              food
                ? { id, grams: 100 }
                : { id, sets: 2, reps: timed(id) ? 30 : 8 },
            ]);
            filter("");
          }}
        >
          <option disabled value="">
            Add {food ? "ingredient" : "exercise"} · {matches.length} matches
          </option>
          {matches.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
        {food && (
          <p>
            Ingredient tags · {tags.join(", ") || "None listed"}. Check packaged
            ingredients before publishing.
          </p>
        )}
        <div className="pActions">
          <button className="btn" disabled={!lines.length}>
            {draft.published ? "Update" : "Publish"}
          </button>
          <button
            className="chip"
            type="button"
            disabled={
              !lines.length ||
              !(draft.name || draft.title) ||
              !(draft.description || draft.steps)
            }
            onClick={() => store(false)}
          >
            {draft.published ? "Archive" : "Save unpublished"}
          </button>
        </div>
      </form>
    </div>
  );
}
export default function Admin() {
  const [filter, filterBy] = useState(""),
    [find, look] = useState(""),
    [light, theme] = useState(false),
    [compact, collapse] = useState(false),
    [auditSearch, trace] = useState(""),
    [preview, view] = useState("");
  const [tab, choose] = useState(0),
    [overview, show] = useState<Summary | null>(null),
    [members, list] = useState<{ users: Member[]; total: number }>({
      users: [],
      total: 0,
    }),
    [catalog, content] = useState<Catalog | null>(null),
    [flags, queue] = useState<Flag[]>([]);
  const [period, range] = useState("30"),
    [metric, measure] = useState<"members" | "workouts" | "posts">("workouts"),
    [query, search] = useState(""),
    [offset, page] = useState(0),
    [action, select] = useState<{ user: Member; verb: string } | null>(null);
  const [refresh, update] = useState(0),
    [loading, load] = useState(true),
    [busy, wait] = useState(false),
    [status, tell] = useState("");
  useEffect(() => {
    const n = names.indexOf(location.hash.slice(1));
    if (n >= 0) choose(n);
  }, []);
  useEffect(() => {
    const c = new AbortController();
    load(true);
    async function get() {
      const summary = await api(
        "overview?period=" + period,
        undefined,
        c.signal,
      );
      show(summary);
      if (!visible(summary.access, tab)) {
        choose(0);
        return;
      }
      if (tab === 1)
        list(
          await api(
            "users?q=" +
              encodeURIComponent(query) +
              "&role=" +
              filter +
              "&offset=" +
              offset,
            undefined,
            c.signal,
          ),
        );
      if (tab === 3 || tab === 4)
        content(await api("content", undefined, c.signal));
      if (tab === 5) queue(await api("community", undefined, c.signal));
    }
    const timer = setTimeout(
      () =>
        get()
          .catch((e) => {
            if (!c.signal.aborted) tell(e.message);
          })
          .finally(() => {
            if (!c.signal.aborted) load(false);
          }),
      tab === 1 ? 200 : 0,
    );
    return () => {
      clearTimeout(timer);
      c.abort();
    };
  }, [tab, period, offset, query, filter, refresh]);
  async function save(path: string, payload: object, notice: string) {
    if (busy) return false;
    wait(true);
    tell("");
    try {
      await api(path, payload);
      tell(notice);
      update((n) => n + 1);
      return true;
    } catch (e) {
      tell(e instanceof Error ? e.message : "Request failed");
      return false;
    } finally {
      wait(false);
    }
  }
  function open(i: number) {
    choose(i);
    look("");
    view("");
    select(null);
    tell("");
    history.replaceState(history.state, "", "#" + names[i]);
  }
  const s = overview;
  const can = (scope: string) => !!s?.access.includes(scope);
  const monitor = can("moderation");
  useEffect(() => {
    if (!monitor) return;
    const c = new AbortController();
    const interval = setInterval(async () => {
      if (document.hidden) return;
      try {
        const response = await fetch("/api/v1/admin/overview?period=7", {
          cache: "no-store",
          signal: c.signal,
        });
        if ([401, 403].includes(response.status)) {
          location.reload();
          return;
        }
        if (!response.ok) return;
        const { reports } = await response.json();
        if (!c.signal.aborted)
          show((old) =>
            old && old.reports !== reports ? { ...old, reports } : old,
          );
      } catch {
        /* Retry on the next visible interval. */
      }
    }, 30000);
    return () => {
      clearInterval(interval);
      c.abort();
    };
  }, [monitor]);
  const sum = (field: "members" | "workouts" | "posts") =>
    s?.series.reduce((n, x) => n + x[field], 0) || 0;
  const trend = s && (
    <section className="pBox adminTrend">
      <div className="pRow">
        <h3>Platform activity</h3>
        <select
          aria-label="Reporting period"
          value={period}
          onChange={(e) => range(e.target.value)}
        >
          {[7, 30, 90].map((n) => (
            <option key={n} value={n}>
              Last {n} days
            </option>
          ))}
        </select>
      </div>
      <div className="pActions">
        {(["workouts", "members", "posts"] as const).map((k) => (
          <button
            key={k}
            className="chip"
            aria-pressed={metric === k}
            onClick={() => measure(k)}
          >
            {sum(k)}{" "}
            {k === "members"
              ? "new members"
              : k === "posts"
                ? "posts & replies"
                : "workouts"}
          </button>
        ))}
      </div>
      <Chart
        labels={s.series.map((x) => x.day.slice(5))}
        values={s.series.map((x) => x[metric])}
        metric={metric}
      />
      <small>
        Daily totals in UTC · {s.active} distinct members completed workouts in
        this period.
      </small>
    </section>
  );
  return (
    <div
      className={
        "pulsePage controlRoom" +
        (light ? " dayOps" : "") +
        (compact ? " compactOps" : "")
      }
    >
      <div className="opsBar">
        <button
          className="chip"
          aria-label="Collapse navigation"
          aria-pressed={compact}
          onClick={() => collapse(!compact)}
        >
          <PanelLeft size={17} />
        </button>
        <strong>{s?.labels[s.role] || "Workspace"}</strong>
        <label>
          <Search size={16} />
          <input
            type="search"
            aria-label="Search admin tools"
            placeholder="Find a tool"
            value={find}
            onChange={(e) => {
              look(e.target.value);
              collapse(false);
            }}
          />
        </label>
        {can("moderation") && (
          <button
            className="chip"
            aria-label={"Open reports queue · " + (s?.reports ?? 0)}
            title="Open reports · updated every 30 seconds"
            disabled={busy}
            onClick={() => (tab === 5 ? update((n) => n + 1) : open(5))}
          >
            <Bell size={16} /> <span aria-live="polite">{s?.reports}</span>
          </button>
        )}
        <button
          className="chip"
          aria-label="Light workspace"
          aria-pressed={light}
          onClick={() => theme(!light)}
        >
          <Sun size={16} />
        </button>
      </div>
      <div className="opsGrid">
        <div>
          <div className="adminNav">
            {names.map((name, i) => {
              if (
                !s ||
                !visible(s.access, i) ||
                !name.toLowerCase().includes(find.trim().toLowerCase())
              )
                return null;
              const Icon = icons[i];
              return (
                <button
                  key={name}
                  title={name}
                  aria-label={name}
                  disabled={busy}
                  aria-pressed={tab === i}
                  onClick={() => open(i)}
                >
                  <Icon size={16} />
                  <span>{name}</span>
                </button>
              );
            })}
          </div>
          {s &&
            !names.some(
              (n, i) =>
                visible(s.access, i) &&
                n.toLowerCase().includes(find.trim().toLowerCase()),
            ) && <p>No matching tools</p>}
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="pRow">
            <small role="status">
              {busy
                ? "Saving…"
                : loading
                  ? "Loading…"
                  : status || "Administrator access · " + names[tab]}
            </small>
            <button
              className="chip"
              disabled={busy}
              onClick={() => {
                tell("");
                update((n) => n + 1);
              }}
            >
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
          {s && visible(s.access, tab) && (
            <fieldset className="adminWorkspace" disabled={busy}>
              {tab === 0 && (
                <>
                  <section className="pBox adminHero">
                    <div className="eyebrow">Platform overview</div>
                    <div className="pMetrics">
                      {[
                        ["Members", s.users, 1],
                        ["Active sessions", s.sessions, 1],
                        ["Exercises", s.exercises, 2],
                        ["Open reports", s.reports, 5],
                      ]
                        .filter(([, , i]) => visible(s.access, +i) || i === 2)
                        .map(([name, value, to]) => (
                          <button
                            disabled={!visible(s.access, +to)}
                            key={name}
                            onClick={() => open(+to)}
                          >
                            <small>
                              {name} <ArrowRight size={13} />
                            </small>
                            <strong>{value}</strong>
                          </button>
                        ))}
                    </div>
                  </section>
                  {can("roles") && (
                    <section className="pBox">
                      <div className="eyebrow">Super Admin</div>
                      <h3>Platform controls</h3>
                      <div className="pActions">
                        {[
                          [1, "Manage access"],
                          [8, "Roles & permissions"],
                          [7, "Website"],
                          [13, "Video library"],
                          [12, "Subscription plans"],
                          [2, "Exercise catalogue"],
                          [9, "Activity log"],
                          [14, "Trainer reviews"],
                        ].map(([i, title]) => (
                          <button
                            className="chip"
                            key={i}
                            onClick={() => {
                              filterBy("");
                              page(0);
                              search("");
                              open(+i);
                            }}
                          >
                            {title}
                          </button>
                        ))}
                      </div>
                    </section>
                  )}
                  {can("analytics") ? (
                    trend
                  ) : (
                    <section className="pBox">
                      <h3>{s.labels[s.role]} tools</h3>
                      <div className="pActions">
                        {names.map(
                          (n, i) =>
                            i > 0 &&
                            visible(s.access, i) && (
                              <button
                                key={n}
                                className="chip"
                                onClick={() => open(i)}
                              >
                                {n} ↗
                              </button>
                            ),
                        )}
                      </div>
                    </section>
                  )}
                  {can("audit") && (
                    <section className="pBox">
                      <h3>Recent admin activity</h3>
                      {!s.events.length && (
                        <p>No administrative changes recorded yet.</p>
                      )}
                      {s.events.slice(0, 5).map((x, i) => (
                        <div className="pRow pLine" key={i}>
                          <span>{x.operation}</span>
                          <small>
                            {x.actor ? "Admin " + x.actor : "Former admin"} ·{" "}
                            {new Date(x.at).toLocaleString()}
                          </small>
                        </div>
                      ))}
                      <button className="chip" onClick={() => open(9)}>
                        View audit log
                      </button>
                    </section>
                  )}
                </>
              )}
              {tab === 1 && (
                <section className="pBox">
                  <h3>{can("roles") ? "Manage access" : "Member access"}</h3>
                  {can("roles") && (
                    <>
                      <p>
                        Review every account, change roles and plans, or remove
                        staff access. Your own administrator access is
                        protected.
                      </p>
                      <div className="pActions">
                        {["", "staff", "user"].map((k, i) => (
                          <button
                            className="chip"
                            key={k}
                            aria-pressed={filter === k}
                            onClick={() => {
                              filterBy(k);
                              page(0);
                              select(null);
                              search("");
                            }}
                          >
                            {["All accounts", "Staff only", "Members only"][i]}
                          </button>
                        ))}
                        <button className="chip" onClick={() => open(8)}>
                          Permission guide
                        </button>
                      </div>
                    </>
                  )}
                  <select
                    aria-label="Filter by role"
                    value={filter}
                    onChange={(e) => {
                      filterBy(e.target.value);
                      page(0);
                      select(null);
                    }}
                  >
                    <option value="">All roles</option>
                    {can("roles") && <option value="staff">All staff</option>}
                    {Object.entries(s.labels).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <p>
                    {s.users} members · {s.suspended} suspended
                  </p>
                  <input
                    type="search"
                    value={query}
                    aria-label="Find members"
                    placeholder="Search name, email or Member 12"
                    maxLength={100}
                    onChange={(e) => {
                      search(e.target.value);
                      page(0);
                      select(null);
                    }}
                  />
                  {!loading && !members.total && <p>No matching members.</p>}
                  {members.users.map((u) => (
                    <div key={u.id} className="pLine">
                      <div className="pRow">
                        <div>
                          <strong>
                            {u.name} · #{u.id}
                          </strong>
                          <small>
                            {u.email} · Joined{" "}
                            {new Date(u.created).toLocaleDateString()}
                          </small>
                        </div>
                        <span className="userState">
                          {u.membership && (
                            <>
                              {u.membership.tier} · {u.membership.source}{" "}
                              {u.membership.expires &&
                                new Date(
                                  u.membership.expires,
                                ).toLocaleDateString()}{" "}
                              ·{" "}
                            </>
                          )}
                          {s.labels[u.role]} ·{" "}
                          {u.suspended ? "Suspended" : "Active"}
                          {can("roles") && (
                            <small
                              style={{
                                display: "block",
                                overflowWrap: "anywhere",
                              }}
                            >
                              {u.access?.length
                                ? u.access.join(" · ")
                                : "Member dashboard only"}
                            </small>
                          )}
                        </span>
                      </div>
                      {u.id !== s.selfId &&
                      (u.role === "user" || can("roles")) ? (
                        <div className="pActions">
                          {[
                            ...(can("suspend")
                              ? [u.suspended ? "restore" : "suspend"]
                              : []),
                            ...(can("roles") ? ["assign"] : []),
                            ...(can("plans") ? ["subscription"] : []),
                            ...(can("roles") && u.role !== "user"
                              ? [
                                  ...(u.role === "admin"
                                    ? []
                                    : ["permissions"]),
                                  "remove",
                                ]
                              : []),
                            ...(can("sessions") ? ["revoke"] : []),
                          ].map((verb) => (
                            <button
                              className="chip capitalize"
                              key={verb}
                              onClick={() => select({ user: u, verb })}
                            >
                              {verb === "permissions"
                                ? "Edit access"
                                : verb === "remove"
                                  ? "Delete staff access"
                                  : verb === "revoke"
                                    ? "Revoke sessions"
                                    : verb === "assign"
                                      ? "Change role"
                                      : verb === "subscription"
                                        ? "Assign plan"
                                        : verb}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <small>
                          {u.id === s.selfId
                            ? "Your account"
                            : "Protected staff account"}
                        </small>
                      )}
                      {action?.user.id === u.id && (
                        <form
                          className="accessForm"
                          key={action.verb}
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const f = e.currentTarget;
                            const form = new FormData(f),
                              password = form.get("password"),
                              role = form.get("role");
                            f.reset();
                            if (action.verb === "subscription") {
                              if (
                                await save(
                                  "memberships/" + u.id,
                                  {
                                    tier: form.get("tier"),
                                    days: Number(form.get("days")),
                                    revision: u.membership?.revision,
                                    password,
                                  },
                                  "Membership updated.",
                                )
                              )
                                select(null);
                              return;
                            }
                            if (
                              await save(
                                "users/" + u.id,
                                {
                                  action: action.verb,
                                  password,
                                  role,
                                  expected: u.role,
                                  ...(action.verb === "permissions"
                                    ? { access: form.getAll("access") }
                                    : {}),
                                },
                                "Access updated. Existing sessions ended.",
                              )
                            )
                              select(null);
                          }}
                        >
                          <p>
                            Confirm{" "}
                            {action.verb === "assign"
                              ? "role change"
                              : action.verb}{" "}
                            for {u.email}.{" "}
                            {action.verb !== "subscription" &&
                              "All existing sessions for this member will end."}
                          </p>
                          {action.verb === "subscription" && (
                            <>
                              <label>
                                Subscription plan
                                <select
                                  name="tier"
                                  defaultValue={u.membership?.tier}
                                >
                                  {["Basic", "Premium", "Business"].map((t) => (
                                    <option key={t}>{t}</option>
                                  ))}
                                </select>
                              </label>
                              <label>
                                Grant days · 0 for no expiry
                                <input
                                  name="days"
                                  type="number"
                                  required
                                  min={0}
                                  max={3650}
                                  defaultValue={30}
                                />
                              </label>
                              <small>
                                Basic ends any current trial or grant
                                immediately. No payment is collected.
                              </small>
                            </>
                          )}
                          {action.verb === "permissions" && (
                            <div>
                              <strong>{s.labels[u.role]} permissions</strong>
                              <p>
                                Choose the tools this person can use. To give
                                them a different set of tools, change their
                                role.
                              </p>
                              <div className="pActions">
                                {s.grants[u.role].map((k) => (
                                  <label key={k}>
                                    <input
                                      type="checkbox"
                                      name="access"
                                      value={k}
                                      defaultChecked={u.access.includes(k)}
                                    />{" "}
                                    {k}
                                  </label>
                                ))}
                              </div>
                            </div>
                          )}
                          {action.verb === "remove" && (
                            <p>
                              Remove all staff permissions and sign this person
                              out. Their member account, plan and training
                              history will stay intact.
                            </p>
                          )}
                          {action.verb === "assign" && (
                            <label>
                              New role
                              <select name="role" required defaultValue="">
                                <option value="" disabled>
                                  Select a role
                                </option>
                                {Object.entries(s.labels)
                                  .filter(([k]) => k !== u.role)
                                  .map(([k, v]) => (
                                    <option key={k} value={k}>
                                      {v}
                                    </option>
                                  ))}
                              </select>
                            </label>
                          )}
                          <label>
                            Your administrator password
                            <input
                              type="password"
                              name="password"
                              autoComplete="current-password"
                              required
                              minLength={12}
                              maxLength={128}
                            />
                          </label>
                          <div className="pActions">
                            <button className="btn">
                              Confirm{" "}
                              {action.verb === "assign"
                                ? "role change"
                                : action.verb}
                            </button>
                            <button
                              type="button"
                              className="chip"
                              onClick={() => select(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  ))}
                  <div className="pActions">
                    <button
                      className="chip"
                      disabled={!offset}
                      onClick={() => page(offset - 20)}
                    >
                      Previous
                    </button>
                    <span>{members.total} results</span>
                    <button
                      className="chip"
                      disabled={offset + 20 >= members.total}
                      onClick={() => page(offset + 20)}
                    >
                      Next
                    </button>
                  </div>
                </section>
              )}
              {tab === 2 && (
                <>
                  <div className="eyebrow">{s.exercises} active exercises</div>
                  <LibraryAdmin />
                </>
              )}
              {(tab === 3 || tab === 4) && catalog && (
                <Editor
                  key={tab}
                  food={tab === 4}
                  items={catalog}
                  save={save}
                />
              )}
              {tab === 5 && (
                <section className="pBox">
                  <h3>Moderation queue</h3>
                  <p>
                    {s.reports} unresolved reports ·{" "}
                    {flags.filter((f) => f.hidden).length} hidden entries
                  </p>
                  {!flags.length && <p>No entries require review.</p>}
                  {flags.map((f) => (
                    <div className="pLine" key={f.id}>
                      <strong>
                        {f.author} · {f.parent ? "Comment" : "Post"} #{f.id}
                      </strong>
                      <small>
                        {new Date(f.created).toLocaleString()} ·{" "}
                        {f.hidden ? "Hidden" : f.reasons.join(", ")}
                      </small>
                      <p>{f.content}</p>
                      <div className="pActions">
                        {(f.hidden ? ["restore"] : ["hide", "dismiss"]).map(
                          (a) => (
                            <button
                              className="chip capitalize"
                              key={a}
                              onClick={() =>
                                save(
                                  "community/" + f.id,
                                  { action: a },
                                  "Moderation updated",
                                )
                              }
                            >
                              {a}
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                  ))}
                </section>
              )}
              {tab === 6 && (
                <>
                  {trend}
                  <section className="pBox">
                    <h3>Daily breakdown</h3>
                    <div className="dailyAdmin">
                      <strong>Date</strong>
                      <strong>Joined</strong>
                      <strong>Sessions</strong>
                      <strong>Posts¹</strong>
                    </div>
                    {s.series
                      .slice()
                      .reverse()
                      .map((x) => (
                        <div className="dailyAdmin" key={x.day}>
                          <span>{x.day}</span>
                          <span>{x.members}</span>
                          <span>{x.workouts}</span>
                          <span>{x.posts}</span>
                        </div>
                      ))}
                    <small>
                      ¹ Includes replies. Sessions count completed workouts.
                    </small>
                  </section>
                </>
              )}
              {tab === 7 && (
                <form
                  className="pBox adminSettings"
                  key={s.revision}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    void save(
                      "settings?revision=" + s.revision,
                      {
                        banner: f.get("banner"),
                        featured: f.has("featured"),
                        tour: f.has("tour"),
                        faq: f.has("faq"),
                        signup: f.has("signup"),
                        posting: f.has("posting"),
                        notice: f.get("notice"),
                      },
                      "Platform settings saved",
                    );
                  }}
                >
                  <h3>Website & application settings</h3>
                  <label>
                    Homepage announcement
                    <input
                      name="banner"
                      maxLength={180}
                      defaultValue={s.settings.banner || ""}
                      placeholder="Leave blank to hide"
                    />
                  </label>
                  {(["featured", "tour", "faq"] as const).map((k, i) => (
                    <label key={k}>
                      <input
                        type="checkbox"
                        name={k}
                        defaultChecked={s.settings[k] !== false}
                      />{" "}
                      Show{" "}
                      {
                        [
                          "featured exercises",
                          "platform tour",
                          "frequently asked questions",
                        ][i]
                      }
                    </label>
                  ))}
                  <a className="chip" href="/" target="_blank" rel="noopener">
                    Preview website
                  </a>
                  <label>
                    <input
                      type="checkbox"
                      name="signup"
                      defaultChecked={s.settings.signup}
                    />{" "}
                    Allow new registrations
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      name="posting"
                      defaultChecked={s.settings.posting}
                    />{" "}
                    Allow new posts and comments
                  </label>
                  <label>
                    Member dashboard announcement
                    <textarea
                      maxLength={220}
                      rows={3}
                      name="notice"
                      defaultValue={s.settings.notice}
                    />
                  </label>
                  <p>
                    Clear the announcement to remove it. Pausing posts keeps
                    existing discussions readable and reporting available.
                  </p>
                  <button className="btn">Save settings</button>
                </form>
              )}
              {tab === 8 && (
                <section className="pBox">
                  <div className="eyebrow">Access control</div>
                  <h3>Roles & permissions</h3>
                  <p>
                    <button
                      className="chip"
                      onClick={() => {
                        filterBy("staff");
                        page(0);
                        search("");
                        open(1);
                      }}
                    >
                      Manage access
                    </button>{" "}
                    Choose a role below to see its available tools. Changes end
                    all sessions for the affected account.
                  </p>
                  <div className="roleDeck">
                    {Object.entries(s.labels).map(([k, v]) => (
                      <button
                        key={k}
                        aria-pressed={preview === k}
                        onClick={() => view(k)}
                      >
                        <small>{s.staff[k] || 0} accounts</small>
                        <strong>{v}</strong>
                        <span>
                          {s.grants[k].join(" · ") || "Member dashboard only"}
                        </span>
                      </button>
                    ))}
                  </div>
                  {preview && (
                    <div className="pBox">
                      <h3>{s.labels[preview]} · Access preview</h3>
                      <p>
                        {preview === "user"
                          ? "No administration access"
                          : names
                              .filter((_, i) => visible(s.grants[preview], i))
                              .join(" / ")}
                      </p>
                      <button
                        className="chip"
                        onClick={() => {
                          filterBy(preview);
                          page(0);
                          search("");
                          open(1);
                        }}
                      >
                        View accounts
                      </button>{" "}
                      <button className="chip" onClick={() => view("")}>
                        Exit preview
                      </button>
                    </div>
                  )}
                </section>
              )}
              {tab === 9 && (
                <section className="pBox">
                  <h3>Audit log</h3>
                  <input
                    type="search"
                    aria-label="Search audit log"
                    placeholder="Search last 50 actions"
                    value={auditSearch}
                    onChange={(e) => trace(e.target.value)}
                  />
                  {s.events
                    .filter((x) =>
                      (x.operation + " " + x.actor)
                        .toLowerCase()
                        .includes(auditSearch.toLowerCase()),
                    )
                    .map((x, i) => (
                      <div className="pLine" key={i}>
                        {x.operation}
                        <small>
                          Staff #{x.actor || "—"} ·{" "}
                          {new Date(x.at).toLocaleString()}
                        </small>
                      </div>
                    ))}
                  {!s.events.length && <p>No changes recorded.</p>}
                </section>
              )}
              {tab === 10 && (
                <section className="pBox">
                  <div className="eyebrow">AI companion</div>
                  <h3>{s.conversations} saved conversations</h3>
                  <p>Aggregate only. Private message contents are excluded.</p>
                </section>
              )}
              {tab === 12 && <Plans owner={can("roles")} />}
              {tab === 13 && <VideoManager />}
              {tab === 14 && <FieldReviews owner={s.role === "admin"} />}
              {tab === 11 && <Finance />}
            </fieldset>
          )}
        </div>
      </div>
    </div>
  );
}
