import { useEffect, useRef, useState } from "react";
import { go, useTimer } from "../lib/hooks";
import { askCoach, coachPrompt, type CoachKind } from "../lib/coach";
import { leetcodeUrl } from "../lib/plan";
import { isTwoHour, markSession, sessionStatus, toggleProblem } from "../lib/progress";
import { loadNotes, saveNote, update, useStore } from "../lib/store";
import { sliceDone, sliceWhat, type Scope } from "../lib/studyday";
import { Linkify, TYPE_LABEL } from "../lib/text";
import type { AppState, Rating } from "../lib/types";
import { toast, usePlan } from "./ui";

const RATING_LABEL = ["easy", "ok", "hard"];

export function ProblemList({ ids }: { ids: string[] }) {
  const plan = usePlan();
  const { state } = useStore();
  return (
    <div className="probs">
      {ids.map((id) => {
        const p = plan.probById[id];
        const v = state.probs[id]?.st ?? 0;
        const url = leetcodeUrl(p);
        return (
          <div className="prob" key={id}>
            {url ? (
              <button className={`tick${v ? " on" : ""}`} aria-pressed={!!v} aria-label={`Mark ${p.title} solved`}
                onClick={() => update((s) => toggleProblem(s, id, 1, new Date()))}>{v ? "✓" : ""}</button>
            ) : <span className="tick ghost" />}
            <div className="pt">
              {url ? <a href={url} target="_blank" rel="noopener noreferrer">{p.title}</a> : <span>{p.title}</span>}
              {p.opt && <span className="mut sm"> · optional</span>}
            </div>
            {url && (
              <button className={`btn xs${v === 2 ? " on" : ""}`} aria-pressed={v === 2} title="Solved, but I needed the full walkthrough. It comes back for review."
                onClick={() => update((s) => toggleProblem(s, id, 2, new Date()))}>needed help</button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function restore(s: AppState, d: number, prev: AppState): AppState {
  const k = String(d);
  const next: AppState = { ...s, s: { ...s.s }, rev: { ...s.rev } };
  if (prev.s[k]) next.s[k] = prev.s[k]; else delete next.s[k];
  if (prev.rev[k]) next.rev[k] = prev.rev[k]; else delete next.rev[k];
  return next;
}

function Timer({ d, minutes }: { d: number; minutes: number }) {
  const t = useTimer(d, minutes);
  const mm = String(Math.floor(t.left / 60)).padStart(2, "0"), ss = String(t.left % 60).padStart(2, "0");
  return (
    <div className="timer-row">
      <span className={`timer${t.left === 0 ? " over" : ""}`} aria-live="off">{mm}:{ss}</span>
      <button className="btn" onClick={t.toggle}>{t.running ? "Pause" : t.usedMinutes ? "Resume" : "Start timer"}</button>
      {(t.running || t.usedMinutes > 0) && <button className="btn xs" onClick={t.reset}>Reset</button>}
      {t.left === 0 && <span className="mut sm">Time's up. Write where you stopped, then mark it.</span>}
    </div>
  );
}

function Coach({ d }: { d: number }) {
  const plan = usePlan();
  const s = plan.session(d);
  const [out, setOut] = useState<{ kind: CoachKind; text: string; busy: boolean } | null>(null);
  const ctl = useRef<AbortController | null>(null);
  useEffect(() => () => ctl.current?.abort(), []);
  useEffect(() => setOut(null), [d]);
  const run = async (kind: CoachKind) => {
    ctl.current?.abort();
    ctl.current = new AbortController();
    setOut({ kind, text: "Thinking…", busy: true });
    try {
      const text = await askCoach(coachPrompt(kind, s, (s.pr ?? []).map((id) => plan.probById[id].title)), ctl.current.signal);
      setOut({ kind, text, busy: false });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setOut({ kind, text: (e as Error).message, busy: false });
    }
  };
  return (
    <div>
      <div className="lbl">Coach <span className="mut">(optional · your Gemini key)</span></div>
      <div className="btns">
        <button className="btn xs" onClick={() => run("explain")}>Teach me this</button>
        {!!s.pr?.length && <button className="btn xs" onClick={() => run("solve")}>Walk me through it</button>}
        <button className="btn xs" onClick={() => run("quiz")}>Quiz me</button>
      </div>
      {out && <div className="coach" aria-busy={out.busy}>{out.text}</div>}
    </div>
  );
}

function Notes({ d, month }: { d: number; month: string }) {
  const [text, setText] = useState("");
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let live = true;
    setLoaded(false);
    loadNotes(month).then((o) => { if (live) { setText(o[d] ?? ""); setLoaded(true); } });
    return () => { live = false; };
  }, [d, month]);
  return (
    <div>
      <label className="lbl" htmlFor={`note-${d}`}>Notes · where you stopped, links, numbers</label>
      <textarea id={`note-${d}`} value={text} disabled={!loaded} placeholder={loaded ? "e.g. stopped at step 2 · repo link · timings" : "Loading…"}
        onChange={(e) => { setText(e.target.value); saveNote(month, d, e.target.value); }} />
    </div>
  );
}

const SCOPE_LABEL: Record<Scope, string> = { all: "", dsa: "DSA half · about 30 min", build: "Build half · about 90 min" };

/**
 * One session. `scope` shows only one half of a "DSA + Build" Saturday session.
 * `embedded` is used inside a study day, which has a single timer and a single "mark day done" button.
 * `slot` is the minutes this session gets of the study day (Learn topics share it).
 */
export function SessionCard({ d, full, scope = "all", embedded, slot = 60 }: { d: number; full?: boolean; scope?: Scope; embedded?: boolean; slot?: number }) {
  const plan = usePlan();
  const { state } = useStore();
  const s = plan.session(d);
  const st = sessionStatus(state, d);
  const rating = state.s[d]?.r;
  const minutes = isTwoHour(s) ? 120 : 60;
  const topicRows = s.ty === "Learn" ? s.keys.map((k) => plan.rowById[k]).filter(Boolean) : [];
  const topics = topicRows.length && topicRows.length === s.keys.length && topicRows.every((r) => r.sec === "A") ? topicRows : null;
  const steps = sliceWhat(s.what, scope).map((l) => l.replace(/^(•|\d+\))\s*/, ""));
  const doneText = sliceDone(s.done, scope);
  const timerUsed = (() => { try { const t = JSON.parse(localStorage.getItem("roadmap-timer") ?? "null"); return t && t.d === d ? Math.round((t.usedBefore + (t.startedAt ? (Date.now() - t.startedAt) / 1000 : 0)) / 60) : 0; } catch { return 0; } })();

  const mark = (v: 0 | 1 | 2, r?: Rating) => {
    const before = state;
    update((x) => markSession(x, d, v, { rating: r, minutes: timerUsed >= 5 ? timerUsed : minutes, today: new Date() }));
    if (v === 2) {
      try { const t = JSON.parse(localStorage.getItem("roadmap-timer") ?? "null"); if (t && t.d === d) localStorage.removeItem("roadmap-timer"); } catch { /* ignore */ }
      toast(`Session ${d} done${r === 2 ? " · it'll come back for review" : ""}.`, () => update((x) => restore(x, d, before)));
    }
  };

  return (
    <article className="card">
      <div className="chips">
        <span className={`chip${st === 2 ? " acc" : ""}`}>{st === 2 ? `Done · ${RATING_LABEL[rating ?? 1]}` : st === 1 ? "In progress" : "Not started"}</span>
        <span className="chip">{TYPE_LABEL[s.ty] ?? s.ty} · {s.t}</span>
        <span className="chip">Session {d} of 728</span>
        {scope !== "all" && <span className="chip acc">{SCOPE_LABEL[scope]}</span>}
        <button className="chip link" onClick={() => go(`month/${s.m}`)}>{s.m} · week {s.wm}</button>
        {scope !== "dsa" && s.lab.map((id) => plan.labs.stages[id] && <button key={id} className="chip link" onClick={() => go(`lab/${plan.labs.stages[id].lab}/${id}`)}>Lab {id} · {plan.labs.stages[id].name}</button>)}
      </div>
      <h2>{s.task}</h2>

      {topics ? (
        <section className="topics">
          {topics.map((r, i) => (
            <div className="topic" key={r.id}>
              <div className="topic-h"><span className="n">{i + 1}</span><h3>{r.topic}</h3><span className="mut sm">{r.lane} · about {Math.round(slot / topics.length)} min</span>{r.tier !== "Core" && <span className="chip">{r.tier}</span>}</div>
              {r.sub && <div className="kv"><span>Learn</span><span><Linkify text={r.sub} /></span></div>}
              {r.ex && <div className="kv"><span>Practice</span><span><Linkify text={r.ex} /></span></div>}
              {r.ev && <div className="kv done"><span>Done when</span><span><Linkify text={r.ev} /></span></div>}
              {r.res && <div className="kv sm res"><span>Resources</span><span><Linkify text={r.res} /></span></div>}
            </div>
          ))}
          <p className="mut sm">Read for about 40% of the time, practise for the rest, then close everything and write a 5-line summary from memory.</p>
        </section>
      ) : (
        <section>
          <div className="lbl">What to do</div>
          <ol className="steps">{steps.map((l, i) => <li key={i}><Linkify text={l} /></li>)}</ol>
        </section>
      )}

      {scope === "dsa" && <p className="mut sm">The build half of this session is on study day 5 of the week. This session gets ticked there.</p>}
      {scope === "build" && <p className="mut sm">The DSA half was on study day 3. This session gets ticked when day 5 is marked done.</p>}

      {!!s.pr?.length && scope !== "build" && (
        <section>
          <div className="lbl">Problems · read the brute force, then the pattern, then the full solution. Write time and space, run it, explain it back in one sentence.</div>
          <ProblemList ids={s.pr} />
        </section>
      )}

      {!topics && <section className="zone"><div className="lbl">Done when</div><Linkify text={doneText} /></section>}
      {!topics && s.res && s.res !== "—" && <section className="sm res"><span className="lbl inline">Resources </span><Linkify text={s.res} /></section>}

      {full && !embedded && <Timer d={d} minutes={minutes} />}

      {!embedded && <section>
        <div className="lbl">Mark this session</div>
        <div className="btns">
          <button className={`btn${st === 2 && rating === 0 ? " on" : ""}`} onClick={() => mark(2, 0)}>Done · easy</button>
          <button className={`btn pri${st === 2 && rating === 1 ? " on" : ""}`} onClick={() => mark(2, 1)}>Done</button>
          <button className={`btn${st === 2 && rating === 2 ? " on" : ""}`} onClick={() => mark(2, 2)}>Done · hard</button>
          {st !== 1 && st !== 2 && <button className="btn" onClick={() => mark(1)}>In progress</button>}
          {st !== 0 && <button className="btn xs" onClick={() => mark(0)}>Clear</button>}
        </div>
        <p className="mut sm">“Done · hard” brings it back for a 10-minute recall after 3, 10 and 30 days.</p>
      </section>}

      <Notes d={d} month={s.m} />
      {full && <Coach d={d} />}

      {!!s.keys.length && (
        <p className="mut sm">Full detail:{" "}
          {s.keys.map((k, i) => { const [m, r] = k.split(":"); return <span key={k}>{i ? " · " : ""}<a href={`#/month/${m}/${r}`}>{m} item {r}</a></span>; })}
        </p>
      )}
    </article>
  );
}
