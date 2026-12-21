import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addDays, emptyState, markSession, stats } from "./progress";
import { buildStudyDays, dayOfSession, dayStatus, foldWeek, markStudyDay, nextDay, sliceDone, sliceWhat } from "./studyday";
import type { Plan } from "./types";

const plan = JSON.parse(readFileSync("public/plan.json", "utf8")) as Plan;
const days = buildStudyDays(plan.sessions);
const today = new Date(2027, 2, 10);

describe("study days over the real plan", () => {
  it("every session is owned by exactly one study day, in order", () => {
    const owned = days.flatMap((d) => d.own);
    expect(owned).toEqual(Array.from({ length: 728 }, (_, i) => i + 1));
  });
  it("week 1 keeps one session per day, every later week has exactly 5 study days", () => {
    expect(days.filter((d) => d.wk === 1)).toHaveLength(7);
    for (let w = 2; w <= 104; w++) expect(days.filter((d) => d.wk === w), `week ${w}`).toHaveLength(5);
    expect(days).toHaveLength(7 + 103 * 5);
  });
  it("every DSA + Build Saturday is split: DSA half on day 3, build half on day 5", () => {
    for (let w = 2; w <= 104; w++) {
      const sat = plan.sessions.find((s) => s.wk === w && s.dow === "Sat")!;
      const wd = days.filter((d) => d.wk === w);
      if (sat.ty === "DSA + Build") {
        expect(wd[2].parts).toContainEqual({ d: sat.d, scope: "dsa" });
        expect(wd[4].parts).toContainEqual({ d: sat.d, scope: "build" });
        expect(wd[2].own).not.toContain(sat.d);
        expect(wd[4].own).toContain(sat.d);
      }
    }
  });
  it("session 8 starts the 5-day cycle on study day 8", () => {
    const owner = dayOfSession(days);
    expect(owner[7]).toBe(7);
    expect(owner[8]).toBe(8);
    expect(days[7].parts).toEqual([{ d: 8, scope: "all" }]);
  });
});

describe("foldWeek", () => {
  const mk = (ty: Record<string, string>) =>
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((dow, i) => ({ d: i + 1, wk: 2, dow, ty: ty[dow] ?? "Learn" })) as never[];
  it("falls back to one session per day for unknown shapes", () => {
    expect(foldWeek(mk({}).slice(0, 3))).toHaveLength(3);
  });
  it("challenge weeks keep both 2-hour challenge sessions on their own days", () => {
    const f = foldWeek(mk({ Sat: "Challenge", Sun: "Challenge" }));
    expect(f).toHaveLength(5);
    expect(f[3]).toEqual([{ d: 6, scope: "all" }]);
    expect(f[4]).toEqual([{ d: 7, scope: "all" }]);
  });
});

describe("study day progress", () => {
  it("marking a day ticks its sessions and splits the minutes", () => {
    const day = days.find((d) => d.n === 12)!; // week 2, day 5: Sat build half + Sun
    expect(day.own).toHaveLength(2);
    let s = markStudyDay(emptyState(), day, 2, { today, minutes: 60 });
    for (const d of day.own) expect(s.s[String(d)]).toMatchObject({ st: 2, min: 30 });
    expect(dayStatus(s, day)).toBe(2);
    s = markStudyDay(s, day, 0, { today });
    expect(dayStatus(s, day)).toBe(0);
  });
  it("a half-finished day is in progress, and nextDay stays on it", () => {
    const day = days.find((d) => d.n === 11)!; // Thu + Fri
    const s = markSession(emptyState(), day.own[0], 2, { today });
    expect(dayStatus(s, day)).toBe(1);
    let t = emptyState();
    for (const d of days.filter((x) => x.n < 11)) t = markStudyDay(t, d, 2, { today });
    expect(nextDay(t, days)?.n).toBe(11);
  });
  it("weekends never break the streak", () => {
    const fri = new Date(2027, 2, 12); // Fri
    const mon = new Date(2027, 2, 15); // Mon
    let s = markSession(emptyState(), 1, 2, { today: fri });
    s = markSession(s, 2, 2, { today: mon });
    expect(stats(s, mon).streak).toBe(2);
    expect(stats(s, addDays(mon, 1)).streak).toBe(2); // Tuesday, not yet studied
    expect(stats(s, addDays(mon, 2)).streak).toBe(0); // Wednesday: Tuesday was missed
  });
});

describe("slicing a Saturday session", () => {
  const sat = plan.sessions.find((s) => s.d === 13)!;
  it("splits the DSA half from the build half", () => {
    const dsa = sliceWhat(sat.what, "dsa");
    const build = sliceWhat(sat.what, "build");
    expect(dsa.join(" ")).toContain("Move Zeroes");
    expect(dsa.join(" ")).not.toContain("streaming");
    expect(build.join(" ")).toContain("streaming");
    expect(build[0].startsWith("Project")).toBe(false);
  });
  it("keeps the build evidence and drops the problems line", () => {
    expect(sliceDone(sat.done, "build")).not.toMatch(/^Problems/);
    expect(sliceDone(sat.done, "dsa")).toContain("dsa-pattern-log.md");
    expect(sliceDone(sat.done, "all")).toBe(sat.done);
  });
});
