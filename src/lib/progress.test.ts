import { describe, expect, it } from "vitest";
import {
  answerReview, cumulative, emptyState, markSession, migrate, nextSession, reviewsDue,
  stats, toggleProblem, weeklyHours, ymd, addDays,
} from "./progress";

const today = new Date(2027, 2, 10); // 10 Mar 2027

describe("nextSession", () => {
  it("starts at 1 and follows order", () => {
    let s = emptyState();
    expect(nextSession(s)).toBe(1);
    s = markSession(s, 1, 2, { today });
    s = markSession(s, 2, 1, { today });
    expect(nextSession(s)).toBe(2);
  });
  it("returns the first gap even when later sessions are done", () => {
    let s = emptyState();
    for (const d of [1, 2, 4, 5]) s = markSession(s, d, 2, { today });
    expect(nextSession(s)).toBe(3);
    expect(stats(s, today).skipped).toBe(1);
  });
});

describe("markSession", () => {
  it("records rating, minutes and completion date; undo clears", () => {
    let s = markSession(emptyState(), 7, 2, { today, rating: 0, minutes: 55 });
    expect(s.s["7"]).toEqual({ st: 2, r: 0, min: 55, at: "2027-03-10" });
    s = markSession(s, 7, 0, { today });
    expect(s.s["7"]).toBeUndefined();
  });
  it("hard sessions enter the review queue and leave it after three recalls", () => {
    let s = markSession(emptyState(), 3, 2, { today, rating: 2 });
    expect(s.rev["3"]).toEqual({ stage: 0, due: ymd(addDays(today, 3)) });
    expect(reviewsDue(s, today)).toHaveLength(0);
    const later = addDays(today, 3);
    expect(reviewsDue(s, later)).toHaveLength(1);
    s = answerReview(s, "3", true, later);
    expect(s.rev["3"].stage).toBe(1);
    s = answerReview(s, "3", false, later);
    expect(s.rev["3"].stage).toBe(0);
    s = answerReview(answerReview(answerReview(s, "3", true, later), "3", true, later), "3", true, later);
    expect(s.rev["3"]).toBeUndefined();
  });
  it("does not mutate the previous state", () => {
    const a = emptyState();
    markSession(a, 1, 2, { today });
    expect(a.s).toEqual({});
  });
});

describe("problems", () => {
  it("toggles solved and hint, and queues hinted problems", () => {
    let s = toggleProblem(emptyState(), "M01w1p1", 2, today);
    expect(s.probs["M01w1p1"].st).toBe(2);
    expect(s.rev["p:M01w1p1"]).toBeDefined();
    s = toggleProblem(s, "M01w1p1", 1, today);
    expect(s.rev["p:M01w1p1"]).toBeUndefined();
    s = toggleProblem(s, "M01w1p1", 1, today);
    expect(s.probs["M01w1p1"]).toBeUndefined();
  });
});

describe("stats", () => {
  it("computes streak, pace and projected finish", () => {
    let s = emptyState();
    for (let i = 0; i < 14; i++) s = markSession(s, i + 1, 2, { today: addDays(today, -i), minutes: 60 });
    const st = stats(s, today);
    expect(st.done).toBe(14);
    expect(st.streak).toBe(14);
    expect(st.last7).toBe(7);
    expect(st.minutes).toBe(840);
    expect(st.perWeek).toBe(3.5);
    expect(st.projectedFinish).not.toBeNull();
  });
  it("does not project a finish date from too little history", () => {
    const s = markSession(emptyState(), 1, 2, { today });
    expect(stats(s, today).projectedFinish).toBeNull();
  });
  it("keeps a streak alive until the end of today", () => {
    const s = markSession(emptyState(), 1, 2, { today: addDays(today, -1) });
    expect(stats(s, today).streak).toBe(1);
    expect(stats(s, addDays(today, 1)).streak).toBe(0);
  });
});

describe("aggregates", () => {
  it("weekly hours and cumulative series", () => {
    let s = markSession(emptyState(), 1, 2, { today, minutes: 120 });
    s = markSession(s, 2, 2, { today: addDays(today, -8), minutes: 60 });
    const w = weeklyHours(s, today, 3);
    expect(w).toHaveLength(3);
    expect(w[2].hours).toBe(2);
    const c = cumulative(s, today);
    expect(c[0].total).toBe(1);
    expect(c[c.length - 1].total).toBe(2);
  });
});

describe("migrate", () => {
  it("reads the v1 array format and garbage safely", () => {
    const v1 = { v: 1, s: { "1": [2, 2, 60, "2027-03-01"], "2": [1, 0, 0, null] }, rows: { "M01:20": 2 }, probs: { x: [2, "2027-03-01"] }, rev: { "1": [0, "2027-03-04"] } };
    const m = migrate(v1);
    expect(m.s["1"]).toEqual({ st: 2, r: 2, min: 60, at: "2027-03-01" });
    expect(m.s["2"]).toEqual({ st: 1 });
    expect(m.probs.x).toEqual({ st: 2, at: "2027-03-01" });
    expect(m.rev["1"]).toEqual({ stage: 0, due: "2027-03-04" });
    expect(migrate(null)).toEqual(emptyState());
    expect(migrate({ s: { a: 5 } }).s).toEqual({});
  });
});
