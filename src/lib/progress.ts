// Pure progress logic: no I/O, fully unit-tested. The plan is self-paced: there are no due dates,
// only an order. Calendar dates are used only for facts (when something was completed) and
// spaced-repetition reviews.
import type { AppState, LabItem, LabStage, Plan, Rating, Row, Session } from "./types";

export const TOTAL_SESSIONS = 728;
export const REVIEW_INTERVALS = [3, 10, 30];

export const emptyState = (): AppState => ({ v: 2, s: {}, rows: {}, probs: {}, rev: {}, lab: {} });

// ---------- dates (local calendar days as YYYY-MM-DD) ----------
export const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parseYmd = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 864e5);

// ---------- migration ----------
/** Accepts anything previously stored (including the v1 array format) and returns a valid v2 state. */
export function migrate(raw: unknown): AppState {
  const out = emptyState();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Record<string, unknown>;
  const s = (r.s ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(s)) {
    if (Array.isArray(v)) {
      const [st, rate, min, at] = v as [number, number, number, string | null];
      if (st === 1 || st === 2) out.s[k] = clean({ st, r: st === 2 ? (rate as Rating) : undefined, min: st === 2 ? min : undefined, at: at ?? undefined });
    } else if (v && typeof v === "object" && ((v as { st?: number }).st === 1 || (v as { st?: number }).st === 2)) {
      out.s[k] = clean({ ...(v as object) }) as AppState["s"][string];
    }
  }
  const rows = (r.rows ?? {}) as Record<string, number>;
  for (const [k, v] of Object.entries(rows)) if (v === 1 || v === 2) out.rows[k] = v;
  const probs = (r.probs ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(probs)) {
    if (Array.isArray(v) && (v[0] === 1 || v[0] === 2)) out.probs[k] = { st: v[0], at: String(v[1] ?? "") };
    else if (v && typeof v === "object" && ((v as { st?: number }).st === 1 || (v as { st?: number }).st === 2))
      out.probs[k] = { st: (v as { st: 1 | 2 }).st, at: String((v as { at?: string }).at ?? "") };
  }
  const rev = (r.rev ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(rev)) {
    if (Array.isArray(v)) out.rev[k] = { stage: Number(v[0]) || 0, due: String(v[1]) };
    else if (v && typeof v === "object") out.rev[k] = { stage: Number((v as { stage?: number }).stage) || 0, due: String((v as { due?: string }).due) };
  }
  const lab = (r.lab ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(lab)) if (v === 1 && /^[A-Za-z0-9]+:(r)?\d+$/.test(k)) out.lab[k] = 1;
  return out;
}
function clean<T extends object>(o: T): T {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined || o[k] === null) delete o[k];
  return o;
}

// ---------- reading ----------
export const sessionStatus = (st: AppState, d: number): 0 | 1 | 2 => st.s[d]?.st ?? 0;
export const rowStatus = (st: AppState, row: Row): 0 | 1 | 2 => (row.day ? sessionStatus(st, row.day) : st.rows[row.id] ?? 0);

/** The next session to do: the first one in order that isn't done. */
export function nextSession(st: AppState): number | null {
  for (let d = 1; d <= TOTAL_SESSIONS; d++) if (sessionStatus(st, d) !== 2) return d;
  return null;
}

export const doneCount = (st: AppState) => Object.values(st.s).filter((x) => x.st === 2).length;

export interface Stats {
  done: number;
  remaining: number;
  minutes: number;
  streak: number; // consecutive calendar days with at least one completed session, ending today or yesterday
  last7: number;
  last28: number;
  perWeek: number; // average over the last 28 days
  projectedFinish: Date | null;
  skipped: number; // sessions left unfinished behind the furthest completed one
}

