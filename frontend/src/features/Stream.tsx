"use client";
import { useLibrary } from "./Library";
import { useState } from "react";
import review from "../lib/check-variation.json";
import { stream, exercises } from "../lib/data";
import { ExternalLink } from "lucide-react";
export function Stream({ id }: { id: number }) {
  const { stream, exercises, index, phase } = useLibrary();
  const item = index.get(id);
  const [standard, switchPlayer] = useState(false);
  const [related, showRelated] = useState(false);
  if ((item?.animation ?? id === 866) && !related)
    return (
      <div className="stream">
        <video
          style={{ width: "100%", height: "auto", objectFit: "contain" }}
          aria-label="Spinal stretch · animated illustration"
          playsInline
          controls
          muted
          loop
          preload="metadata"
          poster="/spinal-stretch.jpg"
          src="/spinal-stretch.webm"
        />
        <small>
          FitAI · Animated illustration of the catalog sequence · No instructor
          review
        </small>
        <button
          className="more"
          type="button"
          onClick={() => showRelated(true)}
        >
          See related instructor video
        </button>
      </div>
    );
  const source = stream(id);
  if (!source) return <small>Video unavailable</small>;
  const [code, title, channel] = source;
  return (
    <div className="stream">
      {item?.animation && (
        <button
          type="button"
          className="more"
          onClick={() => showRelated(false)}
        >
          Back to animation
        </button>
      )}
      {item?.note && <small>{item.note}</small>}
      {phase !== "ready" && review.includes(id) && (
        <small>Related tutorial</small>
      )}
      <iframe
        key={code + String(standard)}
        src={
          (standard
            ? "https://www.youtube.com/embed/"
            : "https://www.youtube-nocookie.com/embed/") + code
        }
        title={exercises[id][0] + " · " + title}
        referrerPolicy="strict-origin-when-cross-origin"
        allow="encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
      />
      <small>
        {title} · {channel}
      </small>
      <button
        type="button"
        className="more mb-4 text-left"
        onClick={() => switchPlayer(!standard)}
      >
        {standard
          ? "Use privacy-enhanced player"
          : "Playback issue? Try the standard YouTube player"}
      </button>
      <a
        className="more"
        target="_blank"
        rel="noopener noreferrer"
        href={"https://www.youtube.com/watch?v=" + code}
      >
        Watch on YouTube <ExternalLink size={15} />
      </a>
    </div>
  );
}
