"use client";
import { useEffect, useState, useRef, type FormEvent } from "react";
import {
  ArrowRight,
  ReceiptText,
  RefreshCw,
  Download,
  ShieldCheck,
  CheckCircle2,
  CreditCard,
} from "lucide-react";
import { useMembership } from "./Membership";

type Tier = "Premium" | "Business";
type Cycle = "monthly" | "annual";
type Plan = {
  monthly: number;
  annual: number;
  active: boolean;
  revision: number;
};
type Quote = {
  price: number;
  amount: number;
  discount: number;
  coupon: string;
  cycle: Cycle;
  tier: Tier;
};
type Contract = {
  state: string;
  tier: Tier;
  cycle: Cycle;
  price: number;
  due: string;
  revision: number;
  fail: boolean;
  change?: Quote;
  retries: number;
  email?: string;
};
type Bill = {
  mode: string;
  contract: Contract;
  plans: Record<Tier, Plan>;
  tier: string;
  invoices: Invoice[];
};
type Invoice = {
  id: string;
  issued: string;
  mode: string;
  tier: string;
  cycle: string;
  state: string;
  amount: number;
  refunded: number;
  price: number;
  discount: number;
  coupon?: string;
  email?: string;
  hosted?: string;
  receipt?: string;
  pending?: string;
  attempts?: number;
  start: string;
  end: string;
};
type Finance = {
  mode: string;
  records: Invoice[];
  subscriptions: Contract[];
  coupons: {
    code: string;
    percent: number;
    tier: string;
    expires: string;
    active: boolean;
  }[];
  events: { id: string; kind: string; created: string }[];
};
const usd = (v: number) =>
  (v / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const date = (s: string) =>
  new Date(s).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const cycleName = (x: Cycle) => (x === "annual" ? "year" : "month");
const status = (r: Invoice) =>
  r.pending
    ? "Refund pending"
    : r.refunded === r.amount && r.refunded
      ? "Refunded"
      : r.refunded
        ? "Partial refund"
        : r.state;
const testLabel = (mode: string) =>
  mode === "sandbox" ? "Local simulation" : "Stripe test mode";
async function api(
  path: string,
  body?: object,
  method = body ? "POST" : "GET",
) {
  const r = await fetch("/api/v1/" + path, {
    method,
    cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => null);
  if (!r.ok || !d)
    throw Error(
      typeof d?.detail === "string"
        ? d.detail
        : "Billing request failed. Refresh before retrying.",
    );
  return d;
}
function download(text: string, type: string, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function safeUrl(url?: string) {
  return (
    url && /^https:\/\/(invoice|pay|billing|checkout)\.stripe\.com\//.test(url)
  );
}
function invoiceText(r: Invoice, receipt: boolean) {
  return [
    "FitAI Pro · " + (receipt ? "Receipt" : "Invoice"),
    testLabel(r.mode) + " · No real money collected",
    r.id,
    new Date(r.issued).toISOString(),
    r.tier + " · " + r.cycle,
    date(r.start) + " – " + date(r.end),
    "Price " + usd(r.price),
    "Discount " + usd(r.discount),
    "Total " + usd(r.amount),
    "Status " + status(r),
    "Refunded " + usd(r.refunded),
    "Net paid " + usd(r.state === "paid" ? r.amount - r.refunded : 0),
  ].join("\n");
}
function InvoiceList({
  rows,
  refund,
}: {
  rows: Invoice[];
  refund?: (r: Invoice, form: FormData) => void;
}) {
  const [q, search] = useState(""),
    [filter, choose] = useState("All"),
    [page, go] = useState(0);
  const items = rows.filter(
    (r) =>
      (filter === "All" || status(r) === filter) &&
      [r.email, r.id, r.tier, r.coupon]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <section className="billBox">
      <div className="billRow">
        <h3>Invoices & receipts</h3>
        <small>{items.length} records</small>
      </div>
      {!!rows.length && (
        <div className="billRow">
          <input
            type="search"
            placeholder={refund ? "Email, invoice or plan" : "Invoice or plan"}
            aria-label="Search invoices"
            value={q}
            onChange={(e) => {
              search(e.target.value);
              go(0);
            }}
          />
          <select
            aria-label="Invoice status"
            value={filter}
            onChange={(e) => {
              choose(e.target.value);
              go(0);
            }}
          >
            {["All", ...new Set(rows.map(status))].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          {refund && (
            <button
              className="chip"
              onClick={() => {
                const data = items.map((r) =>
                  [
                    r.id,
                    r.email,
                    r.issued,
                    r.tier,
                    r.cycle,
                    status(r),
                    r.amount,
                    r.refunded,
                  ]
                    .map(
                      (v) =>
                        '"' +
                        String(v)
                          .replace(/^[=+@-]/, "'$&")
                          .replaceAll('"', '""') +
                        '"',
                    )
                    .join(","),
                );
                download(
                  [
                    "Invoice,Email,Issued,Tier,Cycle,Status,Total cents,Refunded cents",
                    ...data,
                  ].join("\r\n"),
                  "text/csv",
                  "fitai-test-transactions.csv",
                );
              }}
            >
              <Download size={14} />
              Export CSV
            </button>
          )}
        </div>
      )}
      {!items.length && <p>No matching invoices.</p>}
      {items.slice(page * 12, page * 12 + 12).map((r) => (
        <details key={r.id} className="billLine">
          <summary>
            <div>
              <strong>
                {r.tier} · {usd(r.amount)}
              </strong>
              <small>
                {r.email || r.id} · {date(r.issued)}
              </small>
            </div>
            <span>{status(r)} ＋</span>
          </summary>
          <p>
            {r.id} · {r.cycle} · {date(r.start)} – {date(r.end)}
          </p>
          <p>
            List price {usd(r.price)} · Discount {usd(r.discount)} {r.coupon} ·
            Refunded {usd(r.refunded)}
          </p>
          <div className="billActions">
            <button
              className="chip"
              onClick={() =>
                download(invoiceText(r, false), "text/plain", r.id + ".txt")
              }
            >
              <ReceiptText size={15} />
              Invoice
            </button>
            {r.state === "paid" && (
              <button
                className="chip"
                onClick={() =>
                  download(
                    invoiceText(r, true),
                    "text/plain",
                    r.id + "-receipt.txt",
                  )
                }
              >
                Receipt
              </button>
            )}
            {safeUrl(r.hosted) && (
              <a
                className="chip"
                href={r.hosted}
                target="_blank"
                rel="noreferrer"
              >
                Stripe invoice ↗
              </a>
            )}
            {safeUrl(r.receipt) && (
              <a
                className="chip"
                href={r.receipt}
                target="_blank"
                rel="noreferrer"
              >
                Stripe receipt ↗
              </a>
            )}
          </div>
          {refund &&
            r.state === "paid" &&
            r.amount > r.refunded &&
            !r.pending && (
              <form
                key={r.refunded}
                className="billFields"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = e.currentTarget;
                  const data = new FormData(f);
                  if (
                    confirm(
                      "Refund " +
                        usd(Math.round(Number(data.get("amount")) * 100)) +
                        " in test mode? Access and future renewals stay unchanged.",
                    )
                  ) {
                    refund(r, data);
                    f.reset();
                  }
                }}
              >
                <label>
                  Refund USD
                  <input
                    name="amount"
                    type="number"
                    min=".01"
                    max={(r.amount - r.refunded) / 100}
                    step=".01"
                    required
                    defaultValue={((r.amount - r.refunded) / 100).toFixed(2)}
                  />
                </label>
                <label>
                  Reason
                  <input name="reason" required minLength={3} maxLength={160} />
                </label>
                <label>
                  Finance password
                  <input
                    type="password"
                    autoComplete="current-password"
                    name="password"
                    required
                    minLength={12}
                  />
                </label>
                <button className="btn">Issue test refund</button>
              </form>
            )}
        </details>
      ))}
      {items.length > 12 && (
        <div className="billActions">
          <button
            className="chip"
            disabled={page === 0}
            onClick={() => go(page - 1)}
          >
            Previous
          </button>
          <button
            className="chip"
            disabled={(page + 1) * 12 >= items.length}
            onClick={() => go(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}

export default function Billing() {
  const { refresh } = useMembership();
  const [data, set] = useState<Bill>(),
    [tier, pick] = useState<Tier>("Premium"),
    [cycle, select] = useState<Cycle>("monthly"),
    [coupon, code] = useState(""),
    [quote, review] = useState<Quote>(),
    [decline, fail] = useState(false),
    [busy, wait] = useState(false),
    [note, tell] = useState("");
  const returning = useRef(false);
  async function load() {
    const d: Bill = await api("billing");
    set(d);
    review(undefined);
    refresh();
    return d;
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    tell("");
    try {
      await fn();
    } catch (e) {
      tell(e instanceof Error ? e.message : "Billing unavailable.");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (returning.current) return;
    returning.current = true;
    void run(async () => {
      const requested = new URLSearchParams(location.search).get("plan");
      if (requested === "Business") pick(requested);
      if (new URLSearchParams(location.search).get("cycle") === "annual")
        select("annual");
      const d = await load();
      const from = new URLSearchParams(location.search).get("checkout");
      if (from && d.mode === "stripe_test") {
        history.replaceState(history.state, "", location.pathname);
        if (d.contract.state !== "idle") {
          await api("billing/manage", {
            action:
              from === "cancel" && d.contract.state === "pending"
                ? "discard"
                : "sync",
            version: d.contract.revision,
          });
          await load();
        }
      }
    });
  }, []);
  if (!data)
    return (
      <p role="status">
        {note || "Loading billing…"}{" "}
        {note && (
          <button
            className="chip"
            onClick={() =>
              run(async () => {
                await load();
              })
            }
          >
            Retry
          </button>
        )}
      </p>
    );
  const { contract: c, mode, plans } = data;
  const local = mode === "sandbox",
    active = c.state === "active";
  const changing = active && local,
    canBuy = ["idle", "ended"].includes(c.state) || changing;
  const plan = plans[tier],
    amount = plan[cycle];
  const choice = {
    tier,
    cycle,
    coupon: changing ? "" : coupon.trim().toUpperCase(),
    amount,
    revision: plan.revision,
  };
  async function mutate(path: string, body: object) {
    await run(async () => {
      const result = await api(path, body);
      if (result.url && safeUrl(result.url)) {
        location.assign(result.url);
        return;
      }
      const updated = await load();
      code("");
      fail(false);
      tell(
        updated.contract.state === "idle" && path === "billing/checkout"
          ? "Test payment declined. Access is unchanged."
          : "Billing updated.",
      );
    });
  }
  function action(key: string, label: string) {
    return (
      <button
        className="chip"
        onClick={() => {
          if (
            key !== "cancel" ||
            confirm(
              "Stop renewal? You keep paid access until the end of the paid period.",
            )
          )
            void mutate("billing/manage", { action: key, version: c.revision });
        }}
      >
        {label}
      </button>
    );
  }
  return (
    <fieldset className="billing" disabled={busy}>
      <div className="billRow">
        <small className="billBadge">
          <ShieldCheck size={16} />
          {testLabel(mode)} · No real charges
        </small>
        <button
          className="chip"
          onClick={() =>
            run(async () => {
              await load();
            })
          }
        >
          <RefreshCw size={14} /> Refresh billing
        </button>
      </div>
      <div role="status" className="billNotice">
        {busy ? "Updating…" : note}
      </div>
      <section className="billBox billHero">
        <div className="eyebrow">Your membership</div>
        <div className="billRow">
          <h2>{data.tier}</h2>
          <span>
            {c.state === "idle"
              ? "No recurring agreement"
              : c.state.replace("_", " ")}
          </span>
        </div>
        {c.due && (
          <p>
            {c.state === "ending"
              ? "Access ends"
              : c.state === "past_due"
                ? "Payment overdue"
                : "Next renewal"}{" "}
            · {date(c.due)} · {usd(c.price)} / {cycleName(c.cycle)}
          </p>
        )}
        {c.change && (
          <p>
            Starting {date(c.due)} · {c.change.tier} at {usd(c.change.price)} /{" "}
            {cycleName(c.change.cycle)}
          </p>
        )}
        {c.state === "past_due" && (
          <p>Renewal failed. Paid tools are paused until payment succeeds.</p>
        )}
        <div className="billActions">
          {local ? (
            <>
              {active && action("cancel", "Cancel renewal")}
              {c.state === "ending" && action("resume", "Resume renewal")}
              {c.change && action("undo", "Remove scheduled change")}
              {c.state === "past_due" && (
                <>
                  {action("retry", "Retry test payment")}
                  {action("cancel", "End agreement")}
                </>
              )}
            </>
          ) : (
            <>
              {["active", "past_due", "ending"].includes(c.state) &&
                action("portal", "Manage plan & payment method ↗")}
              {c.state === "pending" &&
                action("discard", "Close pending checkout")}
              {c.state !== "idle" && action("sync", "Sync with Stripe")}
            </>
          )}
        </div>
        {active && local && (
          <details>
            <summary>Test payment settings</summary>
            {c.fail
              ? action("recover", "Restore successful payments")
              : action("fail_next", "Simulate failed next renewal")}
          </details>
        )}
      </section>
      {canBuy && (
        <section className="billBox">
          <div className="billRow">
            <h3>
              {changing ? "Change subscription" : "Choose a subscription"}
            </h3>
            <div className="billActions">
              {(["monthly", "annual"] as Cycle[]).map((x) => (
                <button
                  className="chip"
                  key={x}
                  aria-pressed={cycle === x}
                  onClick={() => {
                    select(x);
                    review(undefined);
                  }}
                >
                  {x === "annual" ? "Annual" : "Monthly"}
                </button>
              ))}
            </div>
          </div>
          <div className="billCards">
            {(["Premium", "Business"] as Tier[]).map((k) => (
              <button
                key={k}
                aria-pressed={k === tier}
                disabled={!plans[k].active || !plans[k][cycle]}
                onClick={() => {
                  pick(k);
                  review(undefined);
                }}
              >
                <CreditCard />
                <b>{k}</b>
                <strong>
                  {plans[k].active && plans[k][cycle]
                    ? usd(plans[k][cycle])
                    : "Unavailable"}
                </strong>
                <small>per {cycleName(cycle)}</small>
              </button>
            ))}
          </div>
          {!changing && (
            <label>
              Coupon · first invoice only
              <input
                value={coupon}
                onChange={(e) => {
                  code(e.target.value.toUpperCase());
                  review(undefined);
                }}
                maxLength={32}
                placeholder="Optional code"
              />
            </label>
          )}
          <button
            className="chip"
            disabled={
              !amount ||
              !plan.active ||
              (changing && tier === c.tier && cycle === c.cycle)
            }
            onClick={() =>
              run(async () => review(await api("billing/quote", choice)))
            }
          >
            Review total <ArrowRight size={14} />
          </button>
          {quote && (
            <div className="billReview">
              <strong>
                {quote.tier} · {usd(quote.price)} / {cycleName(cycle)}
              </strong>
              {quote.discount > 0 && (
                <p>
                  Coupon {quote.coupon} · −{usd(quote.discount)}
                </p>
              )}
              <h3>
                {changing ? "Due on " + date(c.due) : "Due today"} ·{" "}
                {usd(quote.amount)}
              </h3>
              <p>
                {changing
                  ? "Your current access continues until renewal. This replaces any pending change."
                  : "Any existing trial ends after a successful payment."}{" "}
                Renews automatically at {usd(quote.price)} per{" "}
                {cycleName(cycle)} until cancelled.
              </p>
              {local && !changing && (
                <label>
                  Test payment outcome
                  <select
                    value={decline ? "decline" : "success"}
                    onChange={(e) => fail(e.target.value === "decline")}
                  >
                    <option value="success">Approved</option>
                    <option value="decline">Declined</option>
                  </select>
                </label>
              )}
              <button
                className="btn"
                onClick={() =>
                  mutate("billing/checkout", {
                    ...choice,
                    amount: quote.amount,
                    payment: local
                      ? decline
                        ? "decline"
                        : "success"
                      : "stripe",
                    version: c.revision,
                  })
                }
              >
                {changing
                  ? "Schedule change"
                  : local
                    ? "Confirm simulated payment"
                    : "Continue to Stripe test checkout ↗"}
              </button>
            </div>
          )}
        </section>
      )}
      <InvoiceList rows={data.invoices} />
    </fieldset>
  );
}

export function Finance() {
  const [d, set] = useState<Finance>(),
    [msg, tell] = useState(""),
    [busy, wait] = useState(false),
    [tab, view] = useState("Transactions");
  async function run(path = "", body?: object, method = "POST") {
    if (busy) return;
    wait(true);
    tell("");
    try {
      if (path) await api("admin/finance/" + path, body, method);
      set(await api("admin/finance"));
      if (path) tell("Finance records updated.");
    } catch (e) {
      tell(e instanceof Error ? e.message : "Finance unavailable.");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void run();
  }, []);
  const paid = d?.records.filter((x) => x.state === "paid") || [];
  const refunds = paid.reduce((s, x) => s + x.refunded, 0),
    net = paid.reduce((s, x) => s + x.amount, 0) - refunds;
  const current = d?.subscriptions.filter((x) => x.state === "active") || [];
  const arr = current.reduce(
      (s, x) => s + (x.cycle === "annual" ? x.price : x.price * 12),
      0,
    ),
    mrr = Math.round(arr / 12);
  const [month, pick] = useState("");
  const rows = (d?.records || []).filter((r) => r.issued.startsWith(month));
  return (
    <fieldset className="billing" disabled={busy}>
      <div className="billRow">
        <h3>Subscription finance</h3>
        <button className="chip" onClick={() => run()}>
          Reload finance
        </button>
      </div>
      <div className="billNotice" role="status">
        {busy ? "Loading finance…" : msg}
      </div>
      {d && (
        <>
          <small className="billBadge">{testLabel(d.mode)} · USD</small>
          <div className="billCards">
            {[
              ["Net collected", usd(net)],
              ["Refunds", usd(refunds)],
              ["Monthly recurring", usd(mrr)],
              ["Annual run rate", usd(arr)],
              ["Renewing", current.length],
              [
                "Overdue",
                d.subscriptions.filter((x) => x.state === "past_due").length,
              ],
            ].map(([k, v]) => (
              <div key={k}>
                <small>{k}</small>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <div className="billActions">
            {["Transactions", "Subscriptions", "Coupons", "Events"].map((t) => (
              <button
                className="chip"
                key={t}
                aria-pressed={t === tab}
                onClick={() => view(t)}
              >
                {t}
              </button>
            ))}
          </div>
          {tab === "Transactions" && (
            <>
              <label>
                Invoice month · UTC
                <input
                  type="month"
                  value={month}
                  onChange={(e) => pick(e.target.value)}
                />
              </label>
              <InvoiceList
                key={month}
                rows={rows}
                refund={(r, f) =>
                  run("refunds/" + r.id, {
                    cents: Math.round(Number(f.get("amount")) * 100),
                    expected: r.refunded,
                    reason: f.get("reason"),
                    password: f.get("password"),
                  })
                }
              />
            </>
          )}
          {tab === "Subscriptions" && (
            <section className="billBox">
              <h3>Subscriptions</h3>
              {!d.subscriptions.length && <p>No subscriptions yet.</p>}
              {d.subscriptions.map((r) => (
                <div key={r.email} className="billLine">
                  <strong>{r.email}</strong>
                  <p>
                    {r.tier} · {usd(r.price)} / {cycleName(r.cycle)} · {r.state}{" "}
                    {r.due && date(r.due)}
                  </p>
                </div>
              ))}
            </section>
          )}
          {tab === "Coupons" && (
            <section className="billBox">
              <h3>First-invoice discounts</h3>
              <form
                className="billFields"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void run("coupons", {
                    code: String(f.get("code")).toUpperCase(),
                    percent: Number(f.get("percent")),
                    days: Number(f.get("days")),
                    tier: f.get("tier"),
                  });
                }}
              >
                <label>
                  Coupon code
                  <input required name="code" minLength={3} maxLength={32} />
                </label>
                <label>
                  Discount %
                  <input
                    required
                    name="percent"
                    type="number"
                    min={1}
                    max={90}
                  />
                </label>
                <label>
                  Valid days
                  <input
                    required
                    name="days"
                    type="number"
                    defaultValue={30}
                    min={1}
                    max={365}
                  />
                </label>
                <label>
                  Eligible plan
                  <select name="tier">
                    <option>All</option>
                    <option>Premium</option>
                    <option>Business</option>
                  </select>
                </label>
                <button className="btn">Create coupon</button>
              </form>
              {d.coupons.map((p) => (
                <div className="billRow billLine" key={p.code}>
                  <div>
                    <strong>
                      {p.code} · {p.percent}% off
                    </strong>
                    <small>
                      {p.tier} · Expires {date(p.expires)} ·{" "}
                      {paid.filter((i) => i.coupon === p.code).length} uses
                    </small>
                  </div>
                  {Date.parse(p.expires) > Date.now() ? (
                    <button
                      className="chip"
                      onClick={() => run("coupons/" + p.code, undefined, "PUT")}
                    >
                      {p.active ? "Disable" : "Enable"}
                    </button>
                  ) : (
                    <small>Expired</small>
                  )}
                </div>
              ))}
            </section>
          )}
          {tab === "Events" && (
            <section className="billBox">
              <h3>Verified Stripe events</h3>
              {!d.events.length && <p>No signed test events received.</p>}
              {d.events.map((x) => (
                <p key={x.id}>
                  {x.kind} · {date(x.created)} · {x.id}
                </p>
              ))}
            </section>
          )}
        </>
      )}
    </fieldset>
  );
}
