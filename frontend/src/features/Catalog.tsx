"use client";
import { useLibrary } from "./Library";
import { LibraryAdmin } from "./LibraryAdmin";
import { useRef, useState } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { Add, PlanLink, useWorkout } from "./Workout";
import Link from "next/link";
import { Demo } from "./Demo";
import { CirclePlay } from "lucide-react";
import { exercises, poster, groups, related } from "../lib/data";
export function Catalog({ featured = false }: { featured?: boolean }) {
  const {
    exercises,
    active,
    groups,
    poster,
    hasVideo,
    phase,
    index,
    admin,
    equipment,
  } = useLibrary();
  const member = !!useWorkout().account;
  const [category, categorize] = useState("");
  const [limit, show] = useState(24),
    [videos, only] = useState(false),
    [opened, open] = useState(false);
  const [gear, equip] = useState(""),
    [muscle, target] = useState("");
  const [query, search] = useState(""),
    [level, filter] = useState(""),
    [selected, pick] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const list = (featured ? active.slice(0, 4) : active).filter(
    (e) =>
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .every((word) =>
          e.slice(0, 6).join(" ").toLowerCase().includes(word),
        ) &&
      (!category || e[5] === category) &&
      e[3].includes(level) &&
      (!gear || gear === e[4]) &&
      related(e, muscle) &&
      (!videos || hasVideo(exercises.indexOf(e))),
  );
  const e = exercises[selected] || active[0] || Array(8).fill("");
  return (
    <>
      {!featured && (
        <>
          {phase === "offline" && (
            <p role="alert">
              Offline catalog · changes and detailed guidance unavailable.
            </p>
          )}
          {member && admin && phase === "ready" && <LibraryAdmin />}
          <div className="filters libraryFilters">
            <input
              type="search"
              aria-label="Search exercises"
              placeholder="Search by name, muscle, equipment or category"
              value={query}
              onChange={(x) => search(x.target.value)}
            />
            <select
              aria-label="Difficulty"
              value={level}
              onChange={(x) => filter(x.target.value)}
            >
              <option value="">All levels</option>
              {["Beginner", "Intermediate", "Advanced"].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
            <select
              aria-label="Equipment"
              value={gear}
              onChange={(e) => equip(e.target.value)}
            >
              <option value="">All equipment</option>
              {equipment.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <select
              aria-label="Category"
              value={category}
              onChange={(ev) => categorize(ev.target.value)}
            >
              <option value="">All categories</option>
              {[...new Set(active.map((e) => e[5]))].sort().map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <PlanLink />
          </div>
          <div className="pills">
            {["", ...groups].map((x) => (
              <button
                className="chip"
                key={x}
                aria-pressed={muscle === x}
                onClick={() => target(x)}
              >
                {x || "All muscles"}
              </button>
            ))}
          </div>
          <div className="row mb-6">
            <small>{list.length} exercises</small>
            <button
              className="chip"
              aria-pressed={videos}
              onClick={() => only(!videos)}
            >
              Videos only
            </button>
            <button
              className="more"
              onClick={() => {
                categorize("");
                target("");
                only(false);
                show(24);
                equip("");
                filter("");
                search("");
              }}
            >
              Reset filters
            </button>
          </div>
        </>
      )}
      <div className="cards">
        {list.slice(0, limit).map((item) => {
          const id = exercises.indexOf(item);
          return (
            <button
              key={id}
              className="exercise"
              onClick={() => {
                pick(id);
                open(true);
                dialog.current?.showModal();
              }}
            >
              {id < 12 || hasVideo(id) ? (
                <img loading="lazy" alt="" src={poster(id)} />
              ) : (
                <span className="guideLabel">{item[1]} · Guide</span>
              )}
              {hasVideo(id) && (
                <span className="hasVideo">
                  <CirclePlay size={18} />
                  {index.get(id)?.animation
                    ? "Animation"
                    : item[7]
                      ? "Video"
                      : "YouTube"}
                </span>
              )}
              <div>
                <h3>{item[0]}</h3>
                <small>
                  {item[1]} · {item[4]}
                </small>
                <ArrowUpRight />
              </div>
            </button>
          );
        })}
      </div>
      {list.length > limit && (
        <button className="chip mt-5" onClick={() => show(limit + 24)}>
          Show more exercises
        </button>
      )}
      {!list.length && <p>No matches. Try another muscle or difficulty.</p>}
      <dialog onClose={() => open(false)} ref={dialog} aria-label={e[0]}>
        <button
          className="circle absolute right-4 top-4"
          aria-label="Close"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        {!hasVideo(selected) && selected < 12 && (
          <img alt="" src={poster(selected)} />
        )}
        <article>
          <small>
            {e[3]} · {e[4]} · {e[5]}
          </small>
          <h2>{e[0]}</h2>
          {opened && exercises[selected] && (
            <Demo key={selected} id={selected} />
          )}
          Primary muscle group — {e[1]}
          <br />
          Supporting groups — {e[2] || "None listed"}
          <div className="pills">
            {opened && exercises[selected] && <Add id={selected} />}
            <PlanLink />
          </div>
        </article>
      </dialog>
    </>
  );
}
export function Anatomy() {
  const [i, set] = useState(0);
  return (
    <article className="split anatomy">
      <figure key={i}>
        <img src={"/" + i + ".webp"} alt={exercises[i][0]} />
      </figure>
      <div>
        <div className="flex gap-2 flex-wrap">
          {exercises.slice(0, 4).map((e, n) => (
            <button
              className="chip"
              key={n}
              aria-pressed={i === n}
              onClick={() => set(n)}
            >
              {e[1]}
            </button>
          ))}
        </div>
        <div key={i} className="muscleCopy" aria-live="polite">
          <h3 className="mt-6">{exercises[i][1]}</h3>
          <p>
            {
              [
                "The muscles along the front of the thigh help straighten the knee.",
                "The pectoral muscles help bring the upper arms across the chest.",
                "The latissimus dorsi helps pull the upper arm toward the torso.",
                "The muscles around the trunk help stabilize the spine.",
              ][i]
            }
          </p>
          Example · {exercises[i][0]}
          <Link className="more mt-4" href="/anatomy">
            Open muscle map →
          </Link>
        </div>
      </div>
    </article>
  );
}
