"use client";
import { useEffect, useState } from "react";
import { Player, VideoChoices, type Clip } from "./VideoPlayer";
import {
  CheckCircle2,
  Film,
  Plus,
  Upload,
  ArrowLeft,
  RefreshCw,
} from "lucide-react";
type Entry = { exercise: number; revision: number; clips: Clip[] };
type Row = Entry & {
  name: string;
  muscle: string;
  metrics: Record<
    string,
    { plays?: number; errors?: number; ends?: number; missing?: boolean }
  >;
};
const tiers = ["Basic", "Premium", "Business"],
  sources = ["Local", "YouTube", "Animation", "Upload"],
  states = ["Published", "Draft", "Archived"],
  reviews = ["Unverified", "Exact", "Related", "Needs review"];
const kinds = [
  "Standard",
  "HD",
  "Front",
  "Side",
  "Rear",
  "Mistakes",
  "Anatomy",
  "Tutorial",
  "Variation",
  "Trainer",
];
const path = "/api/v1/admin/videos";
const published = (c: Clip) => c.status === "Published";
const missing = (r: Row) =>
  r.clips.some(
    (c) =>
      published(c) && (r.metrics[c.key]?.missing || r.metrics[c.key]?.errors),
  );
const lacks = (r: Row) =>
  !r.clips.some((c) => published(c) && c.tier === "Premium");
const exact = (r: Row) =>
  r.clips.some(
    (c) => published(c) && c.tier === "Basic" && c.review === "Exact",
  );
const totals = (r: Row, k: "plays" | "errors" | "ends") =>
  Object.values(r.metrics).reduce((n, v) => n + (v[k] || 0), 0);
