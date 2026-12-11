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
    expect(r.subject).toBe("Session 2 today: Task <2>");
    expect(r.html).toContain("Task &lt;2&gt;");
    expect(r.html).not.toContain("Task <2>");
    expect(r.text).toContain("https://app.example");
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
