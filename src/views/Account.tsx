import { useRef, useState } from "react";
import { CumulativeChart, WeeklyBars } from "../components/Charts";
import { HRow, Kpi, toast, usePlan } from "../components/ui";
import { coachSettings, DEFAULT_MODEL, saveCoachSettings } from "../lib/coach";
import { cloudEnabled, signInWithGoogle, signOutUser } from "../lib/cloud";
import { cumulative, domainCompletion, emptyState, labStats, migrate, stats, weeklyHours } from "../lib/progress";
import { allNotes, replaceAll, update, useStore } from "../lib/store";
import { fmtDate } from "../lib/text";

export function Progress() {
  const plan = usePlan();
  const { state } = useStore();
  const today = new Date();
  const st = stats(state, today);
  const ratings = [0, 0, 0];
  Object.values(state.s).forEach((v) => { if (v.st === 2) ratings[v.r ?? 1]++; });
  const hard = Object.entries(state.s).filter(([, v]) => v.st === 2 && v.r === 2).map(([k]) => Number(k)).sort((a, b) => b - a).slice(0, 8);
  const headline = st.done === 0 ? "No sessions yet. Your first one is waiting." : `${st.done} of 728 sessions done · ${((st.done / 728) * 100).toFixed(st.done < 73 ? 1 : 0)}% of the plan`;
  return (
    <div className="stack">
      <header className="pagehead"><div><h1>{headline}</h1><p className="mut">Self-paced: Mon–Fri, about one hour a day. The 7 sessions of each plan week are folded into 5 study days, so the 24-month finish holds with no weekend study. No due dates.</p></div></header>
      <div className="kpis">
        <Kpi value={st.done} label="sessions done" />
        <Kpi value={`${Math.round(st.minutes / 60)} h`} label="logged" />
        <Kpi value={st.streak} label="study-day streak (Mon–Fri)" />
        <Kpi value={st.last7} label="sessions in the last 7 days" />
        <Kpi value={st.projectedFinish && st.remaining ? fmtDate(st.projectedFinish) : "—"} label={st.projectedFinish ? "finish at recent pace" : "finish estimate after 2 weeks"} />
      </div>
      <div className="two">
        <section className="panel"><div className="panel-head"><h3>Sessions done over time</h3></div><CumulativeChart data={cumulative(state, today)} />
          <div className="legend"><span><i className="acc" />Done</span><span><i className="mutline" />One a day</span></div></section>
        <section className="panel"><div className="panel-head"><h3>Hours per week</h3><span className="mut sm">last 12 weeks</span></div><WeeklyBars data={weeklyHours(state, today, 12)} target={5} />
          <div className="legend"><span><i className="acc" />Logged</span><span><i className="hardline" />5 h plan</span></div></section>
      </div>
      <div className="two">
        <section className="panel"><div className="panel-head"><h3>Completion by discipline</h3><span className="mut sm">curriculum + DSA items</span></div>
          {domainCompletion(plan, state).map((x) => <HRow key={x.name} label={x.name} value={x.done} total={x.total} />)}</section>
        <section className="panel">
          <div className="panel-head"><h3>Lab projects</h3><span className="mut sm">build sessions</span></div>
          {plan.labs.items.map((l) => { const s = labStats(plan, l, state); return <a key={l.id} href={`#/lab/${l.id}`} style={{ textDecoration: "none", color: "inherit" }}><HRow label={l.name} value={s.sessionsDone} total={s.sessionsTotal} /></a>; })}
        </section>
      </div>
      <div className="two">
        <section className="panel stack">
          <div><div className="panel-head"><h3>How sessions felt</h3></div>
            {["Easy", "OK", "Hard"].map((t, i) => <HRow key={t} label={t} value={ratings[i]} total={Math.max(1, st.done)} tone={i === 2 ? "hard" : undefined} />)}</div>
          <div><div className="panel-head"><h3>Recently hard</h3></div>
            {hard.length ? <div className="list">{hard.map((d) => <a key={d} className="li" href={`#/session/${d}`}><span className="chip hard">hard</span><span className="li-t sm">Session {d} · {plan.session(d).task}</span><span /></a>)}</div>
              : <p className="mut sm">Sessions you mark “Done · hard” show up here and in your review queue.</p>}
          </div>
        </section>
      </div>
    </div>
  );
}

