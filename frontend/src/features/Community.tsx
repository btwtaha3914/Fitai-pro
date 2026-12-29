"use client";
import { useEffect, useState } from "react";
import {
  Heart,
  MessageCircle,
  ShieldCheck,
  Trophy,
  RefreshCw,
  Flag,
  Trash2,
  Send,
} from "lucide-react";
import Link from "next/link";
import { dashboard } from "../lib/data";

type Entry = {
  id: number;
  parent: number | null;
  content: string;
  author: string;
  mine: boolean;
  badge: string | null;
  created: string;
};
type Post = Entry & { likes: number; liked: boolean; comments: Entry[] };
type Report = Entry & { hidden: boolean; reasons: string[] };
type Feed = {
  posts: Post[];
  more: boolean;
  alias: string;
  activity: Entry[];
  awards: string[];
  admin: boolean;
};
import { day } from "./Planner";
const base = "/api/v1/community";
const admin = "/api/v1/admin/community";
const stamp = (e: Entry) => new Date(e.created).toLocaleString();
function Streak({ share }: { share: (message: string) => void }) {
  const [dates, setDates] = useState<string[]>(),
    [error, fail] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const sync = () =>
      fetch("/api/v1/progress", {
        signal: controller.signal,
        cache: "no-store",
      })
        .then((r) => {
          if (!r.ok) throw Error();
          return r.json();
        })
        .then((data) => {
          fail(false);
          setDates(
            data.history.map((x: { finished: string }) =>
              day(0, new Date(x.finished)),
            ),
          );
        })
        .catch(() => {
          if (!controller.signal.aborted) fail(true);
        });
    sync();
    window.addEventListener("focus", sync);
    const timer = setInterval(sync, 60000);
    return () => {
      clearInterval(timer);
      controller.abort();
      window.removeEventListener("focus", sync);
    };
  }, []);
  if (error) return <p>Workout streak unavailable.</p>;
  if (!dates) return <p>Checking your streak…</p>;
  const days = new Set(dates);
  let current = 0,
    best = 0;
  for (let i = days.has(day()) ? 0 : -1; days.has(day(i)); i--) current++;
  for (const date of days) {
    const base = new Date(date + "T12:00:00");
    if (days.has(day(-1, base))) continue;
    let length = 1;
    while (days.has(day(length, base))) length++;
    best = Math.max(best, length);
  }
  return (
    <section className="pBox">
      <div className="billRow">
        <h3>{current}-day workout streak</h3>
        <span>Personal best · {best} days</span>
      </div>
      <div className="streakWeek">
        {Array.from({ length: 7 }, (_, i) => day(i - 6)).map((d) => (
          <div
            key={d}
            data-done={days.has(d)}
            aria-label={d + (days.has(d) ? " completed" : " no workout")}
          >
            <small>
              {new Date(d + "T12:00:00").toLocaleDateString("en", {
                weekday: "short",
              })}
            </small>
            <strong>{days.has(d) ? "✓" : d.slice(-2)}</strong>
          </div>
        ))}
      </div>
      <div className="billRow">
        <small>
          One day per completed workout date, in your local time. Rest when you
          need it.
        </small>
        {current > 0 && (
          <button
            className="chip"
            onClick={() =>
              share("I reached a " + current + "-day workout streak!")
            }
          >
            Draft streak post
          </button>
        )}
      </div>
    </section>
  );
}
export function Community() {
  const [data, load] = useState<Feed | null>(null),
    [reports, queue] = useState<Report[]>([]),
    [message, tell] = useState(""),
    [busy, wait] = useState(false),
    [reload, refresh] = useState(0),
    [mode, select] = useState("Latest");
  const [text, write] = useState(""),
    [award, choose] = useState(""),
    [flag, report] = useState<number | null>(null),
    [reason, change] = useState("Spam"),
    [pages, turn] = useState<number[]>([]);
  const before = pages.at(-1);
  useEffect(() => {
    choose(new URLSearchParams(location.search).get("badge") || "");
  }, []);
  useEffect(() => {
    const c = new AbortController();
    async function read() {
      const r = await fetch(
        base + "?mode=" + mode + (before ? "&before=" + before : ""),
        { cache: "no-store", signal: c.signal },
      );
      if (!r.ok) throw Error();
      const feed: Feed = await r.json();
      load(feed);
      if (feed.admin) {
        const flags = await fetch(admin, {
          cache: "no-store",
          signal: c.signal,
        });
        if (!flags.ok) throw Error();
        queue(await flags.json());
      }
    }
    read().catch(() => {
      if (!c.signal.aborted) tell("Could not load the feed. Please refresh.");
    });
    return () => c.abort();
  }, [mode, reload, before]);
  async function act(method: string, path: string, body?: object, notice = "") {
    if (busy) return false;
    wait(true);
    tell("");
    try {
      const r = await fetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        tell(
          r.status === 429
            ? "Please wait a minute before posting again."
            : (await r.json()).detail || "Request failed",
        );
        return false;
      }
      report(null);
      tell(notice);
      refresh((n) => n + 1);
      return true;
    } catch {
      tell("Connection unavailable. Please retry.");
      return false;
    } finally {
      wait(false);
    }
  }
  function actions(e: Entry) {
    return e.mine ? (
      <button
        disabled={busy}
        className="entryAction"
        onClick={() => {
          if (
            confirm(
              e.parent
                ? "Delete this comment?"
                : "Delete this post and its comments?",
            )
          )
            void act("DELETE", base + "/" + e.id, undefined, "Deleted");
        }}
      >
        <Trash2 size={14} />
        Delete
      </button>
    ) : (
      <button
        className="entryAction"
        onClick={() => {
          report(flag === e.id ? null : e.id);
          change("Spam");
        }}
      >
        <Flag size={14} />
        Report
      </button>
    );
  }
  function flags(e: Entry) {
    return (
      flag === e.id && (
        <div className="pActions">
          <label>
            Report reason
            <select value={reason} onChange={(ev) => change(ev.target.value)}>
              {["Spam", "Harassment", "Unsafe advice", "Privacy", "Other"].map(
                (r) => (
                  <option key={r}>{r}</option>
                ),
              )}
            </select>
          </label>
          <button
            className="chip"
            disabled={busy}
            onClick={() =>
              act(
                "POST",
                base + "/" + e.id + "/report",
                { reason },
                "Report submitted for review",
              )
            }
          >
            Submit report
          </button>
        </div>
      )
    );
  }
  function author(e: Entry) {
    return (
      <div className="postAuthor">
        <b>{e.author.slice(-2)}</b>
        <div>
          <strong>
            {e.author}
            {e.mine ? " · You" : ""}
          </strong>
          <small>{stamp(e)}</small>
        </div>
      </div>
    );
  }
  return (
    <div className="pulsePage">
      <Streak
        share={(message) => {
          write(text ? text + " " + message : message);
          document
            .querySelector<HTMLTextAreaElement>(".postBox textarea")
            ?.focus();
        }}
      />
      <div className="pRow">
        <div className="eyebrow">Members only · {data?.alias}</div>
        <button
          className="chip"
          onClick={() => {
            tell("");
            refresh((x) => x + 1);
          }}
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
      {message && (
        <p className="feedNotice" role="status">
          {message}
        </p>
      )}
      {data && (
        <>
          {data.admin && (
            <details className="pBox moderation">
              <summary>
                <ShieldCheck size={18} /> Moderation ·{" "}
                {reports.filter((r) => !r.hidden).length} pending
              </summary>
              {!reports.length && <p>No reports or hidden entries.</p>}
              {reports.map((r) => (
                <div className="pLine" key={r.id}>
                  {author(r)}
                  <p>{r.content}</p>
                  <small>
                    {r.parent ? "Comment" : "Post"} ·{" "}
                    {r.hidden ? "Hidden" : r.reasons.join(" · ")}
                  </small>
                  <div className="pActions">
                    {(r.hidden ? ["restore"] : ["hide", "dismiss"]).map(
                      (action) => (
                        <button
                          key={action}
                          disabled={busy}
                          className="chip capitalize"
                          onClick={() =>
                            act(
                              "PUT",
                              admin + "/" + r.id,
                              { action },
                              "Moderation updated",
                            )
                          }
                        >
                          {action}
                        </button>
                      ),
                    )}
                  </div>
                </div>
              ))}
            </details>
          )}
          <div className="socialColumns">
            <div className="socialFeed">
              <form
                className="pBox postBox"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (
                    await act(
                      "POST",
                      base,
                      { content: text.trim(), badge: award || null },
                      "Published to members",
                    )
                  ) {
                    write("");
                    choose("");
                    turn([]);
                    select("Latest");
                    window.history.replaceState(
                      window.history.state,
                      "",
                      location.pathname,
                    );
                  }
                }}
              >
                <h3>Share an update</h3>
                <p>
                  All signed-in members can see your post and member number.
                  Leave out contact details and private measurements.
                </p>
                <textarea
                  required
                  rows={3}
                  aria-label="New post"
                  value={text}
                  onChange={(e) => write(e.target.value)}
                  maxLength={600}
                  placeholder="What did you learn in your last workout?"
                />
                <div className="pRow">
                  <small>{text.length} / 600</small>
                  {data.awards.length > 0 ? (
                    <label>
                      Attach achievement
                      <select
                        value={award}
                        onChange={(e) => choose(e.target.value)}
                      >
                        <option value="">No badge</option>
                        {data.awards.map((a) => (
                          <option key={a}>{a}</option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <Link className="more" href={dashboard(7)}>
                      See milestones ↗
                    </Link>
                  )}
                  <button
                    className="btn"
                    disabled={
                      busy ||
                      !text.trim() ||
                      (!!award && !data.awards.includes(award))
                    }
                  >
                    <Send size={16} />
                    Publish
                  </button>
                </div>
                {award && data.awards.includes(award) && (
                  <span className="postBadge">
                    <Trophy size={18} />
                    {award}
                  </span>
                )}
              </form>
              <div className="pActions">
                {["Latest", "Mine", "Achievements"].map((x) => (
                  <button
                    key={x}
                    aria-pressed={mode === x}
                    className="chip"
                    onClick={() => {
                      select(x);
                      turn([]);
                    }}
                  >
                    {x}
                  </button>
                ))}
              </div>
              {!data.posts.length && (
                <section className="pBox">
                  <h3>No posts here yet</h3>
                  <p>
                    Start a conversation or share a milestone when you’re ready.
                  </p>
                </section>
              )}
              {data.posts.map((e) => (
                <section className="pBox postEntry" key={e.id}>
                  <div className="pRow">
                    {author(e)}
                    {actions(e)}
                  </div>
                  {flags(e)}
                  {e.badge && (
                    <div className="postBadge">
                      <Trophy size={18} />
                      {e.badge}
                    </div>
                  )}
                  <p>{e.content}</p>
                  <div className="pActions">
                    <button
                      className="chip"
                      aria-label={e.liked ? "Unlike post" : "Like post"}
                      aria-pressed={e.liked}
                      disabled={busy}
                      onClick={() =>
                        act(
                          "PUT",
                          base + "/" + e.id + "/like?active=" + !e.liked,
                        )
                      }
                    >
                      <Heart
                        size={15}
                        fill={e.liked ? "currentColor" : "none"}
                      />
                      {e.likes}
                    </button>
                    <span className="entryAction">
                      <MessageCircle size={15} />
                      {e.comments.length} comments
                    </span>
                    {data.admin && (
                      <button
                        className="chip"
                        disabled={busy}
                        onClick={() =>
                          act(
                            "PUT",
                            admin + "/" + e.id,
                            { action: "hide" },
                            "Post hidden",
                          )
                        }
                      >
                        Hide post
                      </button>
                    )}
                  </div>
                  {e.comments.map((c) => (
                    <div className="commentLine" key={c.id}>
                      <div className="pRow">
                        {author(c)}
                        {actions(c)}
                      </div>
                      {flags(c)}
                      <p>{c.content}</p>
                    </div>
                  ))}
                  <form
                    className="commentForm"
                    onSubmit={async (ev) => {
                      ev.preventDefault();
                      const form = ev.currentTarget;
                      const content = String(
                        new FormData(form).get("comment"),
                      ).trim();
                      if (
                        content &&
                        (await act(
                          "POST",
                          base,
                          { content, parent: e.id },
                          "Comment added",
                        ))
                      )
                        form.reset();
                    }}
                  >
                    <input
                      name="comment"
                      required
                      maxLength={600}
                      placeholder="Write a comment"
                      aria-label="Write a comment"
                    />
                    <button className="chip" disabled={busy}>
                      Comment
                    </button>
                  </form>
                </section>
              ))}
              <div className="pActions">
                {!!pages.length && (
                  <button
                    className="chip"
                    onClick={() => turn(pages.slice(0, -1))}
                  >
                    Newer posts
                  </button>
                )}
                {data.more && (
                  <button
                    className="chip"
                    onClick={() => turn([...pages, data.posts.at(-1)!.id])}
                  >
                    Older posts
                  </button>
                )}
              </div>
            </div>
            <div className="socialRail">
              <section className="pBox">
                <h3>Recent replies</h3>
                {!data.activity.length && (
                  <p>Recent community comments appear here.</p>
                )}
                {data.activity.map((c) => (
                  <div key={c.id} className="pLine">
                    <strong>{c.author}</strong>
                    <p>
                      {c.content.slice(0, 110)}
                      {c.content.length > 110 ? "…" : ""}
                    </p>
                    <small>{stamp(c)}</small>
                  </div>
                ))}
              </section>
              <section className="pBox">
                <ShieldCheck />
                <h3>Community guidelines</h3>
                <p>
                  Respect different abilities. Share your own experiences and
                  avoid medical advice. Report harassment, spam or unsafe
                  content for review.
                </p>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
