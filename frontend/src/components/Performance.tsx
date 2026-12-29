import Link from "next/link";
import {
  HeartPulse,
  CalendarDays,
  ChartNoAxesCombined,
  Apple,
  Dumbbell,
  ArrowUpRight,
} from "lucide-react";
import { dashboard } from "../lib/data";
export function Goal() {
  return (
    <div className="goal">
      <div className="meter">
        <svg viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="50" r="44" pathLength="100" />
          <circle cx="50" cy="50" r="44" pathLength="100" />
        </svg>
        75%
      </div>
      <div>
        <strong>Weekly goal</strong>
        <small>3 of 4 workouts</small>
      </div>
    </div>
  );
}
export function Telemetry() {
  return (
    <>
      <div className="sparks" aria-hidden>
        {Array.from({ length: 28 }, (_, i) => (
          <i
            key={i}
            style={{
              left: 44 + ((i * 31) % 54) + "%",
              bottom: ((i * 17) % 38) + "%",
              animationDelay: -i * 0.36 + "s",
            }}
          />
        ))}
      </div>
      <Link href="#tour" className="glass pulse">
        <div>
          <HeartPulse size={17} />
          Heart rate <span>Demo</span>
        </div>
        <b>142</b> bpm
        <svg viewBox="0 0 180 33" aria-hidden>
          <path d="M0 20h15l4-4 4 8 5-21 5 27 4-10h22l5-5 5 5h12l3-4 4 7 5-20 5 27 4-10h20l5-5 5 5h12l3-4 4 7 5-20 5 27 4-10h15" />
        </svg>
      </Link>
      <Link href="#tour" className="glass weekly">
        <Goal />
      </Link>
    </>
  );
}
export function Rail() {
  return (
    <div className="rail">
      <div className="wrap">
        {[CalendarDays, Dumbbell, ChartNoAxesCombined, Apple].map((Icon, i) => (
          <Link
            key={i}
            href={["#movement", "/anatomy", "#tour", "/resources"][i]}
          >
            <Icon />
            <div>
              <h3>
                {
                  [
                    "Movement studio",
                    "Muscle maps",
                    "Member preview",
                    "Resources",
                  ][i]
                }
              </h3>
              <small>
                {
                  [
                    "Watch a demo",
                    "Explore in 2D",
                    "See how it works",
                    "Tools and guides",
                  ][i]
                }
              </small>
            </div>
            <ArrowUpRight size={16} />
          </Link>
        ))}
      </div>
    </div>
  );
}
