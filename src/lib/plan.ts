import type { Plan, Problem, Row, Session } from "./types";
import { buildStudyDays, dayOfSession, type StudyDay } from "./studyday";

export interface PlanIndex extends Plan {
  probById: Record<string, Problem>;
  session: (d: number) => Session;
  monthStart: Record<string, number>; // first session of each month
  bufferWeeks: Set<number>;
  rowById: Record<string, Row & { sec: string }>;
  days: StudyDay[]; // study days (Mon-Fri), a view over the sessions
  day: (n: number) => StudyDay;
  dayOf: (session: number) => StudyDay; // the study day that ticks this session
}

export async function loadPlan(onProgress?: (kb: number) => void): Promise<PlanIndex> {
  try {
    return await fetchPlan("/plan.json", onProgress);
  } catch (e) {
    // An older service worker may still hand out the previous release's plan: bypass it once.
    if (e instanceof StalePlan) return fetchPlan(`/plan.json?fresh=${Date.now()}`, onProgress);
    throw e;
  }
}

class StalePlan extends Error {}

async function fetchPlan(url: string, onProgress?: (kb: number) => void): Promise<PlanIndex> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`plan.json: HTTP ${res.status}`);
  let text: string;
  if (res.body && onProgress) {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      n += value.length;
      onProgress(Math.round(n / 1024));
    }
    const all = new Uint8Array(n);
    let o = 0;
    for (const c of chunks) { all.set(c, o); o += c.length; }
    text = new TextDecoder().decode(all);
  } else text = await res.text();
  const plan = JSON.parse(text) as Plan;
  if (!plan.labs && !url.includes("fresh=")) throw new StalePlan();
  const probById: Record<string, Problem> = {};
  plan.probs.forEach((p) => (probById[p.id] = p));
  const monthStart: Record<string, number> = {};
  const bufferWeeks = new Set<number>();
  plan.sessions.forEach((s) => {
    if (!(s.m in monthStart)) monthStart[s.m] = s.d;
    if (s.ty === "Buffer" || s.ty === "Challenge") bufferWeeks.add(s.wk);
  });
  const rowById: Record<string, Row & { sec: string }> = {};
  plan.months.forEach((m) => m.secs.forEach((sec) => sec.rows.forEach((r) => (rowById[r.id] = { ...r, sec: sec.k }))));
  const days = buildStudyDays(plan.sessions);
  const owner = dayOfSession(days);
  return { ...plan, rowById, probById, session: (d) => plan.sessions[d - 1], monthStart, bufferWeeks, days, day: (n) => days[n - 1], dayOf: (d) => days[owner[d] - 1] };
}

export const leetcodeUrl = (p: Problem) => (p.q ? `https://leetcode.com/problemset/?search=${encodeURIComponent(p.q)}` : null);
