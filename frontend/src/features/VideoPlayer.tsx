"use client";
import { useEffect, useRef, useState } from "react";
import { useMembership } from "./Membership";
import { useLibrary } from "./Library";
import { Stream } from "./Stream";

export type Clip = {
  key: string;
  title: string;
  creator: string;
  rights: string;
  kind: string;
  tier: string;
  status: string;
  review: string;
  preferred: boolean;
  source: string;
  code: string;
  cues: { start: number; end: number; text: string }[];
  thumb: number;
  notes: string;
  locked?: boolean;
};
const root = "/api/v1/videos/";
export function Player({
  id,
  c,
  staff = false,
  revision = 0,
}: {
  id: number;
  c: Clip;
  staff?: boolean;
  revision?: number;
}) {
  const frame = useRef<HTMLIFrameElement>(null),
    video = useRef<HTMLVideoElement>(null);
  const [speed, rate] = useState(1);
  const [standard, toggle] = useState(false),
    [problem, warn] = useState(""),
    [time, seek] = useState(0),
    [captions, cc] = useState(true);
  const logged = useRef(new Set<string>());
  const url = root + id + "/" + c.key;
  const origin = standard
    ? "https://www.youtube.com"
    : "https://www.youtube-nocookie.com";
  const { poster } = useLibrary();
  function event(kind: string) {
    if (staff || logged.current.has(kind)) return;
    logged.current.add(kind);
    void fetch(url + "/event?kind=" + kind, {
      method: "POST",
      keepalive: true,
    }).catch(() => {});
  }
  function failure() {
    event("errors");
    warn("Playback issue recorded. Try another demonstration.");
  }
  function jump(n: number) {
    if (video.current) video.current.currentTime = n;
    frame.current?.contentWindow?.postMessage(
      JSON.stringify({ event: "command", func: "seekTo", args: [n, true] }),
      origin,
    );
  }
  useEffect(() => {
    if (c.source !== "YouTube") return;
    function message(e: MessageEvent) {
      if (e.origin !== origin || e.source !== frame.current?.contentWindow)
        return;
      try {
        const x = JSON.parse(e.data);
        if (x.event === "onError") failure();
        const state =
          x.event === "onStateChange" ? x.info : x.info?.playerState;
        if (state === 1) event("plays");
        if (state === 0) event("ends");
        if (typeof x.info?.currentTime === "number") seek(x.info.currentTime);
      } catch {}
    }
    window.addEventListener("message", message);
    return () => window.removeEventListener("message", message);
  }, [origin]);
  const active = c.cues.find((x) => x.start <= time && x.end > time);
  const src =
    c.source === "Upload"
      ? url + "/file?revision=" + revision + (staff ? "&manage=true" : "")
      : c.source === "Animation"
        ? "/spinal-stretch.webm"
        : "/demos/" + c.code + ".mp4";
  return (
    <div className="clipView">
      {c.source === "YouTube" ? (
        <div className="stream">
          <iframe
            ref={frame}
            title={c.title}
            allow="encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            src={origin + "/embed/" + c.code + "?enablejsapi=1&playsinline=1"}
            onLoad={() => {
              const send = (data: object) =>
                frame.current?.contentWindow?.postMessage(
                  JSON.stringify(data),
                  origin,
                );
              send({ event: "listening", id: c.key });
              for (const name of ["onStateChange", "onError"])
                send({
                  event: "command",
                  func: "addEventListener",
                  args: [name],
                });
            }}
          />
          <button
            type="button"
            className="more"
            onClick={() => {
              toggle(!standard);
              warn("");
            }}
          >
            {standard
              ? "Use privacy-enhanced player"
              : "Playback issue? Try the standard YouTube player"}
          </button>
        </div>
      ) : (
        <video
          ref={video}
          src={src}
          aria-label={c.title + " demonstration"}
          muted
          controls
          playsInline
          preload="metadata"
          poster={
            c.thumb || c.source === "Upload"
              ? url +
                "/poster?revision=" +
                revision +
                (staff ? "&manage=true" : "")
              : poster(id)
          }
          onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
          onPlay={() => event("plays")}
          onEnded={() => event("ends")}
          onError={failure}
        />
      )}
      {captions && active && <div className="clipCaption">{active.text}</div>}
      <small>
        {c.title} · {c.creator}
      </small>
      {c.notes && <small>{c.notes}</small>}
      {c.review === "Needs review" || c.review === "Related" ? (
        <small>Related demonstration · exact technique unverified</small>
      ) : null}
      <div className="viewTools">
        {c.source !== "YouTube" &&
          [0.25, 0.5, 0.75, 1].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={speed === n}
              onClick={() => {
                if (video.current) video.current.playbackRate = n;
                rate(n);
              }}
            >
              {n}×
            </button>
          ))}
        {c.cues.length > 0 && (
          <button
            type="button"
            aria-pressed={captions}
            onClick={() => cc(!captions)}
          >
            CC
          </button>
        )}
        {c.cues.map((x, i) => (
          <button type="button" key={i} onClick={() => jump(x.start)}>
            {Math.floor(x.start / 60)}:
            {String(Math.floor(x.start % 60)).padStart(2, "0")}{" "}
            {x.text.slice(0, 24)}
          </button>
        ))}
        {!staff && !problem && (
          <button type="button" onClick={failure}>
            Report playback issue
          </button>
        )}
      </div>
      {problem && (
        <small role="status">{staff ? "Playback failed" : problem}</small>
      )}
    </div>
  );
}

