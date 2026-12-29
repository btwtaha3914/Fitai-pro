"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Activity,
  Dumbbell,
  CalendarDays,
  Check,
  Crown,
  Utensils,
  ScanLine,
  ChevronLeft,
  ChevronRight,
  Mic,
  LockKeyhole,
  Bot,
  ChartNoAxesCombined,
} from "lucide-react";
import { useMembership, Locked } from "./Membership";
import { dashboard } from "../lib/data";
import { day } from "./Planner";
import { useWorkout } from "./Workout";

type ActivityRow = { finished: string; seconds: number; sets: number };
const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const dateLabel = (key: string) =>
  new Date(key + "T12:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
function WeekBoard({ plus }: { plus: boolean }) {
  const { account, plan, history } = useWorkout();
  const [offset, week] = useState(0),
    [selected, pick] = useState((new Date().getDay() + 6) % 7);
  const [rows, set] = useState<ActivityRow[]>(),
    [error, fail] = useState(false),
    [retry, again] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    fail(false);
    fetch("/api/v1/activity", { cache: "no-store", signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(set)
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [retry]);
  if (!account) return null;
  if (!rows)
    return (
      <section className="mhCard" role="status">
        {error ? (
          <button className="chip" onClick={() => again(retry + 1)}>
            Retry weekly activity
          </button>
        ) : (
          "Loading your week…"
        )}
      </section>
    );
  const start = -((new Date().getDay() + 6) % 7) - 7 * offset;
  const days = names.map((label, i) => {
    const key = day(start + i),
      items = rows.filter((r) => day(0, new Date(r.finished)) === key);
    return {
      label,
      key,
      items,
      scheduled: plan.calendar?.find((r) => r.date === key),
      minutes: Math.round(items.reduce((sum, x) => sum + x.seconds, 0) / 60),
    };
  });
  const active = days.filter((d) => d.items.length).length;
  const sessions = days.flatMap((d) => d.items);
  const focused = days[selected];
  const last = history.find(
    (h) => day(0, new Date(h.finished)) === focused.key,
  );
  return (
    <section className="mhCard mhWeek">
      <div className="mhRow">
        <div>
          <div className="mhLabel">{offset ? "Past week" : "This week"}</div>
          <h3>
            {dateLabel(days[0].key)} – {dateLabel(days[6].key)}
          </h3>
        </div>
        <div className="mhRow">
          <button
            aria-label="Previous week"
            disabled={offset >= 3}
            onClick={() => week(offset + 1)}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            aria-label="Next week"
            disabled={!offset}
            onClick={() => week(offset - 1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div className="mhDays">
        {days.map((d, i) => (
          <button
            key={d.key}
            aria-pressed={i === selected}
            aria-label={
              d.label +
              " " +
              Number(d.key.slice(-2)) + ", " + dateLabel(d.key) +
              (d.items.length ? ", trained" : d.scheduled ? ", planned" : "")
            }
            onClick={() => pick(i)}
          >
            <small>{d.label}</small>
            <b>{Number(d.key.slice(-2))}</b>
            <i data-mark={d.items.length ? "done" : d.scheduled ? "set" : ""} />
          </button>
        ))}
      </div>
      <div key={focused.key} className="mhFocus" aria-live="polite">
        <CalendarDays size={19} />
        <div>
          <b>
            {last?.plan.name ||
              focused.scheduled?.name ||
              (focused.items.length
                ? "Training logged"
                : "No workout scheduled")}
          </b>
          <small>
            {focused.items.length
              ? focused.items.length +
                (focused.items.length === 1 ? " session · " : " sessions · ") +
                focused.minutes +
                " min"
              : focused.scheduled
                ? focused.scheduled.moves.length + " exercises planned"
                : dateLabel(focused.key) + " · Open calendar"}
          </small>
        </div>
        <Link
          href={dashboard(focused.items.length ? 7 : 2)}
          aria-label="Open selected training details"
        >
          <ArrowUpRight size={20} />
        </Link>
      </div>
      <div className="mhRow">
        <span>Weekly goal</span>
        <b>
          {active} / {account.days} days
        </b>
      </div>
      <progress
        aria-label="Weekly training goal"
        value={Math.min(active, account.days)}
        max={account.days}
      />
      <details open={plus} className="mhDetails">
        <summary>
          {active >= account.days
            ? "Goal reached"
            : account.days -
              active +
              " more active " +
              (account.days - active === 1 ? "day" : "days") +
              " to goal"}{" "}
          · Weekly totals
        </summary>
        <div className="mhNumbers">
          <span>
            <b>{sessions.length}</b>Sessions
          </span>
          <span>
            <b>
              {Math.round(sessions.reduce((s, r) => s + r.seconds, 0) / 60)}
            </b>
            Minutes
          </span>
          <span>
            <b>{sessions.reduce((s, r) => s + r.sets, 0)}</b>Sets
          </span>
        </div>
        <div className="mhTime" aria-label="Training minutes by day">
          {days.map((d, i) => (
            <button
              key={d.key}
              aria-label={d.label + " · " + d.minutes + " minutes"}
              aria-pressed={selected === i}
              onClick={() => pick(i)}
            >
              <small>{d.minutes}</small>
              <i
                style={{
                  height: Math.max(
                    2,
                    Math.round(
                      (42 * d.minutes) /
                        Math.max(1, ...days.map((x) => x.minutes)),
                    ),
                  ),
                }}
              />
              <small>{d.label}</small>
            </button>
          ))}
        </div>
      </details>
    </section>
  );
}
const links = [
  { key: "anatomy", name: "3D anatomy", to: 5, icon: ScanLine },
  { key: "meals", name: "Meal planner", to: 6, icon: Utensils },
  { key: "reports", name: "Performance", to: 7, icon: ChartNoAxesCombined },
  { key: "voice", name: "Voice coach", to: 1, icon: Mic },
];
export function MemberHome({
  name,
  session,
  history,
}: {
  name: string;
  session: React.ReactNode;
  history: React.ReactNode;
}) {
  const { account, plan, history: logs } = useWorkout();
  const { tier, can, show } = useMembership();
  const [preview, select] = useState(0);
  if (!account) return null;
  const plus = tier !== "Basic";
  const scheduled = plan.calendar?.find(
    (r) => r.date === day() && r.moves.length,
  );
  const planned = scheduled || plan;
  const ready = planned.moves.length > 0;
  const welcome = name.trim().split(/\s+/)[0];
  const todo = [
    { label: "Set a training goal", ok: !!account.goal, to: 9 },
    { label: "Build a routine", ok: ready || !!plan.saved?.length, to: 2 },
    { label: "Log a workout", ok: !!logs.length, to: 3 },
  ];
  const next = todo.find((x) => !x.ok);
  const locked = links.filter((l) => !can(l.key));
  const available = links.filter((l) => can(l.key));
  const example = locked[preview % Math.max(1, locked.length)];
  const action = ready ? 2 : !account.goal ? 9 : 2;
  return (
    <div className={"memberHome " + (plus ? "mhPlus" : "mhBasic")}>
      {tier === "Business" && can("clients") && (
        <Link
          className="chip"
          style={{ width: "fit-content" }}
          href="/dashboard/business"
        >
          Open business workspace <ArrowUpRight size={16} />
        </Link>
      )}
      {can("anatomy")&&<Link className="chip" style={{width:"fit-content"}} href="/dashboard/3d-anatomy"><ScanLine size={18}/> Open 3D Anatomy <ArrowUpRight size={16}/></Link>}<div className="mhLead">
        <section className="mhWelcome">
          <div className="mhLabel">
            {plus ? <Crown size={16} /> : <Activity size={16} />} {tier} ·{" "}
            {account.experience}
          </div>
          <h2>
            {logs.length ? "Welcome back" : "Welcome"}, <em>{welcome}.</em>
          </h2>
          <p>{account.goal || "Choose a goal to personalize your week."}</p>
          <div className="mhTags">
            <span>{account.days} days / week</span>
            {!!account.preferences?.duration && (
              <span>{account.preferences.duration} min / workout</span>
            )}
          </div>
          <Link className="btn" href={dashboard(action)}>
            {ready
              ? "Review workout"
              : action === 9
                ? "Set my goal"
                : "Create workout"}{" "}
            <ArrowRight size={17} />
          </Link>
        </section>
        <WeekBoard plus={plus} />
      </div>
      {!plus && next && (
        <section className="mhCard mhSetup">
          <div className="mhLabel">
            Getting started · {todo.filter((x) => x.ok).length} / 3
          </div>
          <div>
            {todo.map((x, i) => (
              <Link key={x.to} href={dashboard(x.to)} data-ok={x.ok}>
                <i>{x.ok ? <Check size={14} /> : i + 1}</i>
                {x.label}
                <ArrowUpRight size={15} />
              </Link>
            ))}
          </div>
        </section>
      )}
      {plus && (
        <div className="mhLinks">
          {available.map(({ key, name, to, icon: Icon }) => (
            <Link key={key} href={dashboard(to)}>
              <Icon />
              <strong>{name}</strong>
              <ArrowUpRight size={17} />
            </Link>
          ))}
        </div>
      )}
      <div className="mhPair">
        {ready ? (
          session
        ) : (
          <section className="mhCard mhFirst">
            <Dumbbell />
            <h3>Your next workout</h3>
            <p>
              {plan.saved?.length
                ? "Open a saved routine or build a fresh one."
                : "Choose exercises from the library or generate a week around your schedule."}
            </p>
            <Link className="chip" href={dashboard(2)}>
              Open workout planner <ArrowRight size={15} />
            </Link>
          </section>
        )}
        <section className="mhCard mhCoach">
          <Bot />
          <h3>{can("voice") ? "Talk to your coach" : "Message your coach"}</h3>
          <p>
            {logs.length
              ? "Ask about your recent training or get alternatives for your next session."
              : "Get exercise suggestions for your equipment and experience."}
          </p>
          <Link className="chip" href={dashboard(1)}>
            Open AI coach <ArrowUpRight size={15} />
          </Link>
        </section>
      </div>
      {!plus && !!available.length && (
        <div className="mhLinks">
          {available.map(({ key, name, to, icon: Icon }) => (
            <Link key={key} href={dashboard(to)}>
              <Icon />
              <strong>{name}</strong>
              <ArrowUpRight size={17} />
            </Link>
          ))}
        </div>
      )}
      {example && (
        <section className="mhCard mhExplore">
          <div className="mhRow">
            <div className="mhLabel">
              <LockKeyhole size={14} /> Explore plan features
            </div>
            <button className="chip" onClick={show}>
              View plans
            </button>
          </div>
          <div className="mhTabs">
            {locked.map((l, i) => (
              <button
                key={l.key}
                aria-pressed={example.key === l.key}
                onClick={() => select(i)}
              >
                {l.name}
              </button>
            ))}
          </div>
          <Locked key={example.key} name={example.name} feature={example.key} />
        </section>
      )}
      {history}
    </div>
  );
}
