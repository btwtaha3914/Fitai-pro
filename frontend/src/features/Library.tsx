"use client";
import { usePathname } from "next/navigation";
import { createContext, useContext, useState, useEffect } from "react";
import * as seed from "../lib/data";
export type Media = {
  youtube: string;
  local: string;
  animation: boolean;
  title: string;
  channel: string;
  note: string;
  sets: number;
  reps: number;
  rest: number;
  unit: string;
};
export type Summary = {
  id: number;
  revision: number;
  name: string;
  primary: string;
  secondary: string;
  category: string;
  difficulty: string;
  equipment: string;
};
export type Full = Summary & {
  details: Media & {
    description: string;
    steps: string[];
    mistakes: string;
    safety: string;
  };
};
type Item = Summary & Omit<Media, "rest">;
function library(items: Item[] | null) {
  const index = new Map(items?.map((x) => [x.id, x]));
  const exercises: string[][] = [];
  if (items)
    for (const r of items)
      exercises[r.id] = [
        r.name,
        r.primary,
        r.secondary,
        r.difficulty,
        r.equipment,
        r.category,
        "",
        r.local,
        r.title,
        r.channel,
      ];
  else exercises.push(...seed.exercises);
  const active = exercises.filter(Boolean);
  const stream = (id: number) => {
    if (!items) return seed.stream(id);
    const r = index.get(id);
    return r?.youtube ? [r.youtube, r.title, r.channel] : undefined;
  };
  function poster(id: number) {
    const r = index.get(id);
    if (!r) return seed.exercises[id] ? seed.poster(id) : "/logo.webp";
    if (r.animation) return "/spinal-stretch.jpg";
    if (id < 12 && r.name === seed.exercises[id][0]) return seed.poster(id);
    if (r.local) return "/demos/" + r.local + ".webp";
    return "https://i.ytimg.com/vi/" + r.youtube + "/hqdefault.jpg";
  }
  return {
    index,
    exercises,
    active,
    stream,
    poster,
    groups: [...new Set(active.map((e) => e[1]))],
    equipment: [...new Set(active.map((e) => e[4]))].sort(),
    hasVideo: (id: number) =>
      Boolean(exercises[id]?.[7] || stream(id) || index.get(id)?.animation),
    move: (id: number) => ({
      id,
      sets: index.get(id)?.sets ?? 3,
      reps: index.get(id)?.reps ?? (id === 3 ? 30 : 8),
    }),
    timed: (id: number) =>
      index.get(id)?.unit === "seconds" || (!items && id === 3),
  };
}
const initial = { ...library(null), phase: "loading", admin: false };
const Context = createContext(initial);
export const useLibrary = () => useContext(Context);
export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const [catalog, set] = useState(initial);
  const privateArea = usePathname().startsWith("/dashboard");
  useEffect(() => {
    const c = new AbortController();
    fetch("/api/v1/exercises/index", { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((rows) => {
        if (!c.signal.aborted)
          set((v) => ({ ...library(rows), phase: "ready", admin: v.admin }));
      })
      .catch(() => {
        if (!c.signal.aborted) set({ ...initial, phase: "offline" });
      });
    if (privateArea)
      fetch("/api/v1/me", { signal: c.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((u) => {
          if (["admin","content","fitness"].includes(u?.role || "")) set((v) => ({ ...v, admin: true }));
        })
        .catch(() => {});
    return () => c.abort();
  }, [privateArea]);
  return <Context.Provider value={catalog}>{children}</Context.Provider>;
}
