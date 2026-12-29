"use client";
import { MemberHome } from "./MemberHome";
import { Membership, useMembership, Locked } from "./Membership";
import { useLibrary } from "./Library";
import { Security } from "./Security";
import { Nutrition } from "./Nutrition";
import { Stream } from "./Stream";
import { Demo } from "./Demo";
import { Explorer } from "./Explorer";
import { Builder, useWorkout, PlanLink } from "./Workout";
import { Goal } from "../components/Performance";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useState, useEffect } from "react";
import {
  CreditCard,
  LayoutDashboard,
  Bot,
  CalendarDays,
  Timer,
  Dumbbell,
  PersonStanding,
  Apple,
  ChartColumn,
  Users,
  Settings,
  ArrowRight,
  LogOut,
} from "lucide-react";
import { modules, dashboard, exercises, poster } from "../lib/data";
import { Progress } from "./Progress";
import { Community } from "./Community";
import { Anatomy, Catalog } from "./Catalog";
import { Logo } from "../components/PublicSite";
const Billing = dynamic(() => import("./Billing"));
const Business = dynamic(() => import("./Business"));

const Chart = dynamic(() => import("./Chart"), {
  ssr: false,
  loading: () => <p>Loading activity…</p>,
});
const icons = [
  LayoutDashboard,
  Bot,
  CalendarDays,
  Timer,
  Dumbbell,
  PersonStanding,
  Apple,
  ChartColumn,
  Users,
  Settings,
];
import { day } from "./Planner";
import { Live } from "./Live";
function Week() {
  const [day, pick] = useState(0);
  return (
    <article className="week">
      <div className="row">
        <h3>Training week</h3>
        <small>Sample schedule</small>
      </div>
      <div>
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label, n) => (
          <button key={label} onClick={() => pick(n)} aria-pressed={day === n}>
            {label}
            <i className={[0, 2, 4].includes(n) ? "trained" : ""} />
          </button>
        ))}
      </div>
      <strong className="reply" key={day}>
        {
          [
            "Upper body · 45 min",
            "Rest day",
            "Lower body · 50 min",
            "Rest day",
            "Core · 30 min",
            "Rest day",
            "Rest day",
          ][day]
        }
      </strong>
    </article>
  );
}
function Activity() {
  return (
    <>
      <div className="summaryGrid">
        {["Workouts|3", "Training time|125 min", "Active days|3"].map(
          (s, i) => (
            <div key={i} className="panel">
              <small>{s.split("|")[0]}</small>
              <h2>{s.split("|")[1]}</h2>
            </div>
          ),
        )}
      </div>
      <div className="analytics">
        <article>
          <h3>Weekly activity · minutes</h3>
          <Chart />
        </article>
        <article>
          <Goal />
          <Link className="more" href={dashboard(2)}>
            View schedule <ArrowRight size={16} />
          </Link>
        </article>
      </div>
    </>
  );
}
function Session() {
  const { poster } = useLibrary();
  const { plan: editor, save, history } = useWorkout();
  const today = editor.calendar?.find(
    (r) => r.date === day() && r.moves.length,
  );
  const plan = today || editor;
  const completed = today && history.some((h) => h.plan.date === today.date);
  const custom = plan.moves.length > 0;
  return (
    <article
      className="session"
      style={
        custom
          ? {
              backgroundImage:
                "linear-gradient(90deg,#111 20%,transparent),url(" +
                poster(plan.moves[0].id) +
                ")",
            }
          : undefined
      }
    >
      <div>
        <small>
          {completed
            ? "Completed today"
            : today
              ? "Scheduled today"
              : "Current workout"}
        </small>
        <h3>{custom ? plan.name || "My workout" : "Upper body strength"}</h3>
        <p>
          {custom
            ? plan.moves.length +
              " exercises · " +
              plan.moves.reduce((s, m) => s + m.sets, 0) +
              " sets"
            : "Demo · Dumbbell bench press · 3 sets"}
        </p>
      </div>
      <Link
        className="btn"
        href={dashboard(3)}
        onClick={() => {
          if (today) save({ ...editor, ...today });
        }}
      >
        Open workout <ArrowRight />
      </Link>
    </article>
  );
}
import { Coach } from "./Coach";
function Meals() {
  const [cups, set] = useState(0);
  return (
    <>
      <article>
        <h3 className="water" key={cups}>
          Water · {cups} glasses
        </h3>
        <div className="actions mt-4">
          <button className="btn" onClick={() => set(cups + 1)}>
            Add glass
          </button>
          <button
            className="chip"
            disabled={!cups}
            onClick={() => set(cups - 1)}
          >
            Undo
          </button>
        </div>
      </article>
      {[
        "Breakfast · Oats with berries",
        "Lunch · Chickpea and rice bowl",
        "Dinner · Roasted vegetables with tofu",
      ].map((m) => (
        <article key={m}>{m}</article>
      ))}
    </>
  );
}
function History() {
  const { exercises, timed } = useLibrary();
  const { account, history, save, plan } = useWorkout();
  if (!account && !history.length) return null;
  return (
    <article className="mt-6">
      <div className="eyebrow">Training history</div>
      {account && (
        <h3>
          {account.goal || "Set your goal"} · {account.days} days/week ·{" "}
          {account.preferences.duration} min · {account.preferences.environment}
        </h3>
      )}
      {!history.length && (
        <p>Finish a workout from your plan to record your first session.</p>
      )}
      {history.map((item) => (
        <details key={item.id} className="py-3 border-b border-white/10">
          <summary className="cursor-pointer">
            {item.plan.name || "Workout"} ·{" "}
            {new Date(item.finished).toLocaleString()} ·{" "}
            {Math.floor(item.seconds / 60)}m {item.seconds % 60}s
          </summary>
          <Link
            className="chip"
            href={dashboard(2)}
            onClick={() =>
              save({
                ...plan,
                name: item.plan.name,
                date: undefined,
                moves: item.plan.moves.filter((m) => exercises[m.id]),
              })
            }
          >
            Reuse workout
          </Link>
          {item.plan.moves.map((m, i) => (
            <p key={i}>
              {exercises[m.id]?.[0] ?? "Archived exercise"} · {m.sets} ×{" "}
              {m.reps}
              {timed(m.id) ? "s" : ""}
              {m.kg != null && " · " + m.kg + " kg"}
            </p>
          ))}
        </details>
      ))}
    </article>
  );
}

