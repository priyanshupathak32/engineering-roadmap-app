import { Component, useEffect, useState, type ReactNode } from "react";
import type { User } from "firebase/auth";
import { cloudEnabled, isAllowed, watchAuth } from "./lib/cloud";
import { useRoute } from "./lib/hooks";
import { loadPlan, type PlanIndex } from "./lib/plan";
import { startCloud, startLocal, stopCloud, useStore, type SyncState } from "./lib/store";
import { PlanCtx, Toasts } from "./components/ui";
import { Today } from "./views/Today";
import { DSA, MonthView, Pathways, PlanView, Roadmap } from "./views/Browse";
import { Progress, Settings, SignIn } from "./views/Account";
import { LabView, Labs } from "./views/Labs";

const NAV = [
  ["", "Today"], ["plan", "Plan"], ["roadmap", "Roadmap"], ["labs", "Labs"], ["dsa", "DSA"], ["progress", "Progress"], ["paths", "Pathways"], ["settings", "Settings"],
] as const;

const SYNC_TEXT: Record<SyncState, string> = {
  local: "Saved in this browser", loading: "Syncing…", saving: "Saving…", saved: "Saved", offline: "Offline · will sync", error: "Not saved · check connection",
};

type Auth = { phase: "loading" | "out" | "denied" | "in" | "local"; user: User | null };

export function App() {
  const [plan, setPlan] = useState<PlanIndex | null>(null);
  const [planErr, setPlanErr] = useState("");
  const [kb, setKb] = useState(0);
  const [auth, setAuth] = useState<Auth>({ phase: cloudEnabled ? "loading" : "local", user: null });
  const route = useRoute();
  const { sync, ready } = useStore();

  useEffect(() => {
    loadPlan(setKb).then(setPlan).catch((e) => setPlanErr(String(e.message ?? e)));
  }, []);

  useEffect(() => {
    if (!cloudEnabled) { startLocal(); return; }
    let unsub: (() => void) | undefined;
    watchAuth((u) => {
      if (!u) { stopCloud(); setAuth({ phase: "out", user: null }); return; }
      if (!isAllowed(u)) { stopCloud(); setAuth({ phase: "denied", user: u }); return; }
      setAuth({ phase: "in", user: u });
      void startCloud(u.uid);
    }).then((f) => (unsub = f)).catch(() => setAuth({ phase: "out", user: null }));
    return () => unsub?.();
  }, []);

  if (auth.phase === "out") return <SignIn />;
  if (auth.phase === "denied") return <SignIn denied email={auth.user?.email} />;
  if (planErr) return <div className="boot">Couldn't load the plan ({planErr}). Check your connection and reload.</div>;
  if (!plan || auth.phase === "loading" || !ready) return <div className="boot">Loading your plan{kb ? ` · ${kb} KB` : ""}…</div>;

  const [view, a, b] = route;
  let page: ReactNode;
  let active = view ?? "";
  if (view === "session" && a) { page = <Today pinnedDay={plan.dayOf(Math.min(728, Math.max(1, Number(a) || 1))).n} />; active = ""; }
  else if (view === "day" && a) { page = <Today pinnedDay={Math.min(plan.days.length, Math.max(1, Number(a) || 1))} />; active = ""; }
  else if (view === "plan") page = <PlanView week={a ? Number(a) : undefined} />;
  else if (view === "roadmap") page = <Roadmap />;
  else if (view === "month" && a) { page = <MonthView id={a} row={b} />; active = "roadmap"; }
  else if (view === "labs") page = <Labs />;
  else if (view === "lab" && a) { page = <LabView id={a} stage={b} />; active = "labs"; }
  else if (view === "dsa") page = <DSA />;
  else if (view === "progress") page = <Progress />;
  else if (view === "paths") page = <Pathways />;
  else if (view === "settings") page = <Settings email={auth.user?.email ?? null} />;
  else { page = <Today />; active = ""; }

  return (
    <PlanCtx.Provider value={plan}>
      <header className="top">
        <div className="top-in">
          <a className="brand" href="#/">Engineering Roadmap</a>
          <span className={`sync ${sync}`}>{SYNC_TEXT[sync]}</span>
        </div>
        <nav className="top-in" aria-label="Main">
          {NAV.map(([k, t]) => <a key={k} href={`#/${k}`} className={active === k ? "on" : ""} aria-current={active === k ? "page" : undefined}>{t}</a>)}
        </nav>
      </header>
      <main className="wrap"><ErrorBoundary key={route.join("/")}>{page}</ErrorBoundary></main>
      <Toasts />
    </PlanCtx.Provider>
  );
}

class ErrorBoundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  render() {
    if (this.state.err) return <div className="alert">Something went wrong on this page ({this.state.err.message}). Your progress is safe. <a href="#/">Go to Today</a></div>;
    return this.props.children;
  }
}
