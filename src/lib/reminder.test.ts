import { describe, expect, it } from "vitest";
import { buildReminder, withinSendWindow } from "./reminder";
import { emptyState, markSession } from "./progress";
import type { Plan } from "./types";

const today = new Date(2027, 2, 10);
const plan = {
  months: [{ id: "M01", title: "Core Python" }],
  probs: [{ id: "p1", title: "Two Sum" }],
  sessions: [1, 2, 3].map((d) => ({ d, wk: 1, wm: 1, m: "M01", t: "1 h", task: `Task <${d}>`, what: `Do ${d}`, done: `Done ${d}` })),
} as unknown as Plan;

describe("buildReminder", () => {
  it("shows the next unfinished session and escapes HTML", () => {
    const s = markSession(emptyState(), 1, 2, { today: new Date(2027, 2, 9) });
    const r = buildReminder(plan, s, today, "https://app.example");
    expect(r.subject).toBe("Study day 2 today: Task <2>");
    expect(r.html).toContain("Task &lt;2&gt;");
    expect(r.html).not.toContain("Task <2>");
    expect(r.text).toContain("https://app.example");
  });
  it("covers every part of a folded study day and says which sessions it ticks", () => {
    const sat = (d: number, dow: string, ty: string, what: string) => ({ d, wk: 2, wm: 2, dow, ty, m: "M01", t: "1 h", task: `T${d}`, what, done: `Problems solved · Evidence ${d}` });
    const week2 = [
      sat(8, "Mon", "Learn", "a"), sat(9, "Tue", "Learn", "b"), sat(10, "Wed", "DSA", "c"), sat(11, "Thu", "Learn", "d"), sat(12, "Fri", "Learn", "e"),
      sat(13, "Sat", "DSA + Build", "DSA (30 min): Two Sum\nProject (90 min): • Build it"), sat(14, "Sun", "Integrate & revise", "g"),
    ];
    const p = { ...plan, sessions: [...[1, 2, 3, 4, 5, 6, 7].map((d) => ({ d, wk: 1, wm: 1, m: "M01", t: "1 h", task: `T${d}`, what: "x", done: "y" })), ...week2] } as unknown as Plan;
    let s = emptyState();
    for (let d = 1; d <= 9; d++) s = markSession(s, d, 2, { today: new Date(2027, 2, 9) });
    s = markSession(s, 10, 2, { today: new Date(2027, 2, 9) });
    s = markSession(s, 11, 2, { today: new Date(2027, 2, 9) });
    s = markSession(s, 12, 2, { today: new Date(2027, 2, 9) });
    const r = buildReminder(p, s, today);
    expect(r.subject).toBe("Study day 12 today: T13 + T14");
    expect(r.text).toContain("session 13 (build half)");
    expect(r.text).toContain("ticks sessions 13 + 14");
    expect(r.text).toContain("Build it");
    expect(r.text).not.toContain("Two Sum");
  });
  it("lists due reviews and mentions a session already finished today", () => {
    let s = markSession(emptyState(), 1, 2, { today: new Date(2027, 2, 1), rating: 2 });
    s = markSession(s, 2, 2, { today });
    const r = buildReminder(plan, s, today);
    expect(r.text).toContain("Reviews due (1)");
    expect(r.text).toContain("Session 1: Task <1>");
    expect(r.text).toContain("already finished a session today");
  });
});

describe("withinSendWindow", () => {
  // IST is UTC+5:30, so 05:07 UTC is 10:37 IST.
  it("allows the normal morning slots", () => {
    expect(withinSendWindow(new Date("2026-12-11T05:07:00Z"))).toBe(true);
    expect(withinSendWindow(new Date("2026-12-11T06:37:00Z"))).toBe(true);
  });
  it("blocks a run that GitHub starts hours late", () => {
    expect(withinSendWindow(new Date("2026-12-10T21:23:51Z"))).toBe(false); // 02:53 IST
    expect(withinSendWindow(new Date("2026-12-10T23:23:18Z"))).toBe(false); // 04:53 IST
  });
  it("treats the window as start-inclusive, end-exclusive", () => {
    expect(withinSendWindow(new Date("2026-12-11T03:30:00Z"))).toBe(true); // 09:00 IST
    expect(withinSendWindow(new Date("2026-12-11T08:30:00Z"))).toBe(false); // 14:00 IST
  });
});
