import { useWidth, go } from "../lib/hooks";
import { sessionStatus, TOTAL_SESSIONS } from "../lib/progress";
import type { AppState } from "../lib/types";
import { usePlan } from "./ui";

/** The whole plan as 728 squares: 104 weeks across, 7 sessions down, wrapped into strips. */
export function PlanGrid({ state, current }: { state: AppState; current: number | null }) {
  const plan = usePlan();
  const [ref, W] = useWidth<HTMLDivElement>();
  const cols = W >= 880 ? 52 : 26;
  const strips = 104 / cols;
  const cell = W ? Math.min(22, W / cols) : 0;
  const gap = 20;
  const H = Math.ceil(strips * (7 * cell + gap));
  const rects = [];
  if (W) {
    for (let d = 1; d <= TOTAL_SESSIONS; d++) {
      const w = Math.ceil(d / 7), k = (d - 1) % 7;
      const r = Math.floor((w - 1) / cols), c = (w - 1) % cols;
      const s = sessionStatus(state, d);
      const fill = s === 2 ? "var(--acc)" : s === 1 ? "var(--acc2)" : plan.bufferWeeks.has(w) ? "var(--buf)" : "var(--fut)";
      rects.push(
        <rect key={d} x={c * cell + 1} y={r * (7 * cell + gap) + gap - 4 + k * cell + 1} width={cell - 2} height={cell - 2} rx={2}
          fill={fill} stroke={d === current ? "var(--ink)" : undefined} strokeWidth={d === current ? 2 : undefined}
          onClick={() => go(`session/${d}`)} style={{ cursor: "pointer" }}>
          <title>{`Session ${d} · ${plan.session(d).task}`}</title>
        </rect>,
      );
    }
  }
  const labels = W
    ? Object.entries(plan.monthStart).map(([m, d]) => {
        const w = Math.ceil(d / 7), r = Math.floor((w - 1) / cols), c = (w - 1) % cols;
        return <text key={m} x={c * cell + 1} y={r * (7 * cell + gap) + gap - 8}>{m}</text>;
      })
    : null;
  return (
    <div ref={ref} className="gridfig">
      {W > 0 && (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="All 728 sessions; filled squares are done">
          {labels}
          {rects}
        </svg>
      )}
    </div>
  );
}
