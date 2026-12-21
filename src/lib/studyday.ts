// Study days: the plan has 7 sessions per week (Mon..Sun), but the learner studies Mon-Fri only.
// A study day is a view over sessions. It never changes session numbers or saved progress:
// finishing a study day ticks the sessions it owns. Pure functions, unit-tested.
import { markSession, sessionStatus } from "./progress";
import type { AppState, Rating, Session } from "./types";

/** all = the whole session; dsa / build = one half of a "DSA + Build" Saturday session. */
export type Scope = "all" | "dsa" | "build";
export interface DayPart { d: number; scope: Scope }
export interface StudyDay {
  n: number; // study day number, 1-based, in order
  wk: number; // plan week
  idx: number; // position in the week (1..5; week 1 keeps one day per session)
  parts: DayPart[]; // what to study today, in order
  own: number[]; // sessions ticked when this day is finished (a "dsa" part is not ticked here)
  legacy: boolean; // week 1 ran before study days existed: one session per day
}

export const STUDY_DAYS_PER_WEEK = 5;
export const DAY_MINUTES = 60;
/** Weeks up to and including this one ran one session per day, before the 5-day mode began. */
export const LEGACY_WEEKS = 1;
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const single = (s: Session): DayPart[] => [{ d: s.d, scope: "all" }];

/** Fold one plan week (7 sessions) into 5 study days. Unknown shapes fall back to one session per day. */
export function foldWeek(week: Session[]): DayPart[][] {
  const by = new Map(week.map((s) => [s.dow, s]));
  if (week.length !== 7 || DOW.some((k) => !by.has(k))) return week.map(single);
  const g = (k: string, scope: Scope = "all"): DayPart => ({ d: by.get(k)!.d, scope });
  const sat = by.get("Sat")!;
  if (sat.ty === "Challenge") return [[g("Mon"), g("Tue")], [g("Wed")], [g("Thu"), g("Fri")], [g("Sat")], [g("Sun")]];
  const split = sat.ty === "DSA + Build";
  return [
    [g("Mon")],
    [g("Tue")],
    split ? [g("Wed"), g("Sat", "dsa")] : [g("Wed")],
    [g("Thu"), g("Fri")],
    split ? [g("Sat", "build"), g("Sun")] : [g("Sat"), g("Sun")],
  ];
}

export function buildStudyDays(sessions: Session[]): StudyDay[] {
  const weeks = new Map<number, Session[]>();
  for (const s of sessions) weeks.set(s.wk, [...(weeks.get(s.wk) ?? []), s]);
  const days: StudyDay[] = [];
  for (const wk of [...weeks.keys()].sort((a, b) => a - b)) {
    const week = weeks.get(wk)!.sort((a, b) => a.d - b.d);
    const legacy = wk <= LEGACY_WEEKS;
    (legacy ? week.map(single) : foldWeek(week)).forEach((parts, i) =>
      days.push({ n: days.length + 1, wk, idx: i + 1, parts, own: parts.filter((p) => p.scope !== "dsa").map((p) => p.d), legacy }),
    );
  }
  return days;
}

/** Study day that owns (ticks) each session: index = session number. */
export function dayOfSession(days: StudyDay[]): number[] {
  const out: number[] = [];
  for (const day of days) for (const d of day.own) out[d] = day.n;
  return out;
}

export function dayStatus(st: AppState, day: StudyDay): 0 | 1 | 2 {
  const s = day.own.map((d) => sessionStatus(st, d));
  if (s.length && s.every((x) => x === 2)) return 2;
  return s.some((x) => x > 0) ? 1 : 0;
}

/** First study day that isn't finished, or null when everything is done. */
export function nextDay(st: AppState, days: StudyDay[]): StudyDay | null {
  return days.find((d) => dayStatus(st, d) !== 2) ?? null;
}

export const daysDone = (st: AppState, days: StudyDay[]) => days.filter((d) => dayStatus(st, d) === 2).length;

/** Mark every session the day owns. Minutes are split evenly across them. */
export function markStudyDay(st: AppState, day: StudyDay, status: 0 | 1 | 2, opts: { rating?: Rating; minutes?: number; today: Date }): AppState {
  const share = Math.max(1, Math.round((opts.minutes ?? DAY_MINUTES) / day.own.length));
  return day.own.reduce((acc, d) => markSession(acc, d, status, { ...opts, minutes: share }), st);
}

// ---------- slicing a "DSA + Build" session into its two halves ----------
export function sliceWhat(what: string, scope: Scope): string[] {
  const lines = what.split("\n").map((l) => l.trim()).filter(Boolean);
  const i = lines.findIndex((l) => /^Project \(/.test(l));
  if (scope === "all" || i < 0) return lines;
  return (scope === "dsa" ? lines.slice(0, i) : lines.slice(i)).map((l) => l.replace(/^(DSA|Project) \(\d+ min\):\s*/, ""));
}

export function sliceDone(done: string, scope: Scope): string {
  if (scope === "all") return done;
  if (scope === "dsa") return "Each problem: brute force understood, optimal solution pasted and run, time and space written down, one-sentence explain-back, and an entry in dsa-pattern-log.md.";
  const rest = done.split(" · ").filter((x) => !/^problems?\b/i.test(x.trim()));
  return rest.length ? rest.join(" · ") : done;
}
