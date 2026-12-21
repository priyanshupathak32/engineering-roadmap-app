import { useTimer } from "../lib/hooks";
import { dayStatus, markStudyDay, DAY_MINUTES, type StudyDay } from "../lib/studyday";
import { update, useStore } from "../lib/store";
import { sessionStatus } from "../lib/progress";
import type { AppState, Rating } from "../lib/types";
import { SessionCard } from "./SessionCard";
import { toast, usePlan } from "./ui";

function DayTimer({ n }: { n: number }) {
  // The timer is keyed by an offset so it never collides with a session-number timer.
  const t = useTimer(100000 + n, DAY_MINUTES);
  const mm = String(Math.floor(t.left / 60)).padStart(2, "0"), ss = String(t.left % 60).padStart(2, "0");
  return (
    <div className="timer-row">
      <span className={`timer${t.left === 0 ? " over" : ""}`} aria-live="off">{mm}:{ss}</span>
      <button className="btn" onClick={t.toggle}>{t.running ? "Pause" : t.usedMinutes ? "Resume" : "Start 60-min timer"}</button>
      {(t.running || t.usedMinutes > 0) && <button className="btn xs" onClick={t.reset}>Reset</button>}
      {t.left === 0 && <span className="mut sm">Hour's up. Finish the core part, write down what rolls to the next day, then mark it.</span>}
    </div>
  );
}

function timerMinutes(n: number): number {
  try {
    const t = JSON.parse(localStorage.getItem("roadmap-timer") ?? "null");
    return t && t.d === 100000 + n ? Math.round((t.usedBefore + (t.startedAt ? (Date.now() - t.startedAt) / 1000 : 0)) / 60) : 0;
  } catch { return 0; }
}

function restoreAll(s: AppState, day: StudyDay, prev: AppState): AppState {
  const next: AppState = { ...s, s: { ...s.s }, rev: { ...s.rev } };
  for (const d of day.own) {
    const k = String(d);
    if (prev.s[k]) next.s[k] = prev.s[k]; else delete next.s[k];
    if (prev.rev[k]) next.rev[k] = prev.rev[k]; else delete next.rev[k];
  }
  return next;
}

/** One study day: the sessions (or session halves) to cover today, one timer, one "mark day done". */
export function DayCard({ day, full }: { day: StudyDay; full?: boolean }) {
  const plan = usePlan();
  const { state } = useStore();
  const st = dayStatus(state, day);
  const multi = day.parts.length > 1;
  const learn = day.parts.filter((p) => plan.session(p.d).ty === "Learn").length;
  const rating = state.s[day.own[0]]?.r;

  const mark = (v: 0 | 1 | 2, r?: Rating) => {
    const before = state;
    const used = timerMinutes(day.n);
    update((x) => markStudyDay(x, day, v, { rating: r, minutes: used >= 5 ? used : DAY_MINUTES, today: new Date() }));
    if (v === 2) {
      try { const t = JSON.parse(localStorage.getItem("roadmap-timer") ?? "null"); if (t && t.d === 100000 + day.n) localStorage.removeItem("roadmap-timer"); } catch { /* ignore */ }
      toast(`Study day ${day.n} done · ticked session${day.own.length > 1 ? "s" : ""} ${day.own.join(" + ")}${r === 2 ? " · it'll come back for review" : ""}.`, () => update((x) => restoreAll(x, day, before)));
    }
  };

  return (
    <div className="stack">
      {multi && (
        <div className="zone sm">
          <b>Today covers {day.parts.length} parts.</b> If the hour runs out, finish the core part, write down what rolls over, and carry it into the next study day. Failure labs are never dropped; trim revision and optional rows first.
        </div>
      )}
      {day.parts.map((p) => (
        <div key={`${p.d}-${p.scope}`}>
          {multi && <p className="eyebrow">Session {p.d} · {plan.session(p.d).dow}{p.scope === "dsa" ? " · DSA half" : p.scope === "build" ? " · build half" : ""}</p>}
          <SessionCard d={p.d} scope={p.scope} full={full} embedded slot={p.scope === "all" && plan.session(p.d).ty === "Learn" ? Math.round(DAY_MINUTES / Math.max(1, learn)) : DAY_MINUTES} />
        </div>
      ))}
      <article className="card">
        {full && <DayTimer n={day.n} />}
        <div className="lbl">Mark this study day</div>
        <div className="btns">
          <button className={`btn${st === 2 && rating === 0 ? " on" : ""}`} onClick={() => mark(2, 0)}>Day done · easy</button>
          <button className={`btn pri${st === 2 && rating === 1 ? " on" : ""}`} onClick={() => mark(2, 1)}>Day done</button>
          <button className={`btn${st === 2 && rating === 2 ? " on" : ""}`} onClick={() => mark(2, 2)}>Day done · hard</button>
          {st === 0 && <button className="btn" onClick={() => mark(1)}>In progress</button>}
          {st !== 0 && <button className="btn xs" onClick={() => mark(0)}>Clear</button>}
        </div>
        <p className="mut sm">
          Ticks session{day.own.length > 1 ? "s" : ""} {day.own.map((d, i) => <span key={d}>{i ? " + " : ""}<a href={`#/session/${d}`}>{d}</a></span>)} on the site.
          {" "}Status: {day.own.map((d) => `${d} ${["not started", "in progress", "done"][sessionStatus(state, d)]}`).join(" · ")}.
          {" "}“Hard” brings it back for a 10-minute recall after 3, 10 and 30 days.
        </p>
      </article>
    </div>
  );
}