export function stats(st: AppState, today: Date): Stats {
  const done = Object.entries(st.s).filter(([, v]) => v.st === 2);
  const minutes = done.reduce((a, [, v]) => a + (v.min ?? 0), 0);
  const dates = new Set(done.map(([, v]) => v.at).filter(Boolean) as string[]);
  // Study days are Mon-Fri: an idle Saturday or Sunday never breaks the streak.
  const skipIdleWeekend = (x: Date) => {
    while ((x.getDay() === 0 || x.getDay() === 6) && !dates.has(ymd(x))) x = addDays(x, -1);
    return x;
  };
  let streak = 0;
  let c = today;
  if (!dates.has(ymd(c))) c = skipIdleWeekend(addDays(c, -1));
  while (dates.has(ymd(c))) {
    streak++;
    c = skipIdleWeekend(addDays(c, -1));
  }
  const since = (n: number) => ymd(addDays(today, -(n - 1)));
  const last7 = done.filter(([, v]) => (v.at ?? "") >= since(7)).length;
  const last28 = done.filter(([, v]) => (v.at ?? "") >= since(28)).length;
  const remaining = TOTAL_SESSIONS - done.length;
  const perDay = last28 / 28;
  // Only project once there are two weeks of history and a meaningful number of sessions.
  const firstDone = done.map(([, v]) => v.at).filter(Boolean).sort()[0];
  const history = firstDone ? daysBetween(parseYmd(firstDone), today) + 1 : 0;
  const projectedFinish = remaining === 0 ? today : history >= 14 && done.length >= 10 && perDay > 0 ? addDays(today, Math.ceil(remaining / perDay)) : null;
  const furthest = done.reduce((m, [k]) => Math.max(m, Number(k)), 0);
  let skipped = 0;
  for (let d = 1; d < furthest; d++) if (sessionStatus(st, d) !== 2) skipped++;
  return { done: done.length, remaining, minutes, streak, last7, last28, perWeek: Math.round((last28 / 4) * 10) / 10, projectedFinish, skipped };
}

// ---------- writing (all return a new state) ----------
export function markSession(st: AppState, d: number, status: 0 | 1 | 2, opts: { rating?: Rating; minutes?: number; today: Date }): AppState {
  const next: AppState = { ...st, s: { ...st.s }, rev: { ...st.rev } };
  const key = String(d);
  if (status === 0) {
    delete next.s[key];
    delete next.rev[key];
  } else if (status === 1) {
    next.s[key] = { st: 1 };
    delete next.rev[key];
  } else {
    const rating = opts.rating ?? 1;
    next.s[key] = { st: 2, r: rating, min: opts.minutes ?? 60, at: ymd(opts.today) };
    if (rating === 2) next.rev[key] = { stage: 0, due: ymd(addDays(opts.today, REVIEW_INTERVALS[0])) };
    else delete next.rev[key];
  }
  return next;
}

export function setRow(st: AppState, id: string, v: 0 | 1 | 2): AppState {
  const rows = { ...st.rows };
  if (v) rows[id] = v;
  else delete rows[id];
  return { ...st, rows };
}

/** v: 1 = solved, 2 = solved with a hint (schedules a review). Same value again clears it. */
export function toggleProblem(st: AppState, id: string, v: 1 | 2, today: Date): AppState {
  const probs = { ...st.probs };
  const rev = { ...st.rev };
  const cur = probs[id]?.st;
  if (cur === v) {
    delete probs[id];
    delete rev["p:" + id];
  } else {
    probs[id] = { st: v, at: ymd(today) };
    if (v === 2) rev["p:" + id] = { stage: 0, due: ymd(addDays(today, REVIEW_INTERVALS[0])) };
    else delete rev["p:" + id];
  }
  return { ...st, probs, rev };
}

export const reviewsDue = (st: AppState, today: Date) =>
  Object.entries(st.rev)
    .filter(([, r]) => r.due <= ymd(today))
    .sort((a, b) => (a[1].due < b[1].due ? -1 : 1));

export function answerReview(st: AppState, key: string, remembered: boolean, today: Date): AppState {
  const r = st.rev[key];
  if (!r) return st;
  const rev = { ...st.rev };
  if (remembered) {
    const stage = r.stage + 1;
    if (stage >= REVIEW_INTERVALS.length) delete rev[key];
    else rev[key] = { stage, due: ymd(addDays(today, REVIEW_INTERVALS[stage])) };
  } else rev[key] = { stage: 0, due: ymd(addDays(today, REVIEW_INTERVALS[0])) };
  return { ...st, rev };
}

