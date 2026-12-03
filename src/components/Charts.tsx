import { useWidth } from "../lib/hooks";

/** Cumulative sessions done over calendar time, with the 1-a-day reference pace dashed. */
export function CumulativeChart({ data }: { data: { date: string; total: number }[] }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const H = 260, L = 36, R = 12, T = 16, B = 26;
  if (!data.length) return <div ref={ref} className="empty">Your progress line appears after your first completed session.</div>;
  const n = data.length, last = data[n - 1].total;
  const span = Math.max(n, 14); // early on, show a two-week frame so one day isn't a full-width block
  const ymax = Math.max(7, Math.ceil(Math.max(last, span) * 1.1));
  const iw = Math.max(1, W - L - R), ih = H - T - B;
  const X = (i: number) => L + (iw * i) / (span - 1);
  const Y = (v: number) => T + ih - (ih * v) / ymax;
  let area = `M${X(0)},${Y(0)}`;
  data.forEach((p, i) => (area += `L${X(i)},${Y(p.total)}`));
  area += `L${X(n - 1)},${Y(0)}Z`;
  const ticks = [0, Math.round(ymax / 2), ymax];
  const fmt = (s: string) => { const [, m, d] = s.split("-"); return `${+d}/${+m}`; };
  return (
    <div ref={ref} className="fig">
      {W > 0 && (
        <svg width={W} height={H}>
          {ticks.map((v) => (
            <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="var(--line)" /><text x={L - 6} y={Y(v) + 4} textAnchor="end">{v}</text></g>
          ))}
          <path d={area} fill="var(--acc)" opacity={0.9} />
          <line x1={X(0)} y1={Y(1)} x2={X(span - 1)} y2={Y(span)} stroke="var(--mut)" strokeDasharray="5 4" strokeWidth={1.5} />
          <text x={L} y={H - 6}>{fmt(data[0].date)}</text>
          {n > 1 && <text x={X(n - 1)} y={H - 6} textAnchor={n === span ? "end" : "middle"}>{fmt(data[n - 1].date)}</text>}
          <text x={Math.max(L + 60, X(n - 1) - 4)} y={Math.max(14, Y(last) - 8)} textAnchor="end" className="strong">{last} done</text>
        </svg>
      )}
    </div>
  );
}

export function WeeklyBars({ data, target }: { data: { label: string; hours: number }[]; target: number }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const H = 260, L = 28, R = 8, T = 18, B = 26;
  const ymax = Math.max(target + 2, ...data.map((d) => d.hours));
  const iw = Math.max(1, W - L - R), ih = H - T - B, bw = iw / data.length;
  const Y = (v: number) => T + ih - (ih * v) / ymax;
  return (
    <div ref={ref} className="fig">
      {W > 0 && (
        <svg width={W} height={H}>
          <line x1={L} x2={W - R} y1={Y(0)} y2={Y(0)} stroke="var(--line)" />
          {data.map((d, i) => (
            <g key={i}>
              <rect x={L + i * bw + bw * 0.18} y={Y(d.hours)} width={bw * 0.64} height={Math.max(0, Y(0) - Y(d.hours))} rx={2} fill="var(--acc)" />
              {d.hours > 0 && <text x={L + i * bw + bw / 2} y={Y(d.hours) - 4} textAnchor="middle">{d.hours}</text>}
              {(W >= 520 || i % 2 === 1) && <text x={L + i * bw + bw / 2} y={H - 6} textAnchor="middle">{d.label}</text>}
            </g>
          ))}
          <line x1={L} x2={W - R} y1={Y(target)} y2={Y(target)} stroke="var(--hard)" strokeDasharray="4 4" />
          <text x={L - 6} y={Y(target) + 4} textAnchor="end">{target}</text>
        </svg>
      )}
    </div>
  );
}
