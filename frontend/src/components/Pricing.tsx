"use client";
import { useState, useEffect } from "react";
import type { Rules } from "../features/Membership";
import { motion } from "framer-motion";
import { ArrowRight, Check } from "lucide-react";
type Catalog = { plans: Record<string, Rules>; labels: Record<string, string> };
const usd = (n: number) => "$" + (n / 100).toFixed(2);
export default function Pricing({ embedded = false }: { embedded?: boolean }) {
  const [catalog, set] = useState<Catalog>(),
    [error, fail] = useState(false),
    [annual, change] = useState(false),
    [member, auth] = useState(false);
  useEffect(() => {
    const ac = new AbortController();
    fetch("/api/v1/pricing", { cache: "no-store", signal: ac.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(set)
      .catch(() => {
        if (!ac.signal.aborted) fail(true);
      });
    fetch("/api/v1/me", { cache: "no-store", signal: ac.signal })
      .then((r) => auth(r.ok))
      .catch(() => {});
    return () => ac.abort();
  }, []);
  const cycle = annual ? "annual" : "monthly";
  return (
    <section
      id="plans"
      className={embedded ? "pricing homePlans" : "wrap inner pricing"}
    >
      <div className="eyebrow">Memberships · USD</div>
      {embedded ? (
        <h2>
          Choose your <em>plan.</em>
        </h2>
      ) : (
        <h1>
          Choose your <em>plan.</em>
        </h1>
      )}
      <div className="billRow">
        <p>Compare daily limits, training tools and coaching features.</p>
        <div className="billActions">
          {["Monthly", "Annual"].map((x, i) => (
            <button
              key={x}
              className="chip"
              aria-pressed={annual === !!i}
              onClick={() => change(!!i)}
            >
              {x}
            </button>
          ))}
        </div>
      </div>
      {!catalog ? (
        error ? (
          <button className="chip" onClick={() => location.reload()}>
            Prices unavailable · Retry
          </button>
        ) : (
          <p role="status">Loading memberships…</p>
        )
      ) : (
        <>
          <div className="priceGrid">
            {Object.entries(catalog.plans).map(([tier, r], i) => {
              const free = tier === "Basic",
                price = r[cycle],
                save = r.monthly * 12 - r.annual;
              const next = free
                ? "/dashboard"
                : "/dashboard/billing?plan=" + tier + "&cycle=" + cycle;
              const query = "?next=" + encodeURIComponent(next);
              return (
                <motion.article
                  key={tier}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.09 }}
                  className="billBox"
                  data-plan={tier}
                >
                  <div className="eyebrow">{tier}</div>
                  <div aria-live="polite">
                    <strong>
                      {free ? "Free" : price ? usd(price) : "Unavailable"}
                    </strong>{" "}
                    {!free && !!price && (annual ? "/ year" : "/ month")}
                  </div>
                  <p>
                    {free
                      ? "Build a routine at your pace."
                      : !price
                        ? "Try another billing interval."
                        : annual && save > 0 && r.monthly
                          ? "Save " +
                            usd(save) +
                            " against 12 monthly payments."
                          : tier === "Business"
                            ? "Manage a team and coach clients."
                            : "Plan and track your own training."}
                  </p>
                  {(free || !!price) && (
                    <a
                      className="btn"
                      href={member ? next : "/register" + query}
                    >
                      {free
                        ? member
                          ? "Open dashboard"
                          : "Start free"
                        : "Review " + tier}
                      <ArrowRight size={17} />
                    </a>
                  )}
                  {!member && (
                    <a className="more" href={"/login" + query}>
                      Already a member? Log in
                    </a>
                  )}
                  {r.trial > 0 && (
                    <small>
                      Eligible members can start a {r.trial}-day trial from Plan
                      details.
                    </small>
                  )}
                  <ul>
                    {[
                      r.messages + " AI messages per day",
                      r.generations + " workout generations per day",
                      r.routines
                        ? r.routines + " saved routines"
                        : "Up to 50 saved routines",
                      ...r.features.map((f) => catalog.labels[f]),
                      ...(r.features.includes("clients")
                        ? [
                            r.clients + " client seats",
                            r.trainers + " staff seats",
                          ]
                        : []),
                    ].map((x) => (
                      <li key={x}>
                        <Check size={16} />
                        {x}
                      </li>
                    ))}
                  </ul>
                </motion.article>
              );
            })}
          </div>
          <p>
            Test billing only. No real charges. Review the total and renewal
            terms before confirming a subscription.
          </p>
        </>
      )}
    </section>
  );
}
