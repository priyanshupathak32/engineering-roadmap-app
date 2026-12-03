import { useEffect, useRef, useState } from "react";

/** Hash router: "#/session/12" → ["session","12"]. */
export function useRoute(): string[] {
  const read = () => location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const [r, setR] = useState(read);
  useEffect(() => {
    const on = () => { setR(read()); window.scrollTo(0, 0); };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return r;
}
export const go = (path: string) => { location.hash = "#/" + path; };

/** Element width for charts drawn at real pixel size. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const TIMER_KEY = "roadmap-timer";
interface TimerState { d: number; total: number; startedAt: number | null; usedBefore: number }

/** A focus timer that survives reloads (stored as a start time, not a counter). */
export function useTimer(session: number, totalMinutes: number) {
  const load = (): TimerState | null => { try { return JSON.parse(localStorage.getItem(TIMER_KEY) ?? "null"); } catch { return null; } };
  const [t, setT] = useState<TimerState | null>(load);
  const [, tick] = useState(0);
  const mine = t && t.d === session ? t : null;
  useEffect(() => {
    if (!mine?.startedAt) return;
    const id = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [mine?.startedAt]);
  const persist = (v: TimerState | null) => { setT(v); try { v ? localStorage.setItem(TIMER_KEY, JSON.stringify(v)) : localStorage.removeItem(TIMER_KEY); } catch { /* ignore */ } };
  const total = totalMinutes * 60;
  const used = mine ? mine.usedBefore + (mine.startedAt ? Math.floor((Date.now() - mine.startedAt) / 1000) : 0) : 0;
  const left = Math.max(0, total - used);
  return {
    running: !!mine?.startedAt,
    left,
    usedMinutes: Math.round(used / 60),
    toggle: () => {
      if (!mine) return persist({ d: session, total, startedAt: Date.now(), usedBefore: 0 });
      if (mine.startedAt) persist({ ...mine, startedAt: null, usedBefore: used });
      else persist({ ...mine, startedAt: Date.now() });
    },
    reset: () => persist(null),
  };
}
