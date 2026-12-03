import { go } from "../lib/hooks";
import { answerReview, nextSession, reviewsDue, sessionStatus, stats, TOTAL_SESSIONS } from "../lib/progress";
import { update, useStore } from "../lib/store";
import { fmtDate } from "../lib/text";
import { PlanGrid } from "../components/PlanGrid";
import { SessionCard } from "../components/SessionCard";
import { Dot, Kpi, usePlan } from "../components/ui";

export function Today({ pinned }: { pinned?: number }) {
  const plan = usePlan();
  const { state } = useStore();
  const today = new Date();
  const next = nextSession(state);
  const d = pinned ?? next ?? TOTAL_SESSIONS;
  const s = plan.session(d);
  const month = plan.months.find((m) => m.id === s.m)!;
  const st = stats(state, today);
  const weekStart = (s.wk - 1) * 7 + 1;
  const due = reviewsDue(state, today);
  const isNext = d === next;

  return (
    <div className="stack">
      <header className="pagehead">
        <div>
          <p className="eyebrow">{next === null ? "Plan complete" : isNext ? "Up next" : `Viewing session ${d}`}</p>
          <h1>Week {s.wk} · session {d}</h1>
          <p className="mut">{month.id} · {month.title} · week {s.wm} of the month</p>
        </div>
        <div className="btns">
          {!isNext && next !== null && <button className="btn" onClick={() => go("")}>Back to up next</button>}
          <button className="btn xs" disabled={d <= 1} onClick={() => go(`session/${d - 1}`)} aria-label="Previous session">◀ Previous</button>
          <button className="btn xs" disabled={d >= TOTAL_SESSIONS} onClick={() => go(`session/${d + 1}`)} aria-label="Next session">Next ▶</button>
        </div>
      </header>

      {st.skipped > 0 && isNext && (
        <div className="alert">You marked later sessions done but left {st.skipped} earlier one{st.skipped > 1 ? "s" : ""} open. Up next is the earliest unfinished session, so nothing gets lost.</div>
      )}
      {next === null && <div className="alert ok">All 728 sessions done. Time for the engineering defence and the job you prepared for.</div>}

      <div className="split">
        <div className="main-col"><SessionCard d={d} full /></div>
        <aside className="stack">
          <section className="panel">
            <div className="panel-head"><h3>All 728 sessions</h3><span className="mut sm">{st.done} done</span></div>
            <PlanGrid state={state} current={next} />
            <div className="legend"><span><i className="acc" />Done</span><span><i className="acc2" />In progress</span><span><i className="fut" />To do</span><span><i className="buf" />Catch-up week</span></div>
          </section>
          <div className="kpis">
            <Kpi value={st.done} label="sessions done" />
            <Kpi value={st.streak} label="day streak" />
            <Kpi value={Math.round(st.minutes / 60)} label="hours logged" />
            <Kpi value={st.perWeek} label="sessions / week (last 4 weeks)" />
          </div>
          {st.projectedFinish && st.remaining > 0 && (
            <p className="mut sm">At your recent pace you'll finish around <b>{fmtDate(st.projectedFinish)}</b>. The plan is designed for 7 sessions a week.</p>
          )}
          <section className="panel">
            <div className="panel-head"><h3>This week</h3><span className="mut sm">week {s.wk} of 104</span></div>
            <div className="list">
              {Array.from({ length: 7 }, (_, i) => weekStart + i).map((x) => {
                const xs = plan.session(x);
                return (
                  <button key={x} className={`li${x === d ? " sel" : ""}`} onClick={() => go(x === next ? "" : `session/${x}`)}>
                    <Dot s={sessionStatus(state, x)} current={x === next} />
                    <span className="li-t"><b>{x}</b> · {xs.task}</span>
                    <span className="mut sm nowrap">{xs.t}</span>
                  </button>
                );
              })}
            </div>
          </section>
          {due.length > 0 && (
            <section className="panel">
              <div className="panel-head"><h3>Reviews due</h3><span className="mut sm">{due.length}</span></div>
              <p className="mut sm">Things you found hard. Redo each from memory for about 10 minutes.</p>
              <div className="list">
                {due.slice(0, 6).map(([k]) => {
                  const isP = k.startsWith("p:");
                  const title = isP ? plan.probById[k.slice(2)]?.title : plan.session(Number(k))?.task;
                  return (
                    <div className="li static" key={k}>
                      <Dot s={1} />
                      <span className="li-t sm">{isP ? "Problem" : `Session ${k}`} · {title}</span>
                      <span className="btns nowrap">
                        <button className="btn xs" onClick={() => update((x) => answerReview(x, k, true, new Date()))}>Remembered</button>
                        <button className="btn xs" onClick={() => update((x) => answerReview(x, k, false, new Date()))}>Still shaky</button>
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
