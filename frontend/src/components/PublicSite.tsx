"use client";
import Pricing from "./Pricing";
import { Movement, Tour, Questions, SiteFooter } from "./Discover";
import { modules } from "../lib/data";
import { Security } from "../features/Security";
import { Explorer, Toolkit } from "../features/Explorer";
import { Telemetry, Rail } from "./Performance";
import { usePaused } from "./Motion";
import Link from "next/link";
import { useState, useEffect } from "react";
import { ArrowRight, ArrowLeft, Menu, X, Dumbbell } from "lucide-react";
import { motion, MotionConfig } from "framer-motion";
import { pages, path, slides, dashboard } from "../lib/data";
import { Catalog, Anatomy } from "../features/Catalog";
export function Logo() {
  return (
    <Link href="/">
      <img className="logo" src="/fitai.svg" alt="FitAI Pro" />
    </Link>
  );
}
function Hero() {
  const [i, set] = useState(0);
  const paused = usePaused();
  const [focused, focus] = useState(false);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let timer: number;
    function schedule() {
      clearTimeout(timer);
      if (!media.matches && !paused && !focused && !document.hidden)
        timer = window.setTimeout(() => set((i + 1) % slides.length), 8000);
    }
    schedule();
    document.addEventListener("visibilitychange", schedule);
    media.addEventListener("change", schedule);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
      media.removeEventListener("change", schedule);
    };
  }, [i, paused, focused]);
  const [first, second, description, image, label, url] = slides[i];
  return (
    <section
      className="hero"
      onFocus={(e) => focus(e.target.matches(":focus-visible"))}
      onBlur={() => focus(false)}
    >
      <img
        key={image}

        alt=""
        src={"/" + image + ".webp"}
      />
      <div className="wrap relative">
        <Telemetry key={image + "-stats"} />
        <div className="eyebrow">AI-powered fitness</div>
        <motion.div
          aria-live={paused || focused ? "polite" : "off"}
          key={first}
          initial={false}
          animate={{ x: 0 }}
        >
          <h1>
            {first}
            <br />
            <em>{second}</em>
          </h1>
          <p>{description}</p>
        </motion.div>
        <div className="actions">
          <Link className="btn" href={url}>
            {label}
            <ArrowRight />
          </Link>
          <Link
            className="btn outlineBtn"
            href={i === 1 ? "/anatomy" : "/exercises"}
          >
            <Dumbbell size={19} />
            {i === 1 ? "Explore anatomy" : "Explore exercises"}
          </Link>
        </div>
        <div className="controls">
          <b>0{i + 1}</b>
          <div className="tracks">
            {slides.map((x, n) => (
              <button
                key={n}
                aria-label={"Slide " + (n + 1)}
                aria-pressed={i === n}
                onClick={() => set(n)}
              />
            ))}
          </div>
          <span>/ &nbsp;03</span>
          {[ArrowLeft, ArrowRight].map((Icon, n) => (
            <button
              key={n}
              aria-label={n ? "Next slide" : "Previous slide"}
              className="circle"
              onClick={() => set((i + (n ? 1 : 2)) % 3)}
            >
              <Icon size={19} />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
function Home() {
  const [site, setSite] = useState<{
    banner?: string;
    featured?: boolean;
    tour?: boolean;
    faq?: boolean;
  }>({});
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/v1/site", { cache: "no-store", signal: c.signal })
      .then((r) => (r.ok ? r.json() : {}))
      .then(setSite)
      .catch(() => {});
    return () => c.abort();
  }, []);
  return (
    <>
      {site.banner && (
        <div
          className="wrap pBox"
          role="status"
          style={{ overflowWrap: "anywhere" }}
        >
          {site.banner}
        </div>
      )}
      <Hero />
      <Rail />
      <section className="wrap blockSpace">
        {site.featured !== false && (
          <>
            <div className="row">
              <h2>Featured exercises</h2>
              <Link className="more" href="/exercises">
                View all exercises <ArrowRight size={18} />
              </Link>
            </div>
            <div className="mosaic">
              <Catalog featured />
            </div>
          </>
        )}
        <Movement />
        <div className="row" id="muscles">
          <h2>Explore muscle groups</h2>
          <Link href="/anatomy" className="more">
            Open 2D maps <ArrowRight size={18} />
          </Link>
        </div>
        <Anatomy />
        {site.tour !== false && <Tour />}
        <Pricing embedded />
        {site.faq !== false && <Questions />}
      </section>
    </>
  );
}
function Account({ register }: { register: boolean }) {
  const [destination, setDestination] = useState("");
  const [reset, toggleReset] = useState(false);
  const [updated, showUpdated] = useState(false);
  useEffect(() => {
    setDestination(new URLSearchParams(location.search).get("next") || "");
    showUpdated(new URLSearchParams(window.location.search).has("updated"));
  }, []);
  const [message, notify] = useState(""),
    [busy, pending] = useState(false);
  if (reset && !register)
    return (
      <section className="panel min-w-0">
        <Security reset />
        <button className="more mt-5" onClick={() => toggleReset(false)}>
          Back to login
        </button>
      </section>
    );
  return (
    <form
      className="panel"
      onSubmit={async (e) => {
        e.preventDefault();
        pending(true);
        notify("");
        try {
          const body = Object.fromEntries(new FormData(e.currentTarget));
          const res = await fetch(
            "/api/v1/" + (register ? "register" : "login"),
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            },
          );
          if (!res.ok) {
            notify((await res.json()).detail || "Sign-in failed.");
            return;
          }
          const account = await res.json();
          if (account.role !== "user") {
            window.location.replace("/dashboard/admin");
            return;
          }
          const next = new URLSearchParams(location.search).get("next");
          window.location.replace(
            next &&
              (next === "/dashboard/admin" ||
                next === "/dashboard/billing" ||
                /^\/dashboard\/billing\?plan=(Premium|Business)&cycle=(monthly|annual)$/.test(
                  next,
                ) ||
                next === "/dashboard/business" ||
                modules.some((_, i) => dashboard(i) === next))
              ? next
              : "/dashboard",
          );
        } catch {
          notify("Account service unavailable. Please try again.");
        } finally {
          pending(false);
        }
      }}
    >
      <p>
        Local development account · Use fictional details and a unique test
        password.
      </p>
      {register && (
        <label>
          Name
          <input name="name" maxLength={80} required pattern=".*\S.*" />
        </label>
      )}
      <label>
        Email
        <input
          name="email"
          required
          type="email"
          placeholder="alex@example.com"
        />
      </label>
      <label>
        Password
        <input
          required
          name="password"
          minLength={12}
          maxLength={128}
          type="password"
          autoComplete={register ? "new-password" : "current-password"}
          placeholder="12–128 characters"
        />
      </label>
      {register && (
        <label>
          Experience
          <select name="experience">
            <option>Beginner</option>
            <option>Intermediate</option>
            <option>Advanced</option>
          </select>
        </label>
      )}
      {updated && !register && (
        <p role="status">
          Password updated. Sign in again and save a new recovery code.
        </p>
      )}
      {message && <p role="alert">{message}</p>}
      <button className="btn" disabled={busy}>
        {busy ? "Please wait…" : register ? "Create account" : "Log in"}
        <ArrowRight />
      </button>
      {!register && (
        <button
          type="button"
          className="more mt-5"
          onClick={() => toggleReset(true)}
        >
          Forgot password?
        </button>
      )}

      <Link
        className="more mt-5"
        href={
          (register ? "/login" : "/register") +
          (destination ? "?next=" + encodeURIComponent(destination) : "")
        }
      >
        {register ? "Back to login" : "Register"}
      </Link>
    </form>
  );
}
export function PublicSite({ i }: { i: number }) {
  const [open, toggle] = useState(false);
  const links = pages.map((x, n) =>
    [4, 6, 7].includes(n) ? null : (
      <Link
        key={x}
        aria-current={i === n ? "page" : undefined}
        href={n ? "/" + path(x) : "/"}
      >
        {x}
      </Link>
    ),
  );
  return (
    <MotionConfig reducedMotion="user">
      <header id="top">
        <div className="wrap row">
          <Logo />
          <nav className={open ? "open" : ""}>
            {links}
            <Link className="mobile" href="/login">
              Log in
            </Link>
          </nav>
          <div className="actions">
            <Link href="/login" className="login">
              Log in
            </Link>
            <Link className="btn" href="/register">
              Get started <ArrowRight size={17} />
            </Link>
            <button
              className="mobile"
              aria-expanded={open}
              aria-label="Menu"
              onClick={() => toggle(!open)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main>
        {i === 0 ? (
          <Home />
        ) : i === 8 ? (
          <Pricing />
        ) : (
          <section
            data-screen={i}
            className={"wrap inner " + (i >= 6 ? "account" : "")}
          >
            <div className="eyebrow">
              {
                [
                  "",
                  "Training directory",
                  "Interactive explorer",
                  "Training toolkit",
                  "Member feed",
                  "Our mission",
                  "Member access",
                  "Get started",
                ][i]
              }
            </div>
            <h1>
              {
                [
                  "",
                  "Exercise library",
                  "Muscle anatomy",
                  "Fitness resources",
                  "Community",
                  "About FitAI Pro",
                  "Log in",
                  "Register",
                ][i]
              }
            </h1>
            {i === 1 ? (
              <Catalog />
            ) : i === 2 ? (
              <Explorer />
            ) : i === 3 ? (
              <>
                <div id="plates">
                  <Toolkit />
                </div>
                <div className="guides">
                  {[
                    "Training log|Record the exercise, sets, reps and equipment used. Add a short note about how the session felt so you can compare similar sessions later.",
                    "Reading a workout plan|A set is a group of repetitions. A plan marked 3 × 8 describes three sets of eight repetitions each.",
                    "Meal planning|Start a weekly list with meals you enjoy. Group ingredients by produce, pantry and refrigerated items to simplify shopping.",
                  ].map((r, n) => (
                    <details
                      key={r}
                      id={["training-log", "reading-plans", "meal-planning"][n]}
                    >
                      <summary>{r.split("|")[0]}</summary>
                      <p>{r.split("|")[1]}</p>
                    </details>
                  ))}
                </div>
              </>
            ) : i === 5 ? (
              <article className="split story">
                <img src="/hero.webp" alt="Athlete resting between sets" />
                <div>
                  <h2>One training space</h2>
                  <p>
                    FitAI Pro brings exercise education, workout planning and
                    progress tracking together for people training at home or in
                    the gym.
                  </p>
                  <p>
                    Explore exercise guides and interactive muscle maps. Sign in
                    for personal plans, 3D anatomy and AI coaching.
                  </p>
                  <Link className="btn" href="/register">
                    Get started
                  </Link>
                </div>
              </article>
            ) : (
              <div className="sign">
                <div>
                  <h2>
                    Train smarter.
                    <br />
                    <em>Live stronger.</em>
                  </h2>
                </div>
                <Account register={i === 7} />
              </div>
            )}
          </section>
        )}
      </main>
      <SiteFooter />
    </MotionConfig>
  );
}