function choice(
  label: string,
  value: string,
  values: string[],
  set: (v: string) => void,
) {
  return (
    <label>
      {label}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => set(e.target.value)}
      >
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
}
async function read(url: string, init?: RequestInit) {
  const r = await fetch(url, { cache: "no-store", ...init });
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => null))?.detail ||
        "Request failed. Check the file and try again.",
    );
  return r.json();
}
export function VideoManager() {
  const [rows, set] = useState<Row[]>([]),
    [message, say] = useState("Loading videos…"),
    [busy, wait] = useState(false);
  const [query, search] = useState(""),
    [muscle, group] = useState("All muscles"),
    [tier, plan] = useState("All plans"),
    [source, origin] = useState("All sources"),
    [status, state] = useState("All states"),
    [review, verify] = useState("All reviews"),
    [filter, filterBy] = useState("All exercises"),
    [page, go] = useState(0);
  const [id, open] = useState(-1),
    [draft, edit] = useState<Clip>(),
    [version, history] = useState<Entry[]>([]),
    [preview, view] = useState("Basic"),
    [batch, bulk] = useState(""),
    [cues, caption] = useState(""),
    [file, pick] = useState<File>();
  const row = rows.find((r) => r.exercise === id);
  async function reload() {
    const result = await read(path);
    set(result);
  }
  useEffect(() => {
    reload()
      .then(() => say(""))
      .catch((e) => say(e.message));
  }, []);
  async function run(fn: () => Promise<void>) {
    wait(true);
    say("");
    try {
      await fn();
    } catch (e) {
      say(e instanceof Error ? e.message : "Operation failed");
    } finally {
      wait(false);
    }
  }
  function focus(r?: Row) {
    open(r?.exercise ?? -1);
    edit(undefined);
    history([]);
    say("");
    view("Basic");
  }
  async function commit(data: Entry[]) {
    await read(path, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        data.map(({ exercise, revision, clips }) => ({
          exercise,
          revision,
          clips,
        })),
      ),
    });
    edit(undefined);
    history([]);
    bulk("");
    say("Video library updated.");
    await reload();
  }
  const change = (r: Row, c: Clip) => {
    const clips = r.clips
      .filter((x) => x.key !== c.key)
      .map((x) =>
        c.preferred && published(c) && x.tier === c.tier
          ? { ...x, preferred: false }
          : x,
      );
    return commit([
      { exercise: r.exercise, revision: r.revision, clips: [c, ...clips] },
    ]);
  };
  function begin(c?: Clip) {
    say("");
    pick(undefined);
    caption(
      c?.cues.map((x) => x.start + " | " + x.end + " | " + x.text).join("\n") ||
        "",
    );
    edit(
      c || {
        key: crypto.randomUUID().replaceAll("-", ""),
        title: "",
        tier: "Basic",
        creator: "",
        rights: "",
        kind: "Standard",
        status: "Draft",
        review: "Unverified",
        preferred: false,
        source: "Upload",
        code: "",
        cues: [],
        thumb: 0,
        notes: "",
      },
    );
  }
  function patch(part: Partial<Clip>) {
    if (draft) edit({ ...draft, ...part });
  }
  const categories = [
    "All exercises",
    "Missing Premium",
    "Playback alerts",
    "No exact Basic",
    "Needs review",
  ];
  const matches = rows.filter(
    (r) =>
      (!query ||
        r.name.toLowerCase().includes(query.toLowerCase()) ||
        String(r.exercise) === query ||
        r.clips.some((c) =>
          (c.title + " " + c.creator)
            .toLowerCase()
            .includes(query.toLowerCase()),
        )) &&
      (muscle === "All muscles" || muscle === r.muscle) &&
      (filter === categories[0] ||
        (filter === categories[1] && lacks(r)) ||
        (filter === categories[2] && missing(r)) ||
        (filter === categories[3] && !exact(r)) ||
        (filter === categories[4] &&
          r.clips.some((c) => published(c) && c.review === "Needs review"))) &&
      r.clips.some(
        (c) =>
          (tier === "All plans" || tier === c.tier) &&
          (source === "All sources" || source === c.source) &&
          (status === "All states" || status === c.status) &&
          (review === "All reviews" || review === c.review),
      ),
  );
  const previewRows = matches.slice(page * 18, page * 18 + 18);
  return (
    <fieldset className="videoManager" disabled={busy}>
      <div className="pRow">
        <div>
          <div className="eyebrow">Content studio</div>
          <h3>{row ? row.name : "Video library"}</h3>
        </div>
        {row ? (
          <button className="chip" onClick={() => focus()}>
            <ArrowLeft size={16} /> Library
          </button>
        ) : (
          <button className="chip" onClick={() => run(reload)}>
            <RefreshCw size={15} /> Sync
          </button>
        )}
      </div>
      <small role="status">{busy ? "Saving…" : message}</small>
      {!row ? (
        <>
          <div className="videoStats">
            {[
              rows.length,
              rows.filter(lacks).length,
              rows.filter(missing).length,
              rows.filter((r) => !exact(r)).length,
              rows.filter((r) =>
                r.clips.some(
                  (c) => published(c) && c.review === "Needs review",
                ),
              ).length,
            ].map((n, i) => (
              <button
                key={i}
                aria-pressed={filter === categories[i]}
                onClick={() => {
                  filterBy(categories[i]);
                  go(0);
                }}
              >
                <strong>{n}</strong>
                <small>{categories[i]}</small>
              </button>
            ))}
          </div>
          <section className="pBox">
            <div className="pRow">
              <strong>
                {
                  rows.filter((r) =>
                    r.clips.some((c) => published(c) && c.tier === "Basic"),
                  ).length
                }{" "}
                Basic · {rows.filter(exact).length} verified ·{" "}
                {rows.filter((r) => !lacks(r)).length} Premium
              </strong>
              <small>
                {rows.reduce((n, r) => n + totals(r, "plays"), 0)} starts ·{" "}
                {rows.reduce((n, r) => n + totals(r, "ends"), 0)} completions
              </small>
            </div>
            <div className="videoFilters" onChange={() => go(0)}>
              <input
                type="search"
                aria-label="Find videos"
                placeholder="Exercise, ID, title or creator"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {choice(
                "Muscle",
                muscle,
                [
                  "All muscles",
                  ...Array.from(new Set(rows.map((r) => r.muscle))).sort(),
                ],
                group,
              )}
              {choice("Plan", tier, ["All plans", ...tiers], plan)}
              {choice("Source", source, ["All sources", ...sources], origin)}
              {choice("State", status, ["All states", ...states], state)}
              {choice("Accuracy", review, ["All reviews", ...reviews], verify)}
            </div>
            <div className="pRow">
              <small>{matches.length} results</small>
              <div className="pActions">
                <button
                  className="chip"
                  disabled={!page}
                  onClick={() => go(page - 1)}
                >
                  Previous
                </button>
                <button
                  className="chip"
                  disabled={(page + 1) * 18 >= matches.length}
                  onClick={() => go(page + 1)}
                >
                  Next
                </button>
              </div>
            </div>
            {previewRows.map((r) => {
              const c = r.clips.find(
                (x) => published(x) && x.tier === "Basic",
              )!;
              const image =
                c.source === "Upload" || (c.thumb && c.source !== "YouTube")
                  ? "/api/v1/videos/" +
                    r.exercise +
                    "/" +
                    c.key +
                    "/poster?manage=true&revision=" +
                    r.revision
                  : c.source === "Local"
                    ? "/demos/" + c.code + ".webp"
                    : c.source === "YouTube"
                      ? "https://i.ytimg.com/vi/" + c.code + "/hqdefault.jpg"
                      : c.source === "Animation"
                        ? "/spinal-stretch.jpg"
                        : "";
              return (
                <button
                  className="videoLine"
                  key={r.exercise}
                  onClick={() => focus(r)}
                >
                  {image ? <img alt="" loading="lazy" src={image} /> : <Film />}
                  <span>
                    <strong>{r.name}</strong>
                    <small>
                      {r.muscle} · {r.clips.length} assets ·{" "}
                      {totals(r, "plays")} starts
                    </small>
                  </span>
                  <small>
                    {missing(r)
                      ? "Playback alert"
                      : exact(r)
                        ? "Exact"
                        : c.review}{" "}
                    ↗
                  </small>
                </button>
              );
            })}
            {!matches.length && <p>No matching videos</p>}
          </section>
          <details className="pBox">
            <summary>Bulk import & update</summary>
            <p>
              Export this results page, edit its JSON and paste it below. Each
              submitted exercise replaces its full video list. Up to 100 per
              batch.
            </p>
            <button
              className="chip"
              onClick={() =>
                bulk(
                  JSON.stringify(
                    previewRows.map(({ exercise, revision, clips }) => ({
                      exercise,
                      revision,
                      clips,
                    })),
                    null,
                    2,
                  ),
                )
              }
            >
              Export page to editor
            </button>
            <textarea
              aria-label="Bulk JSON"
              rows={7}
              value={batch}
              onChange={(e) => bulk(e.target.value)}
            />
            <button
              className="btn"
              disabled={!batch}
              onClick={() =>
                run(async () => {
                  const items = JSON.parse(batch);
                  if (!Array.isArray(items))
                    throw Error("Expected a JSON array.");
                  if (
                    confirm(
                      "Replace video lists for " + items.length + " exercises?",
                    )
                  )
                    await commit(items);
                })
              }
            >
              Apply batch
            </button>
          </details>
        </>
      ) : (
        <>
          <section className="pBox">
            <div className="pRow">
              <strong>Assets · v{row.revision}</strong>
              <button className="btn" onClick={() => begin()}>
                <Plus size={15} /> Add video
              </button>
            </div>
            {row.clips.map((c) => {
              const m = row.metrics[c.key];
              return (
                <div className="pLine" key={c.key}>
                  <strong>
                    {c.title} {c.preferred && published(c) ? "· Default" : ""}
                  </strong>
                  <small>
                    {c.kind} · {c.tier} · {c.source} · {c.status} · {c.review}
                  </small>
                  <small>
                    {m?.plays || 0} starts · {m?.ends || 0} finishes ·{" "}
                    {m?.errors || 0} issues {m?.missing && "· File missing"}
                  </small>
                  <div className="pActions">
                    {(m?.errors || 0) > 0 && (
                      <button
                        className="chip"
                        onClick={() =>
                          run(async () => {
                            await read(
                              path + "/" + id + "/" + c.key + "/resolve",
                              { method: "PUT" },
                            );
                            await reload();
                          })
                        }
                      >
                        Resolve playback alert
                      </button>
                    )}
                    <button className="chip" onClick={() => begin(c)}>
                      Edit / replace
                    </button>
                    {published(c) && !c.preferred && (
                      <button
                        className="chip"
                        onClick={() =>
                          run(() => change(row, { ...c, preferred: true }))
                        }
                      >
                        Make default
                      </button>
                    )}
                    <button
                      className="chip"
                      onClick={() =>
                        run(() =>
                          change(row, {
                            ...c,
                            status:
                              c.status === "Archived" ? "Draft" : "Archived",
                            preferred: false,
                          }),
                        )
                      }
                    >
                      {c.status === "Archived" ? "Restore draft" : "Archive"}
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
          {draft && (
            <form
              className="pBox"
              key={draft.key}
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  const lines = cues.trim()
                    ? cues
                        .trim()
                        .split("\n")
                        .map((l) => {
                          const [a, b, ...text] = l.split("|");
                          if (!a?.trim() || !b?.trim() || !text.length)
                            throw Error("Use start | end | caption");
                          return {
                            start: Number(a),
                            end: Number(b),
                            text: text.join("|").trim(),
                          };
                        })
                    : [];
                  let code = draft.code;
                  if (draft.source === "Upload" && file)
                    code = (
                      await read("/api/v1/admin/video-upload", {
                        method: "POST",
                        body: file,
                      })
                    ).code;
                  if (!code && draft.source !== "Animation")
                    throw Error("Select a file or enter a video ID.");
                  const prior = row.clips.find((c) => c.key === draft.key);
                  if (
                    prior &&
                    (prior.code !== code || prior.source !== draft.source)
                  ) {
                    if (
                      draft.status !== "Published" &&
                      prior.status === "Published"
                    )
                      throw Error(
                        "Publish the replacement or use Add video to save a separate draft.",
                      );
                    await commit([
                      {
                        exercise: id,
                        revision: row.revision,
                        clips: [
                          {
                            ...draft,
                            cues: lines,
                            code,
                            key: crypto.randomUUID().replaceAll("-", ""),
                          },
                          ...row.clips.map((x) =>
                            x.key === draft.key
                              ? { ...x, status: "Archived", preferred: false }
                              : x.tier === draft.tier && draft.preferred
                                ? { ...x, preferred: false }
                                : x,
                          ),
                        ],
                      },
                    ]);
                  } else await change(row, { ...draft, cues: lines, code });
                });
              }}
            >
              <h3>Video details</h3>
              {row.clips.some((c) => c.key === draft.key) && (
                <details>
                  <summary>Preview saved asset</summary>
                  <Player
                    staff
                    id={id}
                    revision={row.revision}
                    c={row.clips.find((c) => c.key === draft.key)!}
                  />
                </details>
              )}
              <div className="videoFilters">
                {choice(
                  "Video source",
                  draft.source,
                  Array.from(new Set([draft.source, "Upload", "YouTube"])),
                  (v) => {
                    pick(undefined);
                    patch({
                      source: v,
                      code: "",
                      review: "Unverified",
                      tier: "Basic",
                      rights: "",
                      status: "Draft",
                    });
                  },
                )}
                {choice("Video type", draft.kind, kinds, (v) =>
                  patch({ kind: v }),
                )}
                {choice(
                  "Video access",
                  draft.tier,
                  draft.source === "Upload" ? tiers : ["Basic"],
                  (v) => patch({ tier: v }),
                )}
                {choice("Publication", draft.status, states, (v) =>
                  patch({ status: v }),
                )}
                {choice("Technique review", draft.review, reviews, (v) =>
                  patch({ review: v }),
                )}
              </div>
              {draft.source === "Upload" ? (
                <label>
                  <Upload size={15} /> MP4 or WebM · 80 MB max
                  <input
                    type="file"
                    accept="video/mp4,video/webm"
                    required={!draft.code}
                    onChange={(e) => {
                      pick(e.target.files?.[0]);
                      patch({ review: "Unverified" });
                    }}
                  />
                </label>
              ) : draft.source === "YouTube" ? (
                <label>
                  YouTube ID · public embed
                  <input
                    required
                    pattern="[A-Za-z0-9_\\-]{11}"
                    value={draft.code}
                    onChange={(e) =>
                      patch({ code: e.target.value, review: "Unverified" })
                    }
                  />
                </label>
              ) : null}
              {(["title", "creator", "rights", "notes"] as const).map((k) => (
                <label key={k}>
                  {
                    {
                      title: "Title",
                      creator: "Creator",
                      rights: "License or permission record",
                      notes: "Public coaching note",
                    }[k]
                  }
                  <input
                    required={k !== "notes"}
                    value={draft[k]}
                    onChange={(e) => patch({ [k]: e.target.value })}
                  />
                </label>
              ))}
              {draft.source !== "YouTube" && (
                <label>
                  Preview frame in seconds
                  <input
                    type="number"
                    min={0}
                    step=".1"
                    value={draft.thumb}
                    onChange={(e) => patch({ thumb: +e.target.value })}
                  />
                </label>
              )}
              <label>
                Subtitles & timestamps · seconds
                <textarea
                  rows={4}
                  placeholder="0 | 3 | Starting position"
                  value={cues}
                  onChange={(e) => caption(e.target.value)}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={draft.preferred}
                  onChange={(e) => patch({ preferred: e.target.checked })}
                />{" "}
                Default for this plan
              </label>
              <div className="pActions">
                <button className="btn">
                  <CheckCircle2 size={15} /> Save video
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => edit(undefined)}
                >
                  Cancel
                </button>
              </div>
              <small>{message}</small>
            </form>
          )}
          <section className="pBox">
            <h3>Member preview</h3>
            {choice("Preview plan", preview, tiers, view)}
            <VideoChoices
              key={id + "-" + row.revision + "-" + preview}
              preview={preview}
              id={id}
            />
          </section>
          <section className="pBox">
            <button
              className="chip"
              onClick={() =>
                run(async () =>
                  history(await read(path + "/" + id + "/history")),
                )
              }
            >
              Version history
            </button>
            {version.map((v) => (
              <div key={v.revision} className="pLine">
                <small>
                  v{v.revision} · {v.clips.map((c) => c.title).join(", ")}
                </small>
                <button
                  className="chip"
                  disabled={v.revision === row.revision}
                  onClick={() => {
                    if (confirm("Restore this version as a new revision?"))
                      void run(() =>
                        commit([{ ...v, revision: row.revision }]),
                      );
                  }}
                >
                  Restore v{v.revision}
                </button>
              </div>
            ))}
          </section>
        </>
      )}
    </fieldset>
  );
}
