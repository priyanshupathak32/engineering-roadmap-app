import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bar, Dot, HRow, toast, usePlan } from "../components/ui";
import { labStats, LAB_CHECKS, stageStats, toggleLab } from "../lib/progress";
import { loadNotes, saveNoteKey, update, useStore } from "../lib/store";
import { Linkify } from "../lib/text";
import type { LabItem, LabStage } from "../lib/types";

const Bullets = ({ items }: { items: string[] }) => (
  <ul className="bul">{items.map((x, i) => <li key={i}><Linkify text={x} /></li>)}</ul>
);

function CopyBox({ title, text }: { title: string; text: string }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast(`${title} copied.`);
    } catch {
      toast("Copy isn't available here. Select the text and copy it by hand.");
    }
  };
  return (
    <div className="copybox">
      <div className="panel-head"><h4>{title}</h4><button className="btn xs" onClick={copy}>Copy</button></div>
      <pre>{text}</pre>
    </div>
  );
}

function Ticks({ prefix, items, label }: { prefix: string; items: string[]; label: string }) {
  const { state } = useStore();
  return (
    <div className="probs" role="group" aria-label={label}>
      {items.map((t, i) => {
        const key = `${prefix}${i}`;
        const on = !!state.lab[key];
        return (
          <div className="prob" key={key}>
            <button className={`tick${on ? " on" : ""}`} aria-pressed={on} aria-label={`${on ? "Untick" : "Tick"}: ${t}`} onClick={() => update((s) => toggleLab(s, key))}>{on ? "✓" : ""}</button>
            <span className={on ? "mut" : ""}>{t}</span>
            <span />
          </div>
        );
      })}
    </div>
  );
}

function Journal({ stage }: { stage: string }) {
  const [text, setText] = useState("");
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let live = true;
    loadNotes("labs").then((o) => { if (live) { setText(o[stage] ?? ""); setLoaded(true); } });
    return () => { live = false; };
  }, [stage]);
  return (
    <div>
      <label className="lbl" htmlFor={`jr-${stage}`}>Engineering journal · decisions, failed approaches, benchmark numbers</label>
      <textarea id={`jr-${stage}`} value={text} disabled={!loaded} placeholder="What you chose and why; what broke; the numbers." onChange={(e) => { setText(e.target.value); saveNoteKey("labs", stage, e.target.value); }} />
    </div>
  );
}

const KV = ({ k, children }: { k: string; children: ReactNode }) => <div className="kv"><span>{k}</span><span>{children}</span></div>;

function StageCard({ stage, open }: { stage: LabStage; open: boolean }) {
  const plan = usePlan();
  const { state } = useStore();
  const ss = stageStats(stage, state);
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (open) ref.current?.scrollIntoView({ block: "start" }); }, [open]);
  const sessions = stage.sessions.map((d) => plan.session(d));
  return (
    <details ref={ref} open={open} id={`stage-${stage.id}`}>
      <summary>
        <Dot s={ss.status} />
        <span className="li-t"><b>{stage.id} · {stage.name}</b> <span className="mut sm">· {stage.months.length ? stage.months.join(", ") : "stretch, unscheduled"}{stage.core ? "" : stage.lab === "E" ? " · Extension (buffer week, if on track)" : " · Stretch"}</span></span>
        <span className="mut sm nowrap">{ss.sessionsTotal ? `${ss.sessionsDone}/${ss.sessionsTotal} sessions · ` : ""}{ss.checks}/{LAB_CHECKS}</span>
      </summary>
      <div className="dbody stage">
        {sessions.length > 0 && (
          <div className="chips">
            {sessions.map((s) => <a key={s.d} className="chip link" href={`#/session/${s.d}`}>Session {s.d} · {s.m} wk {s.wm}{s.ty === "Challenge" ? " · challenge" : ""}</a>)}
          </div>
        )}
        <KV k="Invariant"><b>{stage.inv}.</b> <span className="mut sm">Write this in your own words before coding.</span></KV>
        {stage.gap && <div className="kv gap"><span>Read first</span><span>{stage.gap} <span className="mut sm">No Learn session covers this before the stage starts.</span></span></div>}
        {stage.learn.length > 0 && <KV k="Learn first">{stage.learn.join(" · ")}</KV>}
        {stage.designs.length > 0 && <KV k="Sketch">{stage.designs.join("  /  ")}</KV>}
        {stage.build && <KV k="Build"><Bullets items={stage.build} /></KV>}
        {stage.rows && <KV k="Plan"><Bullets items={stage.rows.map((r) => `${r.topic}: ${r.sub}${r.ex ? " → " + r.ex : ""}`)} /></KV>}
        {stage.tests && <KV k="Try to break">{stage.tests}</KV>}
        {stage.bench && <KV k="Measure">{stage.bench}</KV>}
        <div className="kv done"><span>Exit when</span><span><Bullets items={stage.exit} /></span></div>
        {stage.adr && <KV k="ADR">{stage.adr}</KV>}
        {stage.failures.length > 0 && (
          <KV k="Failure labs">
            <Bullets items={stage.failures.map((f) => `${f.topic} (failure lab, session ${f.d}) — ${f.brk}. ${f.inv}.`)} />
          </KV>
        )}
        {stage.integration.length > 0 && (
          <KV k="Integration">
            <Bullets items={stage.integration.map((f) => `${f.topic} (session ${f.d}) — ${f.sub}`)} />
          </KV>
        )}
        <p className="mut sm">Source: {stage.pdf}.</p>
        <div>
          <p className="lbl">Stage completion · tick each when true</p>
          <Ticks prefix={`${stage.id}:`} items={plan.labs.common.check} label={`${stage.id} stage completion`} />
        </div>
        <Journal stage={stage.id} />
      </div>
    </details>
  );
}

