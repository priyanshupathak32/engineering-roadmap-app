import { useState } from "react";
import { go } from "../lib/hooks";
import { leetcodeUrl } from "../lib/plan";
import { monthCompletion, nextSession, rowStatus, setRow } from "../lib/progress";
import { dayStatus, nextDay } from "../lib/studyday";
import { update, useStore } from "../lib/store";
import { Linkify, TYPE_LABEL } from "../lib/text";
import { DayCard } from "../components/DayCard";
import { ProblemList } from "../components/SessionCard";
import { Bar, Dot, HRow, Kpi, usePlan } from "../components/ui";

export function PlanView({ week }: { week?: number }) {
  const plan = usePlan();
  const { state } = useStore();
  const next = nextDay(state, plan.days);
  const w = Math.min(104, Math.max(1, week ?? next?.wk ?? 104));
  const [open, setOpen] = useState<number | null>(null);
  const days = plan.days.filter((x) => x.wk === w);
  const s0 = plan.session((w - 1) * 7 + 1);
  const month = plan.months.find((m) => m.id === s0.m)!;
  const done = days.filter((x) => dayStatus(state, x) === 2).length;
  return (
    <div className="stack">
      <header className="pagehead">
        <div>
          <p className="eyebrow">{month.id} · {month.title}</p>
          <h1>Week {w} of 104</h1>
          <p className="mut">{done} of {days.length} study days done · week {s0.wm} of the month</p>
        </div>
        <div className="btns">
          <button className="btn xs" disabled={w <= 1} onClick={() => { setOpen(null); go(`plan/${w - 1}`); }}>◀ Previous</button>
          <button className="btn xs" onClick={() => { setOpen(null); go("plan"); }}>Current week</button>
          <button className="btn xs" disabled={w >= 104} onClick={() => { setOpen(null); go(`plan/${w + 1}`); }}>Next ▶</button>
        </div>
      </header>
      <label className="field">
        <span className="lbl">Jump to month</span>
        <select value={month.id} onChange={(e) => { setOpen(null); go(`plan/${Math.ceil(plan.monthStart[e.target.value] / 7)}`); }}>
          {plan.months.map((m) => <option key={m.id} value={m.id}>{m.id} · {m.title}</option>)}
        </select>
      </label>
      <div className="list">
        {days.map((x) => {
          const isOpen = open === x.n;
          return (
            <div key={x.n}>
              <button className={`li${isOpen ? " sel" : ""}`} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : x.n)}>
                <Dot s={dayStatus(state, x)} current={next?.n === x.n} />
                <span className="li-t"><b>Study day {x.n}</b> <span className="mut sm">· day {x.idx} · {x.parts.map((p) => `session ${p.d}${p.scope === "dsa" ? " (DSA half)" : p.scope === "build" ? " (build half)" : ""}`).join(" + ")}</span><br />{x.parts.map((p) => TYPE_LABEL[plan.session(p.d).ty] ?? plan.session(p.d).ty).join(" + ")} · {plan.session(x.parts[0].d).task}</span>
                <span className="mut sm">{isOpen ? "Close" : "Open"}</span>
              </button>
              {isOpen && <div className="inset"><DayCard day={x} /></div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Roadmap() {
  const plan = usePlan();
  const { state } = useStore();
  return (
    <div className="stack">
      <header className="pagehead"><div><h1>Roadmap</h1><p className="mut">24 months. The four lab projects are built in the build half of study day 5; Beacon hosts them from M09. Items complete themselves when their session is done.</p></div></header>
      <div className="mcards">
        {plan.months.map((m) => {
          const c = monthCompletion(plan, state, m.id);
          return (
            <a key={m.id} className="mcard" href={`#/month/${m.id}`}>
              <span className="mut sm">{m.id} · {m.phase} · {m.ver}</span>
              <h3>{m.title}</h3>
              <Bar value={c.done} total={c.total} />
              <span className="mut sm">{c.done} of {c.total} items</span>
            </a>
          );
        })}
      </div>
      <section className="panel">
        <h3>How the projects grow</h3>
        <div className="list">
          {plan.proj.map((p) => (
            <div className="li static" key={p.v}><span className="chip">{p.v}</span><span className="li-t sm"><b>{p.months}</b> · {p.what}<br /><span className="mut">{p.why}</span></span><span /></div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function MonthView({ id, row }: { id: string; row?: string }) {
  const plan = usePlan();
  const { state } = useStore();
  const i = plan.months.findIndex((m) => m.id === id);
  if (i < 0) return <Roadmap />;
  const m = plan.months[i];
  return (
    <div className="stack">
      <div className="btns">
        <a className="btn xs" href="#/roadmap">All months</a>
        {i > 0 && <a className="btn xs" href={`#/month/${plan.months[i - 1].id}`}>◀ {plan.months[i - 1].id}</a>}
        {i < 23 && <a className="btn xs" href={`#/month/${plan.months[i + 1].id}`}>{plan.months[i + 1].id} ▶</a>}
        <a className="btn xs" href={`#/plan/${Math.ceil(plan.monthStart[m.id] / 7)}`}>Open in plan</a>
      </div>
      <header><p className="eyebrow">{m.id} · {m.phase} · {m.ver}</p><h1>{m.title}</h1></header>
      <div className="two">
        <div className="zone"><b>Focus.</b> {m.focus}<br /><b>Milestone.</b> {m.ms}{m.lab && <><br /><b>Labs.</b> {m.lab.note}{m.lab.stages.map((sid) => <a key={sid} className="chip link" style={{ marginLeft: 6 }} href={`#/lab/${plan.labs.stages[sid]?.lab}/${sid}`}>{sid}</a>)}</>}</div>
        <div className="zone sm"><b>Builds on.</b> {m.dep}<br /><b>Unlocks.</b> {m.unl}</div>
      </div>
      {m.secs.filter((s) => s.rows.length).map((sec) => {
        const done = sec.rows.filter((r) => rowStatus(state, r) === 2).length;
        return (
          <section className="panel" key={sec.k}>
            <div className="panel-head"><h3>{sec.label}</h3><span className="mut sm">{done}/{sec.rows.length}</span></div>
            {sec.rows.map((r) => {
              const z = rowStatus(state, r);
              const rn = r.id.split(":")[1];
              return (
                <details key={r.id} open={row === rn} id={`row-${rn}`} ref={(el) => { if (el && row === rn) el.scrollIntoView({ block: "center" }); }}>
                  <summary>
                    <Dot s={z} />
                    <span className="li-t"><b>{r.topic}</b> <span className="mut sm">· {r.lane}{r.tier !== "Core" ? ` · ${r.tier}` : ""}</span></span>
                    <span className="mut sm nowrap">{r.day ? `Session ${r.day}` : "Self-paced"}</span>
                  </summary>
                  <div className="dbody">
                    {r.why && <p><b>Why it matters.</b> {r.why}</p>}
                    {r.sub && <p><b>Details.</b> <Linkify text={r.sub} /></p>}
                    {r.ex && <p><b>Practice.</b> <Linkify text={r.ex} /></p>}
                    {r.ev && <div className="zone"><b>Evidence.</b> <Linkify text={r.ev} /></div>}
                    {r.dep && <p className="mut sm">Builds on → unlocks: {r.dep}</p>}
                    {r.res && <p className="sm res">Resources: <Linkify text={r.res} /></p>}
                    {r.day ? (
                      <a className="btn xs" href={`#/session/${r.day}`}>Open session {r.day}</a>
                    ) : (
                      <div className="btns">
                        {(["Not started", "In progress", "Done"] as const).map((t, v) => (
                          <button key={t} className={`btn xs${z === v ? " on" : ""}`} onClick={() => update((s) => setRow(s, r.id, v as 0 | 1 | 2))}>{t}</button>
                        ))}
                      </div>
                    )}
                  </div>
                </details>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

export function DSA() {
  const plan = usePlan();
  const { state } = useStore();
  const [filter, setFilter] = useState<"all" | "open" | "hint">("all");
  const judge = plan.probs.filter((p) => leetcodeUrl(p));
  const solved = judge.filter((p) => state.probs[p.id]);
  const hinted = judge.filter((p) => state.probs[p.id]?.st === 2);
  const curMonth = plan.session(nextSession(state) ?? 728).m;
  const keep = (id: string) => filter === "all" || (filter === "open" && !state.probs[id]) || (filter === "hint" && state.probs[id]?.st === 2);
  return (
    <div className="stack">
      <header className="pagehead"><div><h1>DSA</h1><p className="mut">Patterns follow the NeetCode roadmap order. Names open the problem on LeetCode.</p></div>
        <div className="btns"><a className="btn xs" href="https://neetcode.io/roadmap" target="_blank" rel="noopener noreferrer">NeetCode roadmap</a><a className="btn xs" href="https://neetcode.io/practice" target="_blank" rel="noopener noreferrer">NeetCode 150</a></div></header>
      <div className="kpis"><Kpi value={solved.length} label={`of ${judge.length} solved`} /><Kpi value={hinted.length} label="needed help (in review)" /><Kpi value={judge.length - solved.length} label="to go" /></div>
      <div className="split">
        <section className="panel main-col">
          <div className="btns seg" role="group" aria-label="Filter">
            {(["all", "open", "hint"] as const).map((k) => <button key={k} className={`btn xs${filter === k ? " on" : ""}`} onClick={() => setFilter(k)}>{k === "all" ? "All" : k === "open" ? "Unsolved" : "Needed help"}</button>)}
          </div>
          {plan.months.map((m) => {
            const ps = plan.probs.filter((p) => p.m === m.id && keep(p.id));
            if (!ps.length) return null;
            const weeks = [...new Set(ps.map((p) => p.w))];
            return (
              <details key={m.id} open={m.id === curMonth}>
                <summary><Dot s={ps.every((p) => !leetcodeUrl(p) || state.probs[p.id]) ? 2 : 0} /><span className="li-t"><b>{m.id}</b> · {m.dsa}</span><span className="mut sm">{ps.filter((p) => state.probs[p.id]).length}/{ps.filter((p) => leetcodeUrl(p)).length}</span></summary>
                <div className="dbody">
                  {weeks.map((w) => {
                    const q = ps.filter((p) => p.w === w);
                    return <div key={w}><div className="lbl">Week {w} · {q[0].pat}</div><ProblemList ids={q.map((p) => p.id)} /></div>;
                  })}
                </div>
              </details>
            );
          })}
        </section>
        <aside className="panel">
          <h3>Solved by month</h3>
          {plan.months.map((m) => {
            const ps = judge.filter((p) => p.m === m.id);
            return <HRow key={m.id} label={<span title={m.dsa}>{m.id} · {m.dsa}</span>} value={ps.filter((p) => state.probs[p.id]).length} total={ps.length} />;
          })}
        </aside>
      </div>
    </div>
  );
}

export function Pathways() {
  const plan = usePlan();
  return (
    <div className="stack">
      <header className="pagehead"><div><h1>Learning pathways</h1><p className="mut">Where each discipline appears across the 24 months, in learning order.</p></div></header>
      <section className="panel">
        {plan.paths.map((p) => (
          <details key={p.name}>
            <summary><span className="chip">{p.tier}</span><span className="li-t"><b>{p.name}</b></span><span className="mut sm">{p.months}</span></summary>
            <div className="dbody"><p>{p.prog}</p><p className="mut">Used in the capstone for: {p.cap}</p>{/^M\d\d$/.test(p.first) && <a className="btn xs" href={`#/month/${p.first}`}>Start at {p.first}</a>}</div>
          </details>
        ))}
      </section>
    </div>
  );
}
