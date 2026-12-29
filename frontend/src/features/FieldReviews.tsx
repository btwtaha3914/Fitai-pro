"use client";
import { useEffect, useState } from "react";
type Exercise = { id: number; name: string; revision: number };
type Review = {
  exercise: number;
  exercise_revision: number;
  session: string;
  unit: string;
  observed: number;
  estimated: number;
  view: string;
  outcome: string;
  cue: string;
  reviewer: number;
  revision: number;
  reviewed: string;
};
export function FieldReviews({ owner }: { owner: boolean }) {
  const [data, set] = useState<{ exercises: Exercise[]; records: Review[] }>({
    exercises: [],
    records: [],
  });
  const [query, search] = useState(""),
    [pending, pendingOnly] = useState(false),
    [id, choose] = useState(-1),
    [status, say] = useState(""),
    [busy, wait] = useState(false);
  const url = "/api/v1/admin/reviews";
  async function load() {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw Error("Review queue unavailable.");
    set(await r.json());
  }
  useEffect(() => {
    load().catch((e) => say(e.message));
  }, []);
  const current = data.exercises.find((x) => x.id === id);
  const records = data.records.filter((x) => x.exercise === id);
  const reviewed = new Set(
    data.records
      .filter((r) =>
        data.exercises.some(
          (x) => x.id === r.exercise && x.revision === r.exercise_revision,
        ),
      )
      .map((r) => r.exercise),
  );
  const list = data.exercises.filter(
    (x) =>
      (!pending || !reviewed.has(x.id)) &&
      x.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  async function save(body: object, path = "") {
    wait(true);
    try {
      const r = await fetch(url + path, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        const v = await r.json();
        throw Error(
          typeof v.detail === "string"
            ? v.detail
            : "Check the required fields and session code.",
        );
      }
      await load();
      say(
        path
          ? "Removed the session review."
          : "Review recorded. This does not publish coaching advice.",
      );
      return true;
    } catch (e) {
      say(e instanceof Error ? e.message : "Could not save.");
    } finally {
      wait(false);
    }
  }
  return (
    <section className="pBox adminSettings">
      <div className="eyebrow">Field testing</div>
      <h3>Trainer reviews</h3>
      <p>
        {reviewed.size} of {data.exercises.length} exercises have a current
        review · {data.records.length} sessions
      </p>
      <p>
        Use a consented session and count the movement independently. Keep
        footage offline. Use a random session code and omit names, contact
        details and medical information.
      </p>
      <label>
        Find exercise
        <input
          type="search"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            choose(-1);
          }}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={pending}
          onChange={(e) => {
            pendingOnly(e.target.checked);
            choose(-1);
          }}
        />{" "}
        Only exercises without a current review
      </label>
      <label>
        Exercise ({list.length})
        <select
          value={list.some((x) => x.id === id) ? id : ""}
          onChange={(e) => {
            choose(Number(e.target.value));
            say("");
          }}
        >
          <option disabled value="">
            Choose an exercise
          </option>
          {list.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      {current && (
        <>
          <h3>{current.name}</h3>
          {records.map((r) => (
            <article className="pBox" key={r.session}>
              <strong>
                {r.session} · {r.outcome}
              </strong>
              <p>
                Observed {r.observed} {r.unit} · App {r.estimated} · {r.view}{" "}
                view · Reviewer #{r.reviewer} · {r.reviewed.slice(0, 10)}
                {r.exercise_revision !== current.revision
                  ? " · Earlier exercise version"
                  : ""}
              </p>
              <p>{r.cue}</p>
              {owner && (
                <button
                  disabled={busy}
                  className="chip"
                  onClick={() => {
                    if (confirm("Delete this review and its notes?"))
                      void save(
                        {},
                        "/" + id + "/" + r.session + "?revision=" + r.revision,
                      );
                  }}
                >
                  Delete review
                </button>
              )}
            </article>
          ))}
          <form
            key={id}
            className="accessForm"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget,
                f = new FormData(form);
              if (
                await save({
                  ...Object.fromEntries(f),
                  exercise: id,
                  exercise_revision: current.revision,
                  observed: Number(f.get("observed")),
                  estimated: Number(f.get("estimated")),
                  consent: f.has("consent"),
                  qualified: f.has("qualified"),
                })
              )
                form.reset();
            }}
          >
            <label>
              Anonymous session code
              <input
                name="session"
                pattern="[a-zA-Z0-9_]{4,40}"
                required
                placeholder="Use 4 to 40 letters or numbers"
              />
            </label>
            {Object.entries({
              unit: ["reps", "seconds"],
              view: ["front", "side", "angled"],
              outcome: ["correct", "missed", "false cue", "uncertain"],
            }).map(([key, values]) => (
              <label key={key}>
                {key === "outcome"
                  ? "Form feedback"
                  : key === "view"
                    ? "Camera view"
                    : "Unit"}
                <select name={key} required defaultValue="">
                  <option value="" disabled>
                    Choose
                  </option>
                  {values.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            ))}
            <label>
              Trainer count
              <input
                name="observed"
                type="number"
                min={0}
                max={86400}
                required
              />
            </label>
            <label>
              App count
              <input
                name="estimated"
                type="number"
                min={0}
                max={86400}
                required
              />
            </label>
            <label>
              Timestamp, observed movement and recommended correction
              <textarea name="cue" minLength={3} maxLength={400} required />
            </label>
            <label>
              <input type="checkbox" name="consent" required /> The participant
              consented to this review.
            </label>
            <label>
              <input type="checkbox" name="qualified" required /> I am a
              qualified trainer and reviewed this session myself.
            </label>
            <button disabled={busy} className="btn">
              Record review
            </button>
          </form>
        </>
      )}
      <p role="status">{status}</p>
    </section>
  );
}