function Preferences({
  name,
  experience,
}: {
  name: string;
  experience: string;
}) {
  const { account } = useWorkout();
  const [message, notify] = useState("");
  if (!account) return null;
  return (
    <form
      className="grid gap-4 my-5 max-w-md"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const {
          equipment,
          environment,
          limitations,
          duration,
          goals,
          ...values
        } = Object.fromEntries(form);
        notify("Saving…");
        const r = await fetch("/api/v1/preferences", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...values,
            days: Number(values.days),
            preferences: {
              equipment,
              environment,
              limitations,
              duration: Number(duration),
              goals: form.getAll("goals"),
            },
          }),
        }).catch(() => null);
        if (r?.ok) window.location.reload();
        else notify("Could not save. Check your details and try again.");
      }}
    >
      <label>
        Display name
        <input name="name" required maxLength={80} defaultValue={name} />
      </label>
      <label>
        Experience
        <select name="experience" defaultValue={experience}>
          {["Beginner", "Intermediate", "Advanced"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        Training goal
        <input
          name="goal"
          required
          maxLength={80}
          defaultValue={account.goal}
          placeholder="Build strength"
        />
      </label>
      <label>
        Training days per week
        <select name="days" defaultValue={account.days}>
          {[1, 2, 3, 4, 5, 6, 7].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>Additional goals</legend>
        <div className="flex gap-2 flex-wrap">
          {["Strength", "Endurance", "Mobility", "General fitness"].map((x) => (
            <label className="chip" key={x}>
              <input
                type="checkbox"
                style={{ width: "1rem", height: "1rem", margin: 0 }}
                name="goals"
                value={x}
                defaultChecked={account.preferences.goals.includes(x)}
              />{" "}
              {x}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        Preferred minutes per workout
        <input
          type="number"
          name="duration"
          required
          min={5}
          max={240}
          defaultValue={account.preferences.duration}
        />
      </label>
      <label>
        Training environment
        <select
          name="environment"
          defaultValue={account.preferences.environment}
        >
          {["Home", "Gym", "Both"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        Available equipment
        <input
          name="equipment"
          maxLength={240}
          defaultValue={account.preferences.equipment}
          placeholder="Dumbbells, bench, bands"
        />
      </label>
      <label>
        Accessibility needs or limitations (optional)
        <input
          name="limitations"
          maxLength={400}
          defaultValue={account.preferences.limitations}
        />
      </label>
      <button className="btn">Save profile</button>
      <span role="status">{message}</span>
    </form>
  );
}

function AnatomyGate() {
  return useMembership().can("anatomy") ? (
    <Explorer member />
  ) : (
    <Locked name="Interactive 3D anatomy & virtual instructor" />
  );
}
export default function Dashboard({ i }: { i: number }) {
  const { account, status } = useWorkout();
  const [profile, identify] = useState<{
    role: string;
    notice: string;
    name: string;
    email: string;
    experience: string;
  } | null>(null);
  useEffect(() => {
    let disposed = false;
    async function check() {
      const response = await fetch("/api/v1/me", { cache: "no-store" }).catch(
        () => null,
      );
      if (disposed) return;
      if (!response?.ok) {
        identify(null);
        window.location.replace("/login");
        return;
      }
      identify(await response.json());
    }
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    check();
    const timer = setInterval(check, 60000);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", restore);
    return () => {
      disposed = true;
      clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  async function logout() {
    const r = await fetch("/api/v1/logout", { method: "POST" }).catch(
      () => null,
    );
    if (!r?.ok) {
      alert("Sign out failed. Please try again.");
      return;
    }
    sessionStorage.removeItem("fitai-plan-v1");
    window.location.replace("/");
  }
  if (!profile || !account)
    return (
      <main className="wrap inner" role="status">
        {status}
      </main>
    );
  return (
    <div className="dash">
      <aside>
        <Logo />

        <div>
          {modules.map((name, n) => {
            const Icon = icons[n];
            return (
              <Link
                key={name}
                href={dashboard(n)}
                aria-current={i === n ? "page" : undefined}
              >
                <Icon size={18} />
                {name}{n===5&&<small>Premium</small>}
              </Link>
            );
          })}
          <Link
            href="/dashboard/business"
            aria-current={i === modules.length + 1 ? "page" : undefined}
          >
            <Users size={18} />
            Business & coaching
          </Link>
          <Link
            href="/dashboard/billing"
            aria-current={i === modules.length + 2 ? "page" : undefined}
          >
            <CreditCard size={18} />
            Billing
          </Link>

          <button className="chip mt-4" onClick={logout}>
            <LogOut size={18} />
            Sign out
          </button>
        </div>
      </aside>
      <main className="inner min-w-0">
        <div className="eyebrow">
          {profile.name} · {status}
        </div>
        <div className="row dashTitle">
          <h1>
            {modules[i] ??
              (i === modules.length
                ? "Administration"
                : i === modules.length + 1
                  ? "Business & coaching"
                  : "Billing")}
          </h1>
          {i === 0 && <PlanLink />}
        </div>
        <Membership overview={i === 0} admin={false}>
          {
            [
              <>
                {profile.notice && (
                  <p role="status" className="pBox mb-5">
                    {profile.notice}
                  </p>
                )}
                <MemberHome
                  name={profile.name}
                  session={<Session />}
                  history={<History />}
                />
              </>,
              <div className="companion">
                <Coach />
              </div>,
              <>
                <Builder />
              </>,
              <Live />,
              <Catalog />,
              <AnatomyGate />,
              <Nutrition />,
              <Progress target={account.days} />,
              <Community />,
              <article className="profile">
                <>
                  <h3>{profile.name}</h3>
                  <p>{profile.email}</p>
                  <Preferences
                    name={profile.name}
                    experience={profile.experience}
                  />
                  <Security />{" "}
                  <button className="btn mt-6" onClick={logout}>
                    Log out
                  </button>
                </>
              </article>,
              null,
              <Business />,
              <Billing />,
            ][i]
          }
        </Membership>
      </main>
    </div>
  );
}
