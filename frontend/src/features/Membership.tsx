"use client";
import { createContext, useContext, useEffect, useState, useRef } from "react";
import { LockKeyhole, Check, X } from "lucide-react";
export type Rules = {
  revision: number;
  features: string[];
  active: boolean;
  monthly: number;
  annual: number;
  trial: number;
  messages: number;
  generations: number;
  routines: number;
  clients: number;
  trainers: number;
};
type Meta = { labels: Record<string, string>; future: string[] };
type Data = Meta & {
  tier: string;
  source: string;
  expires: string | null;
  tried: boolean;
  billing?: { state: string; due: string | null; change: string | null } | null;
  plans: Record<string, Rules>;
  usage: Record<string, number>;
};
const counters = {
  messages: "AI messages / day",
  generations: "Workout generations / day",
  routines: "Saved routines",
};
const price = (c: number) => "$" + (c / 100).toFixed(2);
const Context = createContext<{
  tier?: string;
  rules?: Rules;
  can: (f: string) => boolean;
  show: () => void;
  refresh: () => void;
}>({ can: () => false, show: () => {}, refresh: () => {} });
export const useMembership = () => useContext(Context);
function Facts({ rules: r, meta }: { rules: Rules; meta: Meta }) {
  return (
    <>
      <h3>{r.monthly ? price(r.monthly) + " / mo" : "Free"}</h3>
      <small>
        {r.annual ? price(r.annual) + " / year" : "USD"}
        {r.trial ? " · " + r.trial + "-day trial" : ""}
      </small>
      {Object.entries(counters).map(([k, v]) => (
        <p key={k}>
          {v}{" "}
          <b>
            {k === "routines"
              ? r.routines || "50 (editor limit)"
              : k === "messages"
                ? r.messages
                : r.generations}
          </b>
        </p>
      ))}
      {r.features
        .filter((k) => !meta.future.includes(k))
        .map((k) => (
          <div key={k}>
            <Check size={14} /> {meta.labels[k]}
          </div>
        ))}
      {r.features.includes("clients") && (
        <small>
          {r.clients} client seats · {r.trainers} staff seats
        </small>
      )}
      {r.features.some((k) => meta.future.includes(k)) && (
        <small>
          Planned ·{" "}
          {r.features
            .filter((k) => meta.future.includes(k))
            .map((k) => meta.labels[k])
            .join(", ")}
          {r.clients
            ? " · " + r.clients + " clients / " + r.trainers + " trainer(s)"
            : ""}
        </small>
      )}
    </>
  );
}
export function Membership({
  children,
  overview,
  admin,
}: {
  children: React.ReactNode;
  overview: boolean;
  admin: boolean;
}) {
  const before = useRef<Data | undefined>(undefined);
  const [unlock, announce] = useState(""),
    [expanded, expand] = useState(overview);
  useEffect(() => expand(overview), [overview]);
  useEffect(() => {
    if (!unlock) return;
    const timer = setTimeout(() => announce(""), 6500);
    return () => clearTimeout(timer);
  }, [unlock]);
  const [d, set] = useState<Data>(),
    [version, update] = useState(0),
    [error, tell] = useState(""),
    [pending, wait] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const refresh = () => update((n) => n + 1);
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/v1/membership", { cache: "no-store", signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((x) => {
        if (c.signal.aborted) return;
        const previous = before.current;
        if (previous && previous.tier !== x.tier)
          announce(
            x.tier === "Basic"
              ? "Basic access restored. Your routines are still saved."
              : x.tier + " unlocked",
          );
        before.current = x;
        set(x);
        tell("");
      })
      .catch(() => {
        if (!c.signal.aborted) {
          set(undefined);
          tell("Unable to load membership.");
        }
      });
    const timer = setTimeout(
      refresh,
      Math.min(
        60000,
        d?.tier !== "Basic" && d?.expires
          ? Math.max(1000, Date.parse(d.expires) - Date.now() + 200)
          : 60000,
      ),
    );
    window.addEventListener("focus", refresh);
    window.addEventListener("fitai:quota", refresh);
    return () => {
      clearTimeout(timer);
      c.abort();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("fitai:quota", refresh);
    };
  }, [version, d?.expires, d?.tier]);
  async function start() {
    wait(true);
    try {
      const r = await fetch("/api/v1/membership/trial", { method: "POST" });
      if (!r.ok) throw Error();
      refresh();
    } catch {
      tell("Trial unavailable. Refresh and check your access.");
    } finally {
      wait(false);
    }
  }
  if (!d)
    return (
      <p role="status">
        {error || "Loading membership…"}{" "}
        {error && (
          <button className="chip" onClick={refresh}>
            Retry
          </button>
        )}
      </p>
    );
  const rules = d.plans[d.tier];
  const trial = d.source === "trial" && d.tier !== "Basic";
  const expiry =
    d.expires && d.tier !== "Basic"
      ? new Date(d.expires).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : "";
  const eligible =
    d.tier === "Basic" &&
    !d.tried &&
    d.plans.Premium.active &&
    d.plans.Premium.trial > 0;
  const quotas = Object.entries(counters).map(([key, label]) => ({
    key,
    label,
    used: d.usage[key] || 0,
    cap: rules[key as keyof typeof counters] || (key === "routines" ? 50 : 0),
  }));
  const capped = quotas.filter((x) => x.used >= x.cap);
  const b = d.billing;
  const upcoming = (at: string | null) =>
    at &&
    Date.parse(at) > Date.now() &&
    Date.parse(at) - Date.now() <= 7 * 86400000;
  const reminder =
    b?.state === "past_due"
      ? "Payment failed. Review your payment to restore access."
      : b?.state === "pending"
        ? "Checkout is unfinished. Resume or discard it."
        : b?.state === "ending"
          ? "Renewal cancelled. Review access before it ends."
          : b?.change
            ? "Scheduled plan at renewal · " + b.change
            : b?.state === "active" && upcoming(b.due)
              ? "Your subscription renews within seven days."
              : trial && upcoming(d.expires)
                ? "Your trial ends on " +
                  expiry +
                  ". Basic access continues automatically."
                : null;
  const banner = (
    <div className="mhReveal" role="status">
      <Check size={18} />
      {unlock}
    </div>
  );
  return (
    <Context.Provider
      value={{
        tier: d.tier,
        rules,
        can: (k) => rules.features.includes(k),
        refresh,
        show: () => ref.current?.showModal(),
      }}
    >
      {!admin && (
        <section className="mhBar" data-level={d.tier}>
          <div className="mhRow">
            <div className="mhRow">
              <button
                className="mhBadge"
                onClick={() => ref.current?.showModal()}
              >
                {d.tier}
                {trial ? " trial" : ""} ↗
              </button>
              {expiry && (
                <small>
                  {b?.state === "active" ? "Renews" : "Ends"} {expiry}
                </small>
              )}
            </div>
            <div className="mhRow">
              <button
                className="mhUsage"
                aria-expanded={expanded}
                onClick={() => expand(!expanded)}
              >
                {capped.length
                  ? capped.length +
                    " limit" +
                    (capped.length === 1 ? "" : "s") +
                    " reached"
                  : "Usage"}{" "}
                {expanded ? "−" : "+"}
              </button>
              <button
                className="mhUpgrade"
                onClick={() => ref.current?.showModal()}
              >
                {eligible ? "Explore Premium" : "Plan details"} ↗
              </button>
            </div>
          </div>
          {reminder && (
            <a
              className="mhRow"
              style={{ paddingTop: 12, fontSize: 14 }}
              href="/dashboard/billing"
            >
              {reminder} <strong>Review billing ↗</strong>
            </a>
          )}
          {expanded && (
            <div className="mhMeters">
              {quotas.map(({ key, label, used, cap }) => (
                <div key={key} data-full={used >= cap}>
                  <div className="mhRow">
                    <span>{label}</span>
                    <b>
                      {used} / {cap}
                    </b>
                  </div>
                  <progress
                    aria-label={label}
                    value={Math.min(used, cap)}
                    max={cap || 1}
                  />
                  {used >= cap && (
                    <small>
                      {!cap
                        ? "Disabled for this plan"
                        : key === "routines"
                          ? "Remove a routine to save another"
                          : "Resets at midnight UTC"}
                    </small>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
      {unlock && !ref.current?.open && banner}
      <dialog className="planDialog" ref={ref} aria-label="Membership plans">
        <button
          style={{ float: "right" }}
          aria-label="Close plans"
          className="chip"
          onClick={() => ref.current?.close()}
        >
          <X size={16} />
        </button>
        <div className="eyebrow">Your membership</div>
        {unlock && banner}
        <h2>
          {d.tier} {d.tier !== "Basic" && d.source === "trial" ? "trial" : ""}
        </h2>
        {d.expires && (
          <p>
            {Date.parse(d.expires) > Date.now()
              ? "Access ends"
              : "Previous access ended"}{" "}
            {new Date(d.expires).toLocaleString()}
          </p>
        )}
        <p>
          {d.usage.generations || 0} workouts generated today ·{" "}
          {d.usage.routines} routines saved · Daily limits reset at 00:00 UTC
        </p>
        <div className="planGrid">
          {Object.entries(d.plans)
            .filter(([k, r]) => r.active || k === d.tier)
            .map(([k, r]) => (
              <article
                className="planTile"
                data-selected={k === d.tier}
                key={k}
              >
                <strong>{k}</strong>
                <Facts rules={r} meta={d} />
                {k !== "Basic" && k !== d.tier && (
                  <a className="chip" href={"/dashboard/billing?plan=" + k}>
                    Review {k} pricing ↗
                  </a>
                )}
                {k === d.tier ? (
                  <b>Current plan</b>
                ) : k === "Premium" &&
                  r.trial > 0 &&
                  !d.tried &&
                  d.tier === "Basic" ? (
                  <button className="btn" disabled={pending} onClick={start}>
                    Start {r.trial}-day trial
                  </button>
                ) : (
                  <small>
                    {k === "Basic"
                      ? "Default after expiry"
                      : "Review billing options"}
                  </small>
                )}
              </article>
            ))}
        </div>
        <a className="chip" href="/dashboard/billing">
          Manage billing & invoices ↗
        </a>
        <p role="status">
          {error ||
            "Trials end automatically. Only test payments are available."}
        </p>
      </dialog>
      <div className={admin ? "" : "memberBody"} data-tier={d.tier}>
        {children}
      </div>
    </Context.Provider>
  );
}
export function Locked({ name, feature }: { name: string; feature?: string }) {
  const { show } = useMembership();
  const [step, choose] = useState(0);
  const kind =
    feature ||
    (name.includes("anatomy")
      ? "anatomy"
      : name.includes("meal")
        ? "meals"
        : "reports");
  const examples =
    {
      anatomy: [
        ["Front", "Explore the chest, shoulders and quadriceps."],
        ["Back", "Find the lats, glutes and hamstrings."],
      ],
      meals: [
        ["Breakfast", "Berry oats · yogurt, oats and blueberries"],
        ["Lunch", "Lentil bowl · cucumber, rice and tahini"],
        ["Dinner", "Salmon · potatoes and green beans"],
      ],
      reports: [
        ["Volume", "18 sets · 3 workouts"],
        ["Duration", "96 min · 3 workouts"],
      ],
      voice: [
        ["Ask", "Which exercises target my back?"],
        ["Reply", "Try a seated cable row. Would you like a demonstration?"],
      ],
    }[kind] || [];
  const value = examples[step] || examples[0];
  return (
    <section className={"mhPreview mh-" + kind}>
      <div aria-hidden="true" key={step} className="mhArt">
        {kind === "anatomy" ? (
          <img alt="" src={"/map" + step + ".webp"} />
        ) : kind === "meals" ? (
          <div
            className="mhPlate"
            style={{ transform: "rotate(" + step * 60 + "deg)" }}
          />
        ) : (
          <div className="mhBars">
            {(kind === "voice"
              ? [12, 32, 57, 21, 78, 42, 69, 90, 29, 63, 35, 22, 59, 10]
              : step
                ? [62, 39, 76, 55, 92, 70, 45]
                : [35, 60, 40, 70, 48, 92, 69]
            ).map((h, i) => (
              <i
                key={i}
                style={{ height: h + "%", animationDelay: 0.05 * i + "s" }}
              />
            ))}
          </div>
        )}
      </div>
      <div>
        <span className="mhLabel">
          <LockKeyhole size={14} /> Interactive sample
        </span>
        <h3>{name}</h3>
        <div className="mhTabs">
          {examples.map(([key], i) => (
            <button
              key={key}
              aria-pressed={step === i}
              onClick={() => choose(i)}
            >
              {key}
            </button>
          ))}
        </div>
        <p aria-live="polite">{value?.[1]}</p>
        <button className="chip" onClick={show}>
          Compare plans
        </button>
      </div>
    </section>
  );
}
const fields = {
  monthly: "Monthly USD cents",
  annual: "Annual USD cents",
  trial: "Trial days",
  ...counters,
  clients: "Client seats",
  trainers: "Trainer seats",
};
type Key = keyof typeof fields;
export function Plans({ owner }: { owner: boolean }) {
  const [data, set] = useState<
      Meta & {
        counts: Record<string, number>;
        history: Record<string, Rules[]>;
      }
    >(),
    [tier, choose] = useState("Basic"),
    [draft, edit] = useState<Rules>(),
    [msg, tell] = useState(""),
    [busy, wait] = useState(false);
  const { refresh } = useMembership();
  async function load() {
    const res = await fetch("/api/v1/admin/plans", { cache: "no-store" });
    if (!res.ok) throw Error();
    const result = await res.json();
    set(result);
    edit(result.history[tier][0]);
  }
  useEffect(() => {
    load().catch(() => tell("Could not load plans."));
  }, []);
  if (!data || !draft) return <p>{msg || "Loading plans…"}</p>;
  const current = data.history[tier][0];
  async function publish(e: React.FormEvent) {
    e.preventDefault();
    if (
      !draft ||
      !confirm(
        "Publish " + tier + " changes for all current and future members?",
      )
    )
      return;
    const { revision, ...body } = draft;
    wait(true);
    try {
      const r = await fetch(
        "/api/v1/admin/plans/" + tier + "?revision=" + current.revision,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      if (!r.ok) {
        tell(
          r.status === 409
            ? "Plan changed. Reopen Plans before editing."
            : "Check limits and prices.",
        );
        return;
      }
      await load();
      refresh();
      tell("Published " + tier + " v" + (current.revision + 1));
    } catch {
      tell("Could not confirm publication. Refresh before retrying.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="pBox">
      <div className="eyebrow">Membership controls</div>
      <h3>Subscription plans</h3>
      <p>
        {Object.keys(data.history)
          .map((k) => k + " · " + (data.counts[k] || 0))
          .join("   /   ")}{" "}
        accounts
      </p>
      <div className="pActions">
        {Object.keys(data.history).map((k) => (
          <button
            className="chip"
            aria-pressed={tier === k}
            key={k}
            disabled={busy}
            onClick={() => {
              choose(k);
              edit(data.history[k][0]);
              tell("");
            }}
          >
            {k}
          </button>
        ))}
      </div>
      <form onSubmit={publish}>
        <fieldset disabled={!owner || busy} className="planGrid">
          <div className="planTile">
            <strong>Limits & pricing</strong>
            {(Object.keys(fields) as Key[]).map((k) => (
              <label key={k}>
                {fields[k]}
                <input
                  type="number"
                  required
                  min={0}
                  max={k === "routines" ? 50 : k === "trial" ? 90 : undefined}
                  disabled={
                    (tier === "Basic" && ["monthly", "annual"].includes(k)) ||
                    (tier !== "Premium" && k === "trial")
                  }
                  value={draft[k]}
                  onChange={(e) =>
                    edit({ ...draft, [k]: Number(e.target.value) })
                  }
                />
              </label>
            ))}
            <small>
              0 routines means no plan cap. The editor supports 50. Other zero
              quotas disable usage.
            </small>
          </div>
          <div className="planTile">
            <strong>Access</strong>
            <label>
              <input
                type="checkbox"
                disabled={tier === "Basic"}
                checked={draft.active}
                onChange={(e) => edit({ ...draft, active: e.target.checked })}
              />{" "}
              Accept new grants
            </label>
            {Object.entries(data.labels).map(([k, v]) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={draft.features.includes(k)}
                  onChange={(e) =>
                    edit({
                      ...draft,
                      features: e.target.checked
                        ? [...draft.features, k]
                        : draft.features.filter((x) => x !== k),
                    })
                  }
                />{" "}
                {v}
                {data.future.includes(k) ? " · planned" : ""}
              </label>
            ))}
          </div>
          <div className="planTile">
            <strong>{tier} preview</strong>
            <Facts rules={draft} meta={data} />
            <label>
              Restore draft
              <select
                value={draft.revision}
                onChange={(e) =>
                  edit(
                    data.history[tier].find(
                      (x) => x.revision === Number(e.target.value),
                    )!,
                  )
                }
              >
                {data.history[tier].map((r) => (
                  <option key={r.revision} value={r.revision}>
                    Version {r.revision}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn">Publish plan</button>
          </div>
        </fieldset>
      </form>
      <p role="status">
        {msg ||
          (owner
            ? "Publishing updates all accounts on this plan. Pausing new grants preserves existing access."
            : "Only Super Admins can publish changes.")}
      </p>
    </section>
  );
}