export function VideoChoices({
  id,
  preview,
}: {
  id: number;
  preview?: string;
}) {
  const { rules, show, tier } = useMembership();
  const [data, set] = useState<{ revision: number; clips: Clip[] }>(),
    [selected, choose] = useState(""),
    [failed, fail] = useState(false);
  const { exercises, poster } = useLibrary();
  const access = rules?.features.includes("videos");
  useEffect(() => {
    const controller = new AbortController();
    set(undefined);
    choose("");
    fail(false);
    fetch(root + id + (preview ? "?preview=" + preview : ""), {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((r) => {
        if (r.status === 404) return { revision: 0, clips: [] };
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((d) => {
        if (!controller.signal.aborted) set(d);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [id, preview, access, tier]);
  if (failed && !preview && !exercises[id]?.length)
    return <small>Video unavailable</small>;
  if (failed && !preview)
    return exercises[id]?.[7] ? (
      <video
        controls
        playsInline
        muted
        loop
        poster={poster(id)}
        src={"/demos/" + exercises[id][7] + ".mp4"}
      />
    ) : (
      <Stream id={id} />
    );
  if (!data)
    return (
      <small>{failed ? "Preview unavailable" : "Loading demonstration…"}</small>
    );
  const c = data.clips.find((x) => x.key === selected) || data.clips[0];
  if (!c) return <small>No video published</small>;
  return (
    <div className="clipChoices">
      {data.clips.length > 1 && (
        <div className="viewTools">
          {data.clips.map((x) => (
            <button
              type="button"
              key={x.key}
              aria-pressed={c.key === x.key}
              onClick={() => choose(x.key)}
              title={x.title}
            >
              {x.kind} {x.tier !== "Basic" && x.tier} {x.locked ? "🔒" : ""}
            </button>
          ))}
        </div>
      )}
      {c.locked ? (
        <div className="clipLock">
          <strong>{c.title}</strong>
          <small>{c.tier} video · Access required</small>
          {!preview &&
            (rules ? (
              <button type="button" className="chip" onClick={show}>
                Compare plans
              </button>
            ) : (
              <a href="/login">Sign in to check access</a>
            ))}
        </div>
      ) : (
        <Player
          key={c.key}
          id={id}
          c={c}
          revision={data.revision}
          staff={!!preview}
        />
      )}
    </div>
  );
}