export function Settings({ email }: { email: string | null }) {
  const plan = usePlan();
  const { state, sync } = useStore();
  const cs = coachSettings();
  const [key, setKey] = useState(cs.key);
  const [model, setModel] = useState(cs.model);
  const [confirm, setConfirm] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const exportAll = async () => {
    const notes = await allNotes([...plan.months.map((m) => m.id), "labs"]);
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), state, notes }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `roadmap-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const importFile = async (f: File) => {
    try {
      const o = JSON.parse(await f.text());
      const next = migrate(o.state ?? o);
      replaceAll(next);
      toast(`Imported ${Object.keys(next.s).length} sessions.`);
    } catch {
      toast("That file isn't a backup from this app.");
    }
  };

  return (
    <div className="stack narrow">
      <header className="pagehead"><div><h1>Settings</h1></div></header>
      <section className="panel stack">
        <h3>Account and sync</h3>
        {cloudEnabled ? (
          <>
            <p>Signed in as <b>{email}</b>. Progress and notes sync to your own Firebase database, which only this account can read or write. Changes made offline sync when you reconnect.</p>
            <p className="mut sm">Sync status: {sync}</p>
            <div className="btns"><button className="btn" onClick={() => signOutUser()}>Sign out</button></div>
          </>
        ) : (
          <p>Local mode: progress is saved in this browser only. Add Firebase settings (see README) to sign in and sync across devices.</p>
        )}
      </section>
      <section className="panel stack">
        <h3>Coach (optional)</h3>
        <p className="mut sm">Uses your own free Google Gemini API key from aistudio.google.com. The key is stored only in this browser, so enter it on each device.</p>
        <label className="field"><span className="lbl">Gemini API key</span><input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} /></label>
        <label className="field"><span className="lbl">Model</span><input value={model} onChange={(e) => setModel(e.target.value)} placeholder={DEFAULT_MODEL} /></label>
        <div className="btns"><button className="btn" onClick={() => { saveCoachSettings(key, model || DEFAULT_MODEL); toast("Coach settings saved on this device."); }}>Save</button></div>
      </section>
      <section className="panel stack">
        <h3>Backup</h3>
        <p className="mut sm">Download everything (progress and notes) as a file, or restore from one.</p>
        <div className="btns">
          <button className="btn" onClick={exportAll}>Download backup</button>
          <button className="btn" onClick={() => file.current?.click()}>Restore from file…</button>
          <input ref={file} type="file" accept="application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ""; }} />
        </div>
      </section>
      <section className="panel stack">
        <h3>Start over</h3>
        {confirm ? (
          <div className="alert">This clears every completed session, rating, problem and review. Notes are kept. A backup first is a good idea.
            <div className="btns" style={{ marginTop: 10 }}>
              <button className="btn danger" onClick={() => { const before = state; update(() => emptyState()); setConfirm(false); toast("Progress cleared.", () => update(() => before)); }}>Clear progress</button>
              <button className="btn xs" onClick={() => setConfirm(false)}>Cancel</button>
            </div>
          </div>
        ) : <button className="btn" onClick={() => setConfirm(true)}>Clear all progress…</button>}
      </section>
    </div>
  );
}

export function SignIn({ denied, email }: { denied?: boolean; email?: string | null }) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="signin">
      <div className="signin-card">
        <svg width="44" height="44" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#1240e0" /><g fill="#fff"><rect x="12" y="12" width="10" height="10" rx="2" /><rect x="27" y="12" width="10" height="10" rx="2" /><rect x="12" y="27" width="10" height="10" rx="2" /><rect x="42" y="12" width="10" height="10" rx="2" opacity=".45" /><rect x="27" y="27" width="10" height="10" rx="2" opacity=".45" /><rect x="42" y="27" width="10" height="10" rx="2" opacity=".45" /><rect x="12" y="42" width="10" height="10" rx="2" opacity=".45" /><rect x="27" y="42" width="10" height="10" rx="2" opacity=".45" /><rect x="42" y="42" width="10" height="10" rx="2" opacity=".45" /></g></svg>
        <h1>Engineering Roadmap</h1>
        {denied ? (
          <>
            <p><b>{email}</b> doesn't have access to this app.</p>
            <button className="btn" onClick={() => signOutUser()}>Use another account</button>
          </>
        ) : (
          <>
            <p className="mut">728 sessions, one at a time. Sign in to continue where you left off.</p>
            <button className="btn pri wide" disabled={busy} onClick={async () => { setBusy(true); setErr(""); try { await signInWithGoogle(); } catch (e) { setErr((e as Error).message); } setBusy(false); }}>
              {busy ? "Opening Google…" : "Sign in with Google"}
            </button>
            {err && <p className="alert sm">{err}</p>}
          </>
        )}
      </div>
    </div>
  );
}
