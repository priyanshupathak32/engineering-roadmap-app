import { go } from "../lib/hooks";
import { answerReview, reviewsDue, stats } from "../lib/progress";
import { dayStatus, daysDone, nextDay } from "../lib/studyday";
import { update, useStore } from "../lib/store";
import { fmtDate, TYPE_LABEL } from "../lib/text";
import { DayCard } from "../components/DayCard";
import { PlanGrid } from "../components/PlanGrid";
import { Dot, Kpi, usePlan } from "../components/ui";

export function Today({ pinnedDay }: { pinnedDay?: number }) {
  const plan = usePlan();
  const { state } = useStore();
  const today = new Date();
  const next = nextDay(state, plan.days);
  const day = pinnedDay ? plan.day(pinnedDay) : next ?? plan.days[plan.days.length - 1];
  const first = plan.session(day.parts[0].d);
  const month = plan.months.find((m) => m.id === first.m)!;
  const st = stats(state, today);
  const weekDays = plan.days.filter((x) => x.wk === day.wk);
  const due = reviewsDue(state, today);
  const isNext = next !== null && day.n === next.n;
  const nextSessionNo = next ? next.own[0] : null;

  return (
    <div className="stack">
      <header className="pagehead">
        <div>
          <p className="eyebrow">{next === null ? "Plan complete" : isNext ? "Up next" : `Viewing study day ${day.n}`}</p>
          <h1>Study day {day.n} · week {day.wk}</h1>
          <p className="mut">{month.id} · {month.title} · week {first.wm} of the month · {day.parts.map((p) => `session ${p.d}${p.scope === "dsa" ? " (DSA half)" : p.scope === "build" ? " (build half)" : ""}`).join(" + ")}</p>
        </div>
        <div className="btns">
          {!isNext && next !== null && <button className="btn" onClick={() => go("")}>Back to up next</button>}
          <button className="btn xs" disabled={day.n <= 1} onClick={() => go(`day/${day.n - 1}`)} aria-label="Previous study day">◀ Previous</button>
          <button className="btn xs" disabled={day.n >= plan.days.length} onClick={() => go(`day/${day.n + 1}`)} aria-label="Next study day">Next ▶</button>
        </div>
      </header>

      {st.skipped > 0 && isNext && (
        <div className="alert">You marked later sessions done but left {st.skipped} earlier one{st.skipped > 1 ? "s" : ""} open. Up next is the earliest unfinished study day, so nothing gets lost. Weekday holidays are fine: the next study day just starts where you left off.</div>
      )}
      {next === null && <div className="alert ok">All 728 sessions done. Time for the engineering defence and the job you prepared for.</div>}

      <div className="split">
        <div className="main-col"><DayCard day={day} full /></div>
        <aside className="stack">
          <section className="panel">
            <div className="panel-head"><h3>All 728 sessions</h3><span className="mut sm">{st.done} done</span></div>
            <PlanGrid state={state} current={nextSessionNo} />
            <div className="legend"><span><i className="acc" />Done</span><span><i className="acc2" />In progress</span><span><i className="fut" />To do</span><span><i className="buf" />Catch-up week</span></div>
          </section>
          <div className="kpis">
            <Kpi value={daysDone(state, plan.days)} label={`study days done of ${plan.days.length}`} />
            <Kpi value={st.done} label="sessions done" />
            <Kpi value={st.streak} label="study-day streak (Mon–Fri)" />
            <Kpi value={Math.round(st.minutes / 60)} label="hours logged" />
          </div>
          {st.projectedFinish && st.remaining > 0 && (
            <p className="mut sm">At your recent pace you'll finish around <b>{fmtDate(st.projectedFinish)}</b>. The plan holds its 24-month finish at 5 study days a week (7 sessions folded into 5 days). Nothing to make up on weekends.</p>
          )}
          <section className="panel">
            <div className="panel-head"><h3>This week</h3><span className="mut sm">week {day.wk} of 104 · 5 study days</span></div>
            <div className="list">
              {weekDays.map((x) => (
                <button key={x.n} className={`li${x.n === day.n ? " sel" : ""}`} onClick={() => go(next && x.n === next.n ? "" : `day/${x.n}`)}>
                  <Dot s={dayStatus(state, x)} current={next?.n === x.n} />
                  <span className="li-t"><b>Day {x.idx}</b> · {x.parts.map((p) => { const s = plan.session(p.d); return `${TYPE_LABEL[s.ty] ?? s.ty}${p.scope === "dsa" ? " (DSA)" : p.scope === "build" ? " (build)" : ""}`; }).join(" + ")}<br /><span className="mut sm">{x.parts.map((p) => plan.session(p.d).task.split(":")[0]).join(" · ")}</span></span>
                  <span className="mut sm nowrap">{x.own.length > 1 ? `S${x.own.join("+")}` : `S${x.own[0]}`}</span>
                </button>
              ))}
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
