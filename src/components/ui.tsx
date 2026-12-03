import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { PlanIndex } from "../lib/plan";

export const PlanCtx = createContext<PlanIndex | null>(null);
export const usePlan = () => {
  const p = useContext(PlanCtx);
  if (!p) throw new Error("plan not loaded");
  return p;
};

export const Dot = ({ s, current }: { s: 0 | 1 | 2; current?: boolean }) => (
  <span className={`dot s${s}${current ? " cur" : ""}`} aria-label={s === 2 ? "done" : s === 1 ? "in progress" : "not started"} />
);

export const Bar = ({ value, total, tone }: { value: number; total: number; tone?: "hard" }) => (
  <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={value}>
    <i style={{ width: `${total ? Math.round((100 * value) / total) : 0}%` }} className={tone} />
  </div>
);

export const Kpi = ({ value, label }: { value: ReactNode; label: string }) => (
  <div className="kpi"><b>{value}</b><span>{label}</span></div>
);

export function HRow({ label, value, total, tone }: { label: ReactNode; value: number; total: number; tone?: "hard" }) {
  return (
    <div className="hrow"><span className="hl">{label}</span><Bar value={value} total={total} tone={tone} /><span className="v">{value}/{total}</span></div>
  );
}

// ---------- toasts with undo ----------
type Toast = { id: number; text: string; undo?: () => void };
let push: ((t: Omit<Toast, "id">) => void) | null = null;
export const toast = (text: string, undo?: () => void) => push?.({ text, undo });

export function Toasts() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    let n = 0;
    push = (t) => {
      const id = ++n;
      setItems((x) => [...x.slice(-2), { ...t, id }]);
      setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 6000);
    };
    return () => { push = null; };
  }, []);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {items.map((t) => (
        <div className="toast" key={t.id}>
          <span>{t.text}</span>
          {t.undo && <button className="link" onClick={() => { t.undo!(); setItems((x) => x.filter((i) => i.id !== t.id)); }}>Undo</button>}
        </div>
      ))}
    </div>
  );
}
