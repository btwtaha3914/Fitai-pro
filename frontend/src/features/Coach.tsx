"use client";
import { useMembership, Locked } from "./Membership";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Mic, Send, Volume2, Square, AudioLines, Trash2 } from "lucide-react";
import { useWorkout, type Move } from "./Workout";
import { useLibrary } from "./Library";
import { dashboard } from "../lib/data";
import { day } from "./Planner";
import FormTrainer, { focusFor } from "./FormTrainer";
import { Demo } from "./Demo";
type Message = {
  question: string;
  text: string;
  ids: number[];
  topic: string;
  intent: string;
  moves?: Move[];
  swap?: number;
  shift?: string[];
  stats?: number[];
};
type Speech = {
  start: () => void;
  stop: () => void;
  abort: () => void;
  lang: string;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onend: () => void;
  onerror: () => void;
};
const prompts = [
  "Training history",
  "Exercise ideas",
  "Build a workout plan",
  "Adjust my schedule",
  "Explain chest anatomy",
  "Meal ideas",
  "Recovery tips",
];
const url = "/api/v1/coach";
function plainLanguage(text:string){
 return text.replace(/\bscapulae\b/gi,"shoulder blades")
 .replace(/\bscapula\b/gi,"shoulder blade")
 .replace(/\bgrasp\b/gi,"hold")
 .replace(/\btorso\b/gi,"upper body")
 .replace(/\bexhale\b/gi,"breathe out")
 .replace(/\binhale\b/gi,"breathe in")
 .replace(/\bquadriceps\b/gi,"front thigh muscles")
 .replace(/\bhamstrings\b/gi,"muscles at the back of your thighs")
 .replace(/\bpronated grip\b/gi,"overhand grip")
 .replace(/\bsupinated grip\b/gi,"underhand grip")
 .replace(/\breps\b/gi,"repetitions")
 .replace(/\b(\d+) × (\d+) repetitions\b/g,"$1 sets of $2 repetitions")
}
export function Coach() {
  const [simple,setSimple]=useState(true)
  const explain=(s:string)=>simple?plainLanguage(s):s
  const [lesson, requestLesson] = useState({ text: "", id: 0 });
  const { can, show: compare, refresh } = useMembership();
  const { account, plan, history, ready, save, status } = useWorkout();
  const { exercises, move, poster, timed } = useLibrary();
  const [items, set] = useState<Message[]>([]),
    [text, type] = useState(""),
    [busy, wait] = useState(true),
    [error, warn] = useState(""),
    [model, mode] = useState(""),
    [listening, listen] = useState(false),
    [auto, voice] = useState(false),
    [reading, read] = useState(false),
    [demo, show] = useState<number | null>(null),
    [notice, tell] = useState("");
  const mic = useRef<Speech | null>(null),
    chat = useRef<HTMLDivElement>(null),
    popup = useRef<HTMLDialogElement>(null);
  const key = "fitai-guest-chat";
  useEffect(() => {
    if (!ready) return;
    const c = new AbortController();
    fetch(url, { cache: "no-store", signal: c.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (c.signal.aborted) return;
        mode(data.model);
        set(
          data.account
            ? data.messages
            : JSON.parse(sessionStorage.getItem(key) || "[]"),
        );
      })
      .catch(() => {
        if (!c.signal.aborted)
          warn("Chat history unavailable. Retry your question.");
      })
      .finally(() => {
        if (!c.signal.aborted) wait(false);
      });
    return () => {
      c.abort();
      mic.current?.abort();
      window.speechSynthesis?.cancel();
    };
  }, [ready]);
  useEffect(() => {
    if (chat.current) chat.current.scrollTop = chat.current.scrollHeight;
  }, [items, busy]);
  function speak(s: string) {
    if (!can("voice")) return compare();
    if (!window.speechSynthesis) {
      warn("Read aloud is unavailable in this browser.");
      return;
    }
    speechSynthesis.cancel();
    const line = new SpeechSynthesisUtterance(explain(s));
    line.onend = line.onerror = () => read(false);
    line.onstart = () => read(true);
    speechSynthesis.speak(line);
  }
  function dictate() {
    if (!can("voice")) return compare();
    if (listening) {
      mic.current?.stop();
      return;
    }
    const w = window as Window & {
      SpeechRecognition?: new () => Speech;
      webkitSpeechRecognition?: new () => Speech;
    };
    const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Recognition) {
      warn(
        "Dictation is unavailable here. Use your keyboard or device dictation.",
      );
      return;
    }
    warn("");
    window.speechSynthesis?.cancel();
    const rec = new Recognition();
    mic.current = rec;
    rec.lang = "en-US";
    rec.onresult = (e) =>
      type((t) => (t + " " + e.results[0][0].transcript).trim().slice(0, 600));
    rec.onerror = () => {
      listen(false);
      warn("Couldn’t hear you. Check microphone access or type a message.");
    };
    rec.onend = () => listen(false);
    try {
      rec.start();
      listen(true);
    } catch {
      rec.onerror();
    }
  }
  async function submit(input: string, clear = false) {
    const question = input.trim();
    if (busy || listening || (!question && !clear)) return;
    if (!clear && focusFor(question))
      requestLesson({ text: question, id: Date.now() });
    wait(true);
    warn("");
    tell("");
    window.speechSynthesis?.cancel();
    const stats = [0, 0, 0, 0, 0, 0];
    for (const h of history) {
      const d = day(0, new Date(h.finished));
      if (d < day(-13)) continue;
      const n = d >= day(-6) ? 0 : 3;
      stats[n]++;
      stats[n + 1] += h.seconds;
      stats[n + 2] += h.plan.moves.reduce((a, m) => a + m.sets, 0);
    }
    const last = items.at(-1);
    try {
      const r = await fetch(url, {
        method: clear ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(25000),
        body: clear
          ? undefined
          : JSON.stringify({
              text: question,
              today: day(),
              topic: last?.topic,
              previous: last?.ids[0],
              guest_ids: plan.moves.slice(0, 30).map((m) => m.id),
              guest_stats: stats,
            }),
      });
      if (r.status === 429 || r.status === 403) {
        warn((await r.json()).detail || "Request limit reached.");
        refresh();
        return;
      }
      if (!r.ok) throw Error();
      const item = await r.json();
      refresh();
      const updated = clear ? [] : [...items, item].slice(-20);
      set(updated);
      type("");
      if (!account) sessionStorage.setItem(key, JSON.stringify(updated));
      if (auto && !clear) speak(item.text);
    } catch {
      warn("The coach couldn’t finish that request. Please try again.");
      type(question);
    } finally {
      wait(false);
    }
  }
  const count = history.filter(
    (h) => day(0, new Date(h.finished)) >= day(-6),
  ).length;
  return (
    <section className="coachPane">
      <header>
        <div className="soundOrb">
          <AudioLines />
        </div>
        <div>
          <small>
            {model || "Connecting"} ·{" "}
            {account ? "Account history" : "Guest · this tab"}
          </small>
          <h2>Your fitness coach</h2>
        </div>
        <div className="coachTools">
          <button
            className="chip"
            aria-pressed={auto}
            onClick={() => {
              if (!can("voice")) return compare();
              voice(!auto);
              if (auto) {
                window.speechSynthesis?.cancel();
                read(false);
              }
            }}
          >
            <Volume2 size={16} /> Read aloud{" "}
            {!can("voice") ? "· Locked" : auto ? "on" : "off"}
          </button>
          <button
            aria-label="Clear conversation"
            disabled={busy || !items.length}
            onClick={() => {
              if (confirm("Clear this conversation?")) void submit("", true);
            }}
          >
            <Trash2 size={18} />
          </button>
        </div>
      </header>
      <section className="easyCoach" aria-label="Quick workout">
        <strong>What do you want to train today?</strong>
        <p>
          Pick one to see four exercises. Open each exercise to watch it and
          hear what to do.
        </p>
        <div className="pActions">
          {[
            "Full body",
            "Chest",
            "Back",
            "Legs",
            "Arms",
            "Shoulders",
            "Core",
            "Home",
          ].map((part) => (
            <button
              className="chip"
              key={part}
              onClick={() =>
                requestLesson({
                  text: "Today I want to train " + part,
                  id: Date.now(),
                })
              }
            >
              {part === "Home" ? "At home" : part}
            </button>
          ))}
        </div>
      </section>
      <label className="chip" style={{alignSelf:"flex-start",margin:"6px 16px"}}><input type="checkbox" checked={simple} onChange={e=>{window.speechSynthesis?.cancel();read(false);setSimple(e.target.checked)}}/> Plain English replies</label><FormTrainer request={lesson} />
      <div className="coachBody">
        <div className="thread" ref={chat} role="log" aria-label="Conversation">
          {!items.length && !busy && (
            <div className="greeting">
              <small>Last 7 days · {count} sessions</small>
              <h3>Ask me a question</h3>
              <p>
                {plan.moves.length
                  ? "Ask about a movement in " +
                    plan.name +
                    ", or ask for an easier exercise."
                  : "Start with a goal, a muscle or a piece of equipment."}
              </p>
            </div>
          )}
          {items.map((m, i) => (
            <div className="exchange" key={i}>
              <p className="ask">{m.question}</p>
              <div className="answer">
                <small>FitAI · {m.intent}</small>
                <p>{explain(m.text)}</p>
                {m.stats &&
                  [0, 3].map((n) => (
                    <div className="coachStat" key={n}>
                      {n ? "Previous" : "Last"} 7 days · {m.stats![n + 2]} sets
                      <meter
                        min={0}
                        max={Math.max(1, m.stats![2], m.stats![5])}
                        value={m.stats![n + 2]}
                      />
                    </div>
                  ))}
                {m.ids.map(
                  (id) =>
                    exercises[id] && (
                      <div className="coachMove" key={id}>
                        <button
                          onClick={() => {
                            show(id);
                            popup.current?.showModal();
                          }}
                        >
                          <img src={poster(id)} alt="" />
                          <span>
                            {exercises[id][0]}
                            <small>
                              {exercises[id][4]} ·{" "}
                              {m.moves
                                ? m.moves.find((x) => x.id === id)?.sets +
                                  " × " +
                                  move(id).reps +
                                  (timed(id) ? "s" : " reps")
                                : "View demo"}
                            </small>
                          </span>
                        </button>
                        {!m.moves && !plan.moves.some((x) => x.id === id) && (
                          <button
                            className="chip"
                            onClick={() => {
                              const swap = plan.moves.some(
                                (x) => x.id === m.swap,
                              );
                              save({
                                ...plan,
                                moves: swap
                                  ? plan.moves.map((x) =>
                                      x.id === m.swap ? move(id) : x,
                                    )
                                  : [...plan.moves, move(id)],
                              });
                              tell("Updated " + plan.name);
                            }}
                          >
                            {plan.moves.some((x) => x.id === m.swap)
                              ? "Swap"
                              : "Add"}
                          </button>
                        )}
                      </div>
                    ),
                )}
                <div className="coachLinks">
                  {m.moves && m.moves.every((x) => exercises[x.id]) && (
                    <Link
                      className="chip"
                      href={dashboard(2)}
                      onClick={(e) => {
                        if (
                          plan.moves.length &&
                          !confirm(
                            "Replace the current editor workout? Saved copies stay unchanged.",
                          )
                        ) {
                          e.preventDefault();
                          return;
                        }
                        save({
                          ...plan,
                          date: undefined,
                          name: "Coach session",
                          moves: m.moves!,
                        });
                      }}
                    >
                      Load into planner
                    </Link>
                  )}
                  {m.shift &&
                    plan.calendar?.some((r) => r.date === m.shift![0]) &&
                    !plan.calendar.some((r) => r.date === m.shift![1]) && (
                      <button
                        className="chip"
                        onClick={() => {
                          save({
                            ...plan,
                            calendar: plan.calendar?.map((r) =>
                              r.date === m.shift![0]
                                ? { ...r, date: m.shift![1] }
                                : r,
                            ),
                          });
                          tell("Calendar updated");
                        }}
                      >
                        Move to {m.shift[1]}
                      </button>
                    )}
                  {(m.intent === "meal" || m.intent === "nutrition") && (
                    <Link href={dashboard(6)}>Open nutrition</Link>
                  )}
                  {m.intent === "schedule" && (
                    <Link href={dashboard(2)}>Open calendar</Link>
                  )}
                  {m.intent === "anatomy" && (
                    <Link href={dashboard(5)}>Explore in 3D</Link>
                  )}
                  {m.intent === "progress" && (
                    <Link href={dashboard(7)}>Open progress</Link>
                  )}
                  <button
                    className="chip"
                    onClick={() => {
                      if (reading) {
                        window.speechSynthesis?.cancel();
                        read(false);
                      } else speak(m.text);
                    }}
                  >
                    {reading ? "Stop audio" : "Read aloud"}
                  </button>
                </div>
              </div>
            </div>
          ))}
          {busy && <p className="thinking">Working…</p>}
        </div>
        <div className="suggestions">
          {prompts.map((x) => (
            <button
              className="chip"
              disabled={busy || listening}
              key={x}
              onClick={() => submit(x)}
            >
              {x}
            </button>
          ))}
        </div>
        {(error || notice) && (
          <p role="status">{error || notice + " · " + status}</p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(text);
          }}
        >
          <button
            type="button"
            aria-label={listening ? "Stop listening" : "Dictate question"}
            aria-pressed={listening}
            disabled={busy}
            onClick={dictate}
          >
            {listening ? <Square /> : <Mic />}
          </button>
          <input
            aria-label="Message the coach"
            maxLength={600}
            value={text}
            onChange={(e) => type(e.target.value)}
            placeholder={listening ? "Listening…" : "How do I do a squat?"}
          />
          <button
            aria-label="Send question"
            disabled={busy || listening || !text.trim()}
          >
            <Send />
          </button>
        </form>
        <small>
          Voice input may use your browser’s speech service. Review before
          sending. General fitness education only.
        </small>
      </div>
      <dialog
        className="instructorDialog"
        ref={popup}
        onClose={() => show(null)}
      >
        <button className="chip" onClick={() => popup.current?.close()}>
          Close
        </button>
        {demo !== null && <Demo key={demo} id={demo} />}
      </dialog>
    </section>
  );
}
