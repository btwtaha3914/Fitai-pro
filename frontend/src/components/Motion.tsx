"use client";
import { createContext, useState, useContext, useEffect } from "react";
import { usePathname } from "next/navigation";

const MotionContext = createContext({ paused: false });
export function MotionProvider({ children }: { children: React.ReactNode }) {
  const [paused, set] = useState(false);
  const route = usePathname();
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => set(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    const watcher = new IntersectionObserver(
      (entries) =>
        entries.forEach(({ target, isIntersecting }) => {
          target.classList.toggle("onstage", isIntersecting);
          if (isIntersecting) target.classList.add("arrived");
        }),
      { threshold: 0.06 },
    );
    const targets =
      ".rail a,.exercise,.anatomy,.tools .panel,.session,.summaryGrid .panel,.analytics article,.blockSpace h2,.inner>article,.inner>details";
    function track(node: Node, add: boolean) {
      if (!(node instanceof Element)) return;
      const change = (el: Element) =>
        add ? watcher.observe(el) : watcher.unobserve(el);
      if (node.matches(targets)) change(node);
      node.querySelectorAll(targets).forEach(change);
    }
    track(document.body, true);
    const updates = new MutationObserver((records) => {
      for (const record of records) {
        record.removedNodes.forEach((node) => track(node, false));
        record.addedNodes.forEach((node) => track(node, true));
      }
    });
    updates.observe(document.body, { childList: true, subtree: true });
    return () => {
      updates.disconnect();
      watcher.disconnect();
    };
  }, [route]);
  return (
    <MotionContext.Provider value={{ paused }}>
      <div data-motion={paused ? "off" : "on"}>{children}</div>
    </MotionContext.Provider>
  );
}
export function usePaused() {
  return useContext(MotionContext).paused;
}
