// Integrity of the generated study plan: the app and anyone's saved progress depend on these invariants.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Plan } from "./types";

const plan = JSON.parse(readFileSync("public/plan.json", "utf8")) as Plan;

describe("plan.json", () => {
  it("has 728 sessions numbered 1..728 (saved progress is keyed by these numbers)", () => {
    expect(plan.sessions.map((s) => s.d)).toEqual(Array.from({ length: 728 }, (_, i) => i + 1));
  });
  it("every session key points at a real row", () => {
    const ids = new Set(plan.months.flatMap((m) => m.secs.flatMap((s) => s.rows.map((r) => r.id))));
    for (const s of plan.sessions) for (const k of s.keys) expect(ids.has(k), `session ${s.d} key ${k}`).toBe(true);
  });
  it("every scheduled lab stage points at existing sessions that name it back", () => {
    for (const st of Object.values(plan.labs.stages)) {
      if (st.core) expect(st.sessions.length, st.id).toBeGreaterThan(0);
      for (const d of st.sessions) expect(plan.sessions[d - 1].lab, `${st.id} session ${d}`).toContain(st.id);
    }
  });
  it("every lab lists only stages that exist, and every stage belongs to one lab", () => {
    const seen = new Set<string>();
    for (const l of plan.labs.items) for (const id of [...l.stages, ...l.stretch]) { expect(plan.labs.stages[id], id).toBeTruthy(); expect(seen.has(id), id).toBe(false); seen.add(id); }
    expect([...seen].sort()).toEqual(Object.keys(plan.labs.stages).sort());
  });
  it("session lab tags only reference known stages", () => {
    for (const s of plan.sessions) for (const id of s.lab) expect(plan.labs.stages[id], `session ${s.d}`).toBeTruthy();
  });
  it("every lab month names its stages and the checklist has ten items", () => {
    for (const m of plan.months) if (m.lab) for (const id of m.lab.stages) expect(plan.labs.stages[id].months).toContain(m.id);
    expect(plan.labs.common.check).toHaveLength(10);
  });
  it("Learn exercises no longer describe the replaced Beacon tasks app in the lab months", () => {
    const stale = /Beacon|\/projects\/|\btasks?\b.*(comment|label)/;
    for (const s of plan.sessions) {
      if (s.ty !== "Learn" || !["M04", "M05", "M06", "M07", "M08"].includes(s.m)) continue;
      expect(stale.test(s.what), `session ${s.d}: ${s.what.slice(0, 120)}`).toBe(false);
    }
  });
  it("row-level security is taught in a Learn session before the stage that uses it", () => {
    const learn = plan.sessions.filter((s) => s.ty === "Learn" && s.m <= "M05").map((s) => s.what).join("\n");
    expect(/ROW LEVEL SECURITY/.test(learn)).toBe(true);
  });
  it("stages with a prerequisite gap say so", () => {
    for (const id of ["K1", "J0a", "J1", "J4", "J5", "A2", "A4"]) expect(plan.labs.stages[id].gap, id).toBeTruthy();
  });
  it("extension stages E1–E3 sit in buffer weeks and say to catch up first", () => {
    for (const [id, m] of [["E1", "M18"], ["E2", "M21"], ["E3", "M24"]] as const) {
      const st = plan.labs.stages[id];
      expect(st.sessions.length, id).toBeGreaterThanOrEqual(3);
      for (const d of st.sessions) {
        const s = plan.sessions[d - 1];
        expect(s.ty).toBe("Buffer");
        expect(s.m).toBe(m);
        expect(s.what).toMatch(/catch up first/i);
      }
    }
  });
});