// ---------- aggregates for charts ----------
export function weeklyHours(st: AppState, today: Date, weeks: number): { label: string; hours: number }[] {
  // Calendar weeks starting Monday, oldest first.
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  const out: { label: string; hours: number }[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const a = ymd(addDays(monday, -7 * i)), b = ymd(addDays(monday, -7 * i + 6));
    const mins = Object.values(st.s).filter((v) => v.st === 2 && v.at && v.at >= a && v.at <= b).reduce((x, v) => x + (v.min ?? 0), 0);
    const d = parseYmd(a);
    out.push({ label: `${d.getDate()}/${d.getMonth() + 1}`, hours: Math.round((mins / 60) * 10) / 10 });
  }
  return out;
}

/** Cumulative sessions done per calendar day, from the first completion to today. */
export function cumulative(st: AppState, today: Date): { date: string; total: number }[] {
  const dates = Object.values(st.s).filter((v) => v.st === 2 && v.at).map((v) => v.at!) .sort();
  if (!dates.length) return [];
  const first = parseYmd(dates[0]);
  const n = Math.max(1, daysBetween(first, today) + 1);
  const out: { date: string; total: number }[] = [];
  let i = 0, total = 0;
  for (let k = 0; k < n; k++) {
    const day = ymd(addDays(first, k));
    while (i < dates.length && dates[i] <= day) { total++; i++; }
    out.push({ date: day, total });
  }
  return out;
}

export function domainCompletion(plan: Plan, st: AppState) {
  const rows = plan.months.flatMap((m) => m.secs.flatMap((s) => s.rows)).filter((r) => r.dom);
  return plan.domains
    .map((name) => {
      const rs = rows.filter((r) => r.dom === name);
      return { name, done: rs.filter((r) => rowStatus(st, r) === 2).length, total: rs.length };
    })
    .filter((x) => x.total > 0);
}

export function monthCompletion(plan: Plan, st: AppState, monthId: string) {
  const m = plan.months.find((x) => x.id === monthId);
  const rows = m ? m.secs.flatMap((s) => s.rows) : [];
  return { done: rows.filter((r) => rowStatus(st, r) === 2).length, total: rows.length };
}

export const isTwoHour = (s: Session) => s.t.startsWith("2");

// ---------- labs (the four systems projects) ----------
export const LAB_CHECKS = 10;

/** Toggle one tick in a stage checklist ("K1:3") or a repo-standard checklist ("K:r2"). */
export function toggleLab(st: AppState, key: string): AppState {
  const lab = { ...st.lab };
  if (lab[key]) delete lab[key];
  else lab[key] = 1;
  return { ...st, lab };
}

export interface StageStats {
  sessionsDone: number;
  sessionsTotal: number;
  checks: number;
  status: 0 | 1 | 2; // 0 not started, 1 in progress, 2 complete (every session done AND checklist complete)
}
export function stageStats(stage: LabStage, st: AppState): StageStats {
  const sessionsTotal = stage.sessions.length;
  const sessionsDone = stage.sessions.filter((d) => sessionStatus(st, d) === 2).length;
  let checks = 0;
  for (let i = 0; i < LAB_CHECKS; i++) if (st.lab[`${stage.id}:${i}`]) checks++;
  const started = sessionsDone > 0 || checks > 0 || stage.sessions.some((d) => sessionStatus(st, d) === 1);
  const complete = sessionsTotal > 0 && sessionsDone === sessionsTotal && checks === LAB_CHECKS;
  return { sessionsDone, sessionsTotal, checks, status: complete ? 2 : started ? 1 : 0 };
}

export function labStats(plan: Plan, lab: LabItem, st: AppState) {
  const stages = lab.stages.map((id) => plan.labs.stages[id]).filter(Boolean);
  const per = stages.map((s) => stageStats(s, st));
  const repoTotal = lab.id === "E" ? 0 : plan.labs.common.repo.length;
  let repo = 0;
  for (let i = 0; i < repoTotal; i++) if (st.lab[`${lab.id}:r${i}`]) repo++;
  return {
    sessionsDone: per.reduce((a, x) => a + x.sessionsDone, 0),
    sessionsTotal: per.reduce((a, x) => a + x.sessionsTotal, 0),
    stagesComplete: per.filter((x) => x.status === 2).length,
    stagesTotal: stages.length,
    repo,
    repoTotal,
  };
}
