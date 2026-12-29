"use client";
import { useState } from "react";
import { useLibrary, type Full } from "./Library";

export function LibraryAdmin() {
  const { index, groups, active, equipment } = useLibrary();
  const [row, set] = useState<Full | null>(null),
    [removed, archive] = useState<Full[]>([]),
    [message, notify] = useState(""),
    [busy, wait] = useState(false),
    [query, search] = useState("");
  const d = row?.details;
  async function request(path: string, method = "GET", data?: object) {
    wait(true);
    notify("");
    try {
      const r = await fetch("/api/v1/" + path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: data ? JSON.stringify(data) : undefined,
      });
      const result = await r.json();
      if (!r.ok) throw Error(result.detail || "Request failed");
      if (method !== "GET") {
        window.location.reload();
        return;
      }
      if (Array.isArray(result)) archive(result);
      else set(result);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Request failed");
    } finally {
      wait(false);
    }
  }
  function input(
    key: string,
    name: string,
    value = "",
    required = true,
    list?: string,
  ) {
    return (
      <label key={key}>
        {name}
        <input
          name={key}
          required={required}
          maxLength={
            key === "secondary"
              ? 400
              : key === "title" || key === "note"
                ? 500
                : key === "channel"
                  ? 200
                  : 120
          }
          list={list}
          defaultValue={value}
        />
      </label>
    );
  }
  return (
    <details
      className="panel adminLib mb-5"
      onToggle={(e) => {
        if (e.currentTarget.open) request("admin/exercises/archived");
      }}
    >
      <summary>Manage exercises</summary>
      <fieldset disabled={busy}>
        <div className="row my-4 flex-wrap gap-3">
          <input
            aria-label="Find record"
            placeholder="Find record by name"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <select
            aria-label="Edit exercise"
            value={row?.id ?? ""}
            onChange={(e) => {
              if (e.target.value) request("exercises/" + e.target.value);
            }}
          >
            <option value="">Choose exercise</option>
            {[...index.values()]
              .filter((x) => x.name.toLowerCase().includes(query.toLowerCase()))
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} · #{x.id}
                </option>
              ))}
          </select>
          <button
            type="button"
            className="chip"
            onClick={() => {
              set(null);
              notify("");
              search("");
            }}
          >
            New exercise
          </button>
        </div>
        <form
          key={row?.id ?? "new"}
          onSubmit={(e) => {
            e.preventDefault();
            const values = new FormData(e.currentTarget);
            const read = (k: string) => String(values.get(k) ?? "").trim();
            const youtube = read("youtube");
            const data = {
              name: read("name"),
              primary: read("primary"),
              secondary: read("secondary")
                .split(/[,·]/)
                .map((x) => x.trim())
                .filter(Boolean)
                .join(" · "),
              category: read("category"),
              equipment: read("equipment"),
              difficulty: read("difficulty"),
              details: {
                description: read("description"),
                steps: read("steps")
                  .split("\n")
                  .map((x) => x.trim())
                  .filter(Boolean),
                mistakes: read("mistakes"),
                safety: read("safety"),
                sets: +read("sets"),
                reps: +read("reps"),
                unit: read("unit"),
                rest: +read("rest"),
                youtube,
                title: read("title"),
                channel: read("channel"),
                local: youtube ? "" : d?.local || "",
                animation: values.has("animation"),
                note: read("note"),
              },
            };
            request(
              "admin/exercises" +
                (row ? "/" + row.id + "?revision=" + row.revision : ""),
              row ? "PUT" : "POST",
              data,
            );
          }}
        >
          <h3>{row ? "Edit " + row.name : "Add exercise"}</h3>
          <div className="adminFields">
            {input("name", "Exercise name", row?.name)}
            <label>
              Difficulty
              <select name="difficulty" defaultValue={row?.difficulty}>
                {["Beginner", "Intermediate", "Advanced"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            {input("primary", "Primary muscle", row?.primary, true, "muscles")}
            {input(
              "secondary",
              "Secondary muscles (comma separated)",
              row?.secondary,
              false,
            )}
            {input("equipment", "Equipment", row?.equipment, true, "gear")}
            {input("category", "Category", row?.category, true, "categories")}
            {Object.entries({
              muscles: groups,
              gear: equipment,
              categories: [...new Set(active.map((r) => r[5]))],
            }).map(([name, items]) => (
              <datalist key={name} id={name}>
                {items.map((x) => (
                  <option key={x} value={x} />
                ))}
              </datalist>
            ))}
            {(["description", "steps", "mistakes", "safety"] as const).map(
              (k) => (
                <label key={k}>
                  {k === "steps"
                    ? "Instructions (one per line)"
                    : k[0].toUpperCase() + k.slice(1)}
                  <textarea
                    required
                    name={k}
                    rows={4}
                    maxLength={k === "steps" ? 30000 : 6000}
                    defaultValue={k === "steps" ? d?.steps.join("\n") : d?.[k]}
                  />
                </label>
              ),
            )}
            {(["sets", "reps", "rest"] as const).map((k, i) => (
              <label key={k}>
                {["Sets", "Reps or seconds", "Rest in seconds"][i]}
                <input
                  type="number"
                  required
                  min={i === 2 ? 0 : 1}
                  max={[8, 60, 600][i]}
                  name={k}
                  defaultValue={d?.[k] ?? [2, 8, 90][i]}
                />
              </label>
            ))}
            <label>
              Unit
              <select name="unit" defaultValue={d?.unit}>
                <option>reps</option>
                <option>seconds</option>
              </select>
            </label>
            <label>
              YouTube ID {d?.local ? "(leave blank to keep local clip)" : ""}
              <input
                name="youtube"
                required={!d?.local}
                pattern="[a-zA-Z0-9_\-]{11}"
                defaultValue={d?.youtube}
              />
            </label>
            {input("title", "Video title", d?.title)}
            {input("channel", "Creator", d?.channel)}
            {input("note", "Variation note", d?.note, false)}
            {row?.id === 866 && (
              <label>
                Show FitAI animation first
                <input
                  type="checkbox"
                  name="animation"
                  defaultChecked={d?.animation}
                />
              </label>
            )}
          </div>
          <div className="actions">
            <button className="btn">
              {row ? "Save exercise" : "Create exercise"}
            </button>
            {row && (
              <button
                type="button"
                className="chip"
                onClick={() => {
                  if (
                    confirm(
                      "Remove " +
                        row.name +
                        " from the library? You can restore it later.",
                    )
                  )
                    request(
                      "admin/exercises/" + row.id + "?revision=" + row.revision,
                      "DELETE",
                    );
                }}
              >
                Delete exercise
              </button>
            )}
          </div>
        </form>
        {removed.length > 0 && <h3 className="mt-6">Archived exercises</h3>}
        {removed.map((r) => (
          <div className="row mt-3" key={r.id}>
            {r.name}
            <button
              className="chip"
              onClick={() =>
                request(
                  "admin/exercises/" + r.id + "/restore?revision=" + r.revision,
                  "POST",
                )
              }
            >
              Restore
            </button>
          </div>
        ))}
      </fieldset>
      <p role="status">{busy ? "Working…" : message}</p>
    </details>
  );
}
