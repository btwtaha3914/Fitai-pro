"use client";
import Link from "next/link";
import { useState, useRef, useEffect } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Play,
  ChartNoAxesCombined,
  CalendarDays,
  Timer,
  Check,
  Plus,
} from "lucide-react";
import { useLibrary } from "../features/Library";
import { usePaused } from "./Motion";

export function Movement() {
  const { exercises, poster } = useLibrary();
  const clips = [6, 4, 0, 11].filter((i) => exercises[i]?.[7]);
  const [selected, pick] = useState(6);
  const id = clips.includes(selected) ? selected : clips[0];
  const video = useRef<HTMLVideoElement>(null);
  const paused = usePaused();
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || paused) v.pause();
        else if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
          v.play().catch(() => {});
      },
      { threshold: 0.45 },
    );
    observer.observe(v);
    return () => observer.disconnect();
  }, [id, paused]);
  if (id === undefined) return null;
  return (
    <section className="discover duoShow" id="movement">
      <div>
        <div className="eyebrow">Movement studio</div>
        <h2>
          See the rep.
          <br />
          <em>Learn the move.</em>
        </h2>
        <p>
          Pick an exercise to watch it in motion. Pause at any point to study
          the starting position or the return.
        </p>
        <div className="clipList">
          {clips.map((n, i) => (
            <button key={n} aria-pressed={id === n} onClick={() => pick(n)}>
              <small>0{i + 1}</small>
              <strong>{exercises[n][0]}</strong>
              <span>{exercises[n][1]}</span>
              <Play size={16} />
            </button>
          ))}
        </div>
      </div>
      <figure className="clipScreen" key={id}>
        <video
          aria-label={exercises[id][0]}
          ref={video}
          poster={poster(id)}
          src={"/demos/" + exercises[id][7] + ".mp4"}
          controls
          playsInline
          muted
          loop
          preload="none"
        />
        <figcaption>
          <strong>{exercises[id][0]}</strong>
          <span>
            {exercises[id][4]} · {exercises[id][3]}
          </span>
        </figcaption>
      </figure>
    </section>
  );
}
const tour = [
  {
    name: "Plan",
    title: "Make room for training.",
    description:
      "Choose your days, available equipment and session length. The planner builds a week around those choices.",
    icon: CalendarDays,
  },
  {
    name: "Train",
    title: "Take it one set at a time.",
    description:
      "Watch each exercise, log the reps you finish and use a voice countdown between sets.",
    icon: Timer,
  },
  {
    name: "Review",
    title: "See what changed.",
    description:
      "Compare sessions, sets and training time with the previous week. Ask the AI coach about your next steps.",
    icon: ChartNoAxesCombined,
  },
];
export function Tour() {
  const [tab, select] = useState(0);
  return (
    <section id="tour" className="discover tourBox">
      <div className="eyebrow">Member preview</div>
      <h2>
        One week <em>with FitAI.</em>
      </h2>
      <div className="tourButtons">
        {tour.map(({ name, icon: Icon }, i) => (
          <button key={name} onClick={() => select(i)} aria-pressed={tab === i}>
            <Icon size={18} />
            {name}
          </button>
        ))}
      </div>
      <div key={tab} className="tourStage">
        <div className="tourArt">
          <div className="tourMeta">
            <span>
              {["Training week", "Upper body", "Weekly activity"][tab]}
            </span>
            <small>Example</small>
          </div>
          {tab === 0 ? (
            <div className="tourDays">
              {[
                "Upper body",
                "Rest",
                "Lower body",
                "Rest",
                "Full body",
                "Rest",
                "Rest",
              ].map((x, i) => (
                <div key={i} className={x === "Rest" ? "" : "active"}>
                  <small>{"MTWTFSS"[i]}</small>
                  <b>{i + 1}</b>
                  <i />
                </div>
              ))}
            </div>
          ) : tab === 1 ? (
            <div className="repCircle">
              <b>00:45</b>
              <small>Rest timer</small>
            </div>
          ) : (
            <div className="tourBars">
              {[24, 39, 26, 65, 50, 81, 70, 95].map((v, i) => (
                <i
                  key={i}
                  style={{ height: v + "%", animationDelay: i * 0.065 + "s" }}
                />
              ))}
            </div>
          )}
          <strong>
            <Check size={17} />
            {
              [
                "3 sessions · 4 recovery days",
                "Push-up · 2 of 3 sets complete",
                "120 min · 15 min more than last week",
              ][tab]
            }
          </strong>
        </div>
        <div>
          <h3>{tour[tab].title}</h3>
          <p>{tour[tab].description}</p>
          <Link href="/register" className="more">
            Create your account <ArrowRight size={18} />
          </Link>
        </div>
      </div>
    </section>
  );
}
export function Questions() {
  return (
    <>
      <section className="discover duoShow questions" id="questions">
        <div>
          <div className="eyebrow">Before you start</div>
          <h2>
            Common
            <br />
            <em>questions.</em>
          </h2>
        </div>
        <div>
          {[
            [
              "What can I explore without an account?",
              "Browse exercise demonstrations, select muscles on the male and female maps, and use the plate calculator.",
            ],
            [
              "What changes when I sign in?",
              "Your private dashboard includes the interactive 3D model, guided instructor, AI coach, workout calendar, live training, activity history and nutrition log.",
            ],
            [
              "Can I use FitAI at home?",
              "Yes. Filter the library by Bodyweight or the equipment you have. In your account, set Home as your training environment.",
            ],
            [
              "Does the instructor use my camera?",
              "No. Demonstrations show the movement and explain common mistakes. FitAI does not record or assess your form.",
            ],
            [
              "How does the coach use my activity?",
              "The coach uses your training preferences, current workout and logged sessions to suggest exercises and summarize progress. You choose which changes to apply.",
            ],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus size={18} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <section className="startBand">
        <div className="eyebrow">Ready to train?</div>
        <h2>
          Build your <em>first week.</em>
        </h2>
        <div className="actions">
          <Link className="btn" href="/register">
            Get started <ArrowRight size={18} />
          </Link>
          <Link href="/login" className="more">
            Member login <ArrowUpRight size={17} />
          </Link>
        </div>
      </section>
    </>
  );
}
export function SiteFooter() {
  return (
    <footer className="siteEnd">
      <div className="wrap">
        <div className="endCols">
          <div>
            <Link href="/">
              <img className="logo" src="/fitai.svg" alt="FitAI Pro" />
            </Link>
            <p>Exercise education and training tools for home and gym.</p>
          </div>
          <div>
            <b>Discover</b>
            <Link href="/#movement">Movement studio</Link>
            <Link href="/#tour">Member preview</Link>
            <Link href="/#questions">Common questions</Link>
          </div>
          <div>
            <b>Training guides</b>
            <Link href="/resources#plates">Plate calculator</Link>
            <Link href="/resources#training-log">Keeping a log</Link>
            <Link href="/resources#reading-plans">Sets and reps</Link>
            <Link href="/resources#meal-planning">Meal planning</Link>
          </div>
          <div>
            <b>Membership</b>
            <Link href="/#plans">Compare plans</Link>
            <Link href="/login">Member login</Link>
            <a href="#top">Back to top ↑</a>
          </div>
        </div>
        <div className="endNote">
          <span>© {new Date().getFullYear()} FitAI Pro</span>
          <span>
            For fitness education. Seek qualified advice for individual health
            concerns.
          </span>
        </div>
      </div>
    </footer>
  );
}
