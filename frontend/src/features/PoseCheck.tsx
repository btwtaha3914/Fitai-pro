"use client";
import { useEffect, useRef, useState } from "react";
import type { PoseLandmarker } from "@mediapipe/tasks-vision";

export default function PoseCheck({
  practice,
}: {
  practice: (group: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    engine = useRef<PoseLandmarker | null>(null),
    session = useRef(0),
    stream = useRef<MediaStream | null>(null);
  const [note, say] = useState(""),
    [live, setLive] = useState(false),
    [seen, show] = useState(false);
  function stop() {
    session.current++;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    engine.current?.close();
    engine.current = null;
    if (video.current) video.current.srcObject = null;
    const c = canvas.current;
    if (c) c.width = 1;
  }
  useEffect(() => {
    const hide = () => {
      if (document.hidden) {
        stop();
        setLive(false);
        show(false);
        say("");
      }
    };
    const release = () => {
      stop();
      setLive(false);
      show(false);
      say("");
    };
    window.addEventListener("fitai:stopcamera", release);
    document.addEventListener("visibilitychange", hide);
    return () => {
      stop();
      window.removeEventListener("fitai:stopcamera", release);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  async function start(file?: File) {
    window.dispatchEvent(new Event("fitai:stopcamera"));
    stop();
    show(false);
    setLive(false);
    const token = session.current;
    say("Preparing the private pose check…");
    let image: ImageBitmap | undefined;
    try {
      if (file) {
        if (
          file.size > 10000000 ||
          !["image/jpeg", "image/png", "image/webp"].includes(file.type)
        )
          throw Error();
        image = await createImageBitmap(file);
      } else {
        const media = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 } },
          audio: false,
        });
        if (token !== session.current) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = media;
        setLive(true);
        video.current!.srcObject = media;
        await video.current!.play();
      }
      if (token !== session.current) return;
      const { FilesetResolver, PoseLandmarker } =
        await import("@mediapipe/tasks-vision");
      const model = await PoseLandmarker.createFromOptions(
        await FilesetResolver.forVisionTasks("/pose"),
        {
          baseOptions: { modelAssetPath: "/pose/pose.task" },
          runningMode: "IMAGE",
          numPoses: 1,
        },
      );
      if (token !== session.current) {
        model.close();
        return;
      }
      engine.current = model;
      function frame() {
        if (token !== session.current) return;
        try {
          const src = image || video.current!,
            c = canvas.current!,
            ctx = c.getContext("2d")!;
          const w = image?.width || video.current!.videoWidth,
            h = image?.height || video.current!.videoHeight;
          c.width = Math.min(700, w);
          c.height = Math.round((c.width * h) / w);
          ctx.drawImage(src, 0, 0, c.width, c.height);
          show(true);
          const result = model.detect(c);
          const p = result.landmarks[0];
          result.close();
          const leg = [
            [23, 25, 27],
            [24, 26, 28],
          ].find((ids) =>
            ids.every(
              (i) =>
                p?.[i]?.visibility > 0.65 &&
                p[i].x > 0 &&
                p[i].x < 1 &&
                p[i].y > 0 &&
                p[i].y < 1,
            ),
          );
          if (!leg)
            say("Move back so your hip, knee and ankle are all visible.");
          else {
            const [a, b, d] = leg.map((i) => [
              p[i].x * c.width,
              p[i].y * c.height,
            ]);
            const angle = (v: number[]) => Math.atan2(v[1] - b[1], v[0] - b[0]);
            const n = Math.round(
              (Math.acos(Math.cos(angle(a) - angle(d))) * 180) / Math.PI,
            );
            ctx.strokeStyle = "#ff812b";
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.moveTo(a[0], a[1]);
            ctx.lineTo(b[0], b[1]);
            ctx.lineTo(d[0], d[1]);
            ctx.stroke();
            for (const [x, y] of [a, b, d]) {
              ctx.beginPath();
              ctx.arc(x, y, 7, 0, Math.PI * 2);
              ctx.fillStyle = "white";
              ctx.fill();
            }
            say(
              "Estimated knee angle " +
                n +
                "°. " +
                (n < 145
                  ? "Bent-knee frame. Review squat control and stable feet."
                  : "Straighter-leg frame. Review the hip hinge and keep your knees soft."),
            );
          }
          if (!image) setTimeout(frame, 350);
        } catch {
          stop();
          setLive(false);
          show(false);
          say("Could not read the frame. Try another photo.");
        }
      }
      frame();
    } catch {
      if (token === session.current) {
        stop();
        setLive(false);
        say(
          "Camera or image unavailable. Allow camera access or try a JPEG, PNG or WebP under 10 MB.",
        );
      }
    } finally {
      image?.close();
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (!e.currentTarget.open) {
          stop();
          show(false);
          setLive(false);
          say("");
        }
      }}
    >
      <summary>Optional · Camera or photo form check</summary>
      <p>
        Stand sideways with your whole leg visible. Use a comfortable stance
        without weights. Only the visible knee angle is estimated. Perspective
        changes the reading. This does not measure body fat or diagnose movement
        problems.
      </p>
      <p>Images stay in this tab. No uploads or recordings.</p>
      <div className="billActions">
        <button className="chip" disabled={live} onClick={() => start()}>
          Start camera
        </button>
        <label>
          Choose photo
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) start(f);
              e.target.value = "";
            }}
          />
        </label>
        <button
          className="chip"
          onClick={() => {
            stop();
            say("");
            show(false);
            setLive(false);
          }}
        >
          Stop & clear
        </button>
      </div>
      <video hidden muted playsInline ref={video} />
      <canvas
        hidden={!seen}
        ref={canvas}
        style={{ maxHeight: 380, maxWidth: "100%" }}
      />
      <p role={live ? undefined : "status"}>{note}</p>
      {note.startsWith("Estimated") && (
        <button
          className="chip"
          onClick={() => {
            practice(note.includes("Bent-knee") ? "Legs" : "Hinge");
            stop();
            show(false);
            setLive(false);
            say("");
          }}
        >
          Use this technique focus
        </button>
      )}
    </details>
  );
}
