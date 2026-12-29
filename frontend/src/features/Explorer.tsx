"use client";
import { useLibrary } from "./Library";
import { hasVideo } from "../lib/data";
import { useState, useRef } from "react";
import { exercises, poster, equipment, related } from "../lib/data";
import { Add, PlanLink } from "./Workout";
import { MuscleMap } from "./MuscleMap";
import { Demo } from "./Demo";
import { CirclePlay } from "lucide-react";
import dynamic from "next/dynamic";
import { anatomy, parts } from "./muscles";
const BodyScene = dynamic(() => import("./BodyScene"), {
  ssr: false,
  loading: () => <p>Loading 3D viewer…</p>,
});
export function Explorer({ member = false }: { member?: boolean }) {
  const { exercises, hasVideo, equipment } = useLibrary();
  const player = useRef<HTMLDialogElement>(null);
  const [demo, selectDemo] = useState<number | null>(null);

  const [map, set] = useState(0);
  const model = member ? 2 : map;
  const [part, sub] = useState(""),
    [role, scope] = useState("All"),
    [name, target] = useState("Chest"),
    [gear, filter] = useState(""),
    [query, search] = useState(""),
    [video, only] = useState(false),
    [limit, show] = useState(8);
  function choose(label: string, section = "") {
    sub(section);
    scope("All");
    target(label);
    search("");
    filter("");
    show(8);
  }
  const list = exercises
    .map((e, id) => ({ e, id }))
    .filter(
      ({ e }) =>
        (name === "Full body" || related(e, name)) &&
        (role === "All" ||
          (role === "Primary"
            ? e[1] === name
            : e[2].split(" · ").includes(name))) &&
        (!gear || gear === e[4]) &&
        e[0].toLowerCase().includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(b.e[1] === name) - Number(a.e[1] === name) ||
        Number(!!b.e[7]) - Number(!!a.e[7]),
    );
  const clips = list.filter((x) => hasVideo(x.id));
  const matches = video ? clips : list;
  return (
    <div className="studio atlas">
      <article>
        <div className="row">
          <h3>{member ? "Explore the 3D model" : "Muscle map"}</h3>
          {!member && (
            <div className="pills">
              {["Male", "Female"].map((label, i) => (
                <button
                  key={label}
                  title={i === 2 ? "Interactive 3D model" : label + " 2D map"}
                  className="chip"
                  aria-pressed={model === i}
                  onClick={() => {
                    set(i);
                    sub("");
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        {member && (
          <p>
            Drag to rotate, zoom in, then select a muscle to see exercises for
            it.
          </p>
        )}
        {model === 2 ? (
          <BodyScene name={name} part={part} choose={choose} />
        ) : (
          <MuscleMap model={model} name={name} choose={choose} />
        )}
        <div className="selection" aria-live="polite">
          {name} · {matches.length} exercises
        </div>
        {model !== 2 && (
          <small>Tap a muscle on either view · Illustrative 2D map</small>
        )}
        {member && (
          <>
            <div className="guidedList">
              <div className="eyebrow">3D instructor · Voice cues</div>
              {[4, 21, 8]
                .filter(
                  (id, i) =>
                    exercises[id]?.[7] ===
                    [
                      "alternating-standing-dumbbell-curl",
                      "dumbbell-lateral-raise",
                      "bodyweight-standing-calf-raise",
                    ][i],
                )
                .map((id) => (
                  <button
                    key={id}
                    onClick={() => {
                      selectDemo(id);
                      player.current?.showModal();
                    }}
                  >
                    <CirclePlay size={17} />
                    {exercises[id][0]}
                  </button>
                ))}
            </div>
            <dialog
              className="instructorDialog"
              aria-label="Guided movement"
              ref={player}
              onClose={() => selectDemo(null)}
            >
              {demo !== null && (
                <article>
                  <div className="row">
                    <h3>{exercises[demo][0]}</h3>
                    <button
                      className="chip"
                      onClick={() => player.current?.close()}
                    >
                      Close
                    </button>
                  </div>
                  <Demo animated id={demo} />
                  <Add id={demo} />
                </article>
              )}
            </dialog>
          </>
        )}
      </article>
      <article>
        <div className="row">
          <div className="muscleCopy" key={name}>
            <h2>{name}</h2>
            <small>{anatomy[name][0]}</small>
          </div>
          <PlanLink />
        </div>
        <div className="functionCard">
          {model === 2 && parts[name] && (
            <div className="viewTools">
              {["", ...Object.keys(parts[name])].map((p) => (
                <button
                  key={p}
                  aria-pressed={p === part}
                  onClick={() => sub(p)}
                >
                  {p || "Whole group"}
                </button>
              ))}
            </div>
          )}
          <p>{anatomy[name][1]}</p>
          <small>{anatomy[name][2]}</small>
          {part && (
            <small>
              Highlighting {part.toLowerCase()}. Matches cover the entire{" "}
              {name.toLowerCase()} group.
            </small>
          )}
        </div>
        <select
          className="regionSelect"
          aria-label="Select muscle group"
          value={name}
          onChange={(e) => choose(e.target.value)}
        >
          {Object.keys(anatomy).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <details className="groupPicker">
          <summary>All muscle groups</summary>
          <div className="pills">
            {Object.keys(anatomy).map((label) => (
              <button
                className="chip"
                key={label}
                aria-pressed={name === label}
                onClick={() => choose(label)}
              >
                {label}
              </button>
            ))}
          </div>
        </details>
        {name !== "Full body" && (
          <div className="viewTools">
            {["All", "Primary", "Supporting"].map((v) => (
              <button
                key={v}
                aria-pressed={role === v}
                onClick={() => {
                  scope(v);
                  show(8);
                }}
              >
                {v}
              </button>
            ))}
          </div>
        )}
        <div className="filters">
          <input
            type="search"
            aria-label="Search related exercises"
            placeholder="Search exercises"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              show(8);
            }}
          />
          <select
            aria-label="Equipment"
            value={gear}
            onChange={(e) => {
              filter(e.target.value);
              show(8);
            }}
          >
            <option value="">All equipment</option>
            {equipment.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        <div className="row">
          <small>{matches.length} matches</small>
          <button
            className="chip"
            aria-pressed={video}
            onClick={() => {
              only(!video);
              show(8);
            }}
          >
            <CirclePlay size={17} />
            Videos only · {clips.length}
          </button>
        </div>
        {!matches.length && (
          <button
            className="more mt-5"
            onClick={() => {
              choose(name);
              only(false);
            }}
          >
            No matches · Clear filters
          </button>
        )}
        <div key={JSON.stringify([name, gear, query, video, role])}>
          {matches.slice(0, limit).map(({ id, e }) => (
            <Match
              key={id}
              id={id}
              primary={name === "Full body" || name === e[1]}
            />
          ))}
        </div>
        {matches.length > limit && (
          <button className="chip mt-4" onClick={() => show(limit + 12)}>
            Show more exercises
          </button>
        )}
      </article>
    </div>
  );
}
function Match({ id, primary }: { id: number; primary: boolean }) {
  const { exercises, hasVideo, poster, index } = useLibrary();
  const e = exercises[id],
    [open, toggle] = useState(false);
  return (
    <details
      className="match"
      name="exercise"
      onToggle={(x) => toggle(x.currentTarget.open)}
    >
      <summary>
        {hasVideo(id) ? (
          <div className="clip">
            <img src={poster(id)} alt="" loading="lazy" />
            <CirclePlay />
          </div>
        ) : (
          <span className="textGuide">Guide</span>
        )}
        <span>
          {e[0]}
          <small>
            {index.get(id)?.animation
              ? "Animation"
              : e[7]
                ? "Local"
                : "YouTube"}{" "}
            · {primary ? "Primary" : "Supporting"} · {e[3]} · {e[4]}
          </small>
        </span>
      </summary>
      {open && (
        <>
          <Demo id={id} />
          <Add id={id} />
        </>
      )}
    </details>
  );
}
export function Toolkit() {
  const [total, set] = useState(60),
    [bar, change] = useState(20);
  let remainder = (total - bar) / 2;
  const plates = [25, 20, 15, 10, 5, 2.5, 1.25]
    .map((weight) => {
      const count = Math.floor(remainder / weight);
      remainder -= count * weight;
      return { count, weight };
    })
    .filter((p) => p.count > 0);
  return (
    <article className="plates">
      <div className="eyebrow">Gym tools</div>
      <h2>Plate calculator</h2>
      <div className="filters">
        <label>
          Total weight (kg)
          <input
            type="number"
            min={bar}
            max="500"
            step="2.5"
            value={total || ""}
            onChange={(e) => set(Number(e.target.value))}
          />
        </label>
        <label>
          Bar (kg)
          <select value={bar} onChange={(e) => change(Number(e.target.value))}>
            {[10, 15, 20].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      {total < bar || total > 500 || remainder ? (
        <p>Choose a total from {bar} to 500 kg in 2.5 kg increments.</p>
      ) : (
        <div className="pills" key={total + "-" + bar}>
          <strong>Each side</strong>
          {plates.length
            ? plates.map((p) => (
                <b key={p.weight}>
                  {p.count} × {p.weight} kg
                </b>
              ))
            : "Empty bar"}
        </div>
      )}
    </article>
  );
}