export function Labs() {
  const plan = usePlan();
  const { state } = useStore();
  const c = plan.labs.common;
  return (
    <div className="stack">
      <header className="pagehead"><div><h1>Labs</h1><p className="mut">Four independent systems projects, built stage by stage in the build half of study day 5 each week.</p></div></header>
      <section className="zone"><Bullets items={c.how} /></section>
      <div className="mcards">
        {plan.labs.items.map((l) => {
          const s = labStats(plan, l, state);
          return (
            <a key={l.id} className="mcard" href={`#/lab/${l.id}`}>
              <span className="mut sm">{l.months} · {l.repo}</span>
              <h3>{l.name}</h3>
              <p className="sm">{l.tagline}</p>
              <Bar value={s.sessionsDone} total={s.sessionsTotal} />
              <span className="mut sm">{s.sessionsDone}/{s.sessionsTotal} build sessions · {s.stagesComplete}/{s.stagesTotal} stages complete</span>
            </a>
          );
        })}
      </div>
      <section className="panel">
        <div className="panel-head"><h3>The method for every stage</h3></div>
        <ol className="bul num">{c.workflow.map((x, i) => <li key={i}>{x}</li>)}</ol>
        <p className="mut sm">{c.cadence}</p>
      </section>
      <section className="panel">
        <div className="panel-head"><h3>Ten questions to answer at every milestone</h3></div>
        <ol className="bul num">{c.review.map((x, i) => <li key={i}>{x}</li>)}</ol>
      </section>
      <section className="panel">
        <div className="panel-head"><h3>How the four fit together</h3></div>
        <p>{c.integration}</p>
        <div className="panel-head"><h3>Interview stories you should be able to tell</h3></div>
        <Bullets items={c.stories} />
      </section>
      <section className="panel">
        <div className="panel-head"><h3>Templates</h3></div>
        <div className="three">
          <CopyBox title="Stage completion" text={c.stagetpl} />
          <CopyBox title="ADR" text={c.adr} />
          <CopyBox title="Benchmark record" text={c.bench} />
        </div>
      </section>
      <section className="panel">
        <div className="panel-head"><h3>Staying free of cost</h3></div>
        <Bullets items={c.free} />
      </section>
    </div>
  );
}

export function LabView({ id, stage }: { id: string; stage?: string }) {
  const plan = usePlan();
  const { state } = useStore();
  const i = plan.labs.items.findIndex((l) => l.id === id);
  if (i < 0) return <Labs />;
  const lab: LabItem = plan.labs.items[i];
  const s = labStats(plan, lab, state);
  const c = plan.labs.common;
  return (
    <div className="stack">
      <div className="btns">
        <a className="btn xs" href="#/labs">All labs</a>
        {i > 0 && <a className="btn xs" href={`#/lab/${plan.labs.items[i - 1].id}`}>◀ {plan.labs.items[i - 1].name}</a>}
        {i < plan.labs.items.length - 1 && <a className="btn xs" href={`#/lab/${plan.labs.items[i + 1].id}`}>{plan.labs.items[i + 1].name} ▶</a>}
      </div>
      <header><p className="eyebrow">{lab.months} · repo: {lab.repo}</p><h1>{lab.name}</h1><p>{lab.tagline}</p></header>
      <div className="two">
        <div className="zone"><b>Goal.</b> {lab.goal}<br /><br /><b>Why it matters.</b> {lab.why}</div>
        <div className="zone sm">
          <b>Progress.</b>
          <HRow label="Build sessions" value={s.sessionsDone} total={s.sessionsTotal} />
          <HRow label="Stages complete" value={s.stagesComplete} total={s.stagesTotal} />
          {s.repoTotal > 0 && <HRow label="Repository standard" value={s.repo} total={s.repoTotal} />}
        </div>
      </div>
      <section className="panel">
        <div className="panel-head"><h3>What “done” looks like</h3></div>
        <Bullets items={lab.done} />
        {lab.stack && <p className="sm"><b>Free stack.</b> {lab.stack}</p>}
        {lab.build_one_demo && <p className="sm"><b>Scope.</b> {lab.build_one_demo}</p>}
      </section>
      {lab.theory.length > 0 && (
        <section className="panel">
          <div className="panel-head"><h3>Theory to settle before you start</h3></div>
          <Bullets items={lab.theory} />
        </section>
      )}
      <section className="panel">
        <div className="panel-head"><h3>Stages</h3><span className="mut sm">Open a stage for its invariant, build steps, failure labs and checklist</span></div>
        {lab.stages.map((sid) => plan.labs.stages[sid] && <StageCard key={sid} stage={plan.labs.stages[sid]} open={stage === sid} />)}
      </section>
      {lab.stretch.length > 0 && (
        <section className="panel">
          <div className="panel-head"><h3>Stretch</h3><span className="mut sm">Not scheduled. Use buffer weeks or time after M24.</span></div>
          {lab.stretch.map((sid) => plan.labs.stages[sid] && <StageCard key={sid} stage={plan.labs.stages[sid]} open={stage === sid} />)}
        </section>
      )}
      {lab.avoid && lab.avoid.length > 0 && (
        <section className="panel"><div className="panel-head"><h3>What not to overbuild</h3></div><Bullets items={lab.avoid} /></section>
      )}
      {lab.id !== "E" && <section className="panel">
        <div className="panel-head"><h3>Repository standard</h3><span className="mut sm">{s.repo}/{s.repoTotal}</span></div>
        <Ticks prefix={`${lab.id}:r`} items={c.repo} label={`${lab.name} repository standard`} />
      </section>}
      <section className="zone"><b>Resume-quality evidence.</b> {lab.resume}</section>
    </div>
  );
}
