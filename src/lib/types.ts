export type Tier = "Core" | "Recommended" | "Optional" | string;

export interface Row {
  id: string; // "M05:12" — month sheet + original row number, stable across versions
  lane: string;
  topic: string;
  why: string;
  sub: string;
  ex: string;
  ev: string;
  dep: string;
  res: string;
  tier: Tier;
  day: number | null; // session that completes this row (null = optional, ticked by hand)
  dom: string; // discipline, for curriculum and DSA rows
}

export interface Section {
  k: string;
  label: string;
  rows: Row[];
}

export interface Month {
  id: string;
  title: string;
  phase: string;
  ver: string;
  focus: string;
  ms: string;
  dep: string;
  unl: string;
  skills: string;
  dsa: string;
  secs: Section[];
  lab?: { role: "beacon" | "lab" | "mixed" | "host"; stages: string[]; note: string };
}

export interface Session {
  d: number; // session number 1..728
  wk: number; // week 1..104
  wm: number; // week within its month
  dow: string; // slot in the weekly rhythm (Mon..Sun)
  m: string; // month id
  t: string; // "1 h" | "2 h"
  ty: string; // Learn, DSA, DSA + Build, Integrate & revise, Month close, Buffer, Challenge, Practice
  task: string;
  what: string;
  done: string;
  res: string;
  keys: string[];
  pr?: string[]; // DSA problem ids
  lab: string[]; // lab stage ids this session works on (empty if none)
}

export interface Problem {
  id: string;
  m: string;
  w: number;
  pat: string;
  title: string;
  q: string; // LeetCode search text; empty = an exercise, not a judge problem
  opt: boolean;
  day: number | null;
}

export interface Pathway {
  name: string;
  tier: string;
  months: string;
  prog: string;
  cap: string;
  first: string;
}

export interface ProjectStep {
  v: string;
  months: string;
  what: string;
  change: string;
  why: string;
}

export interface StageItem { d: number; topic: string; sub?: string; brk?: string; inv?: string; ev: string }
export interface LabStage {
  id: string;
  lab: string;
  name: string;
  pdf: string;
  core: boolean;
  learn: string[];
  inv: string;
  designs: string[];
  build?: string[];
  tests?: string;
  bench?: string;
  exit: string[];
  adr: string;
  gap?: string; // prerequisite no Learn session covers
  months: string[];
  sessions: number[];
  integration: StageItem[];
  failures: StageItem[];
  rows?: { topic: string; sub: string; ex: string; ev: string }[];
}
export interface LabItem {
  id: string;
  name: string;
  repo: string;
  months: string;
  tagline: string;
  goal: string;
  why: string;
  done: string[];
  stack: string;
  theory: string[];
  resume: string;
  avoid?: string[];
  build_one_demo?: string;
  stages: string[];
  stretch: string[];
}
export interface LabCommon {
  how: string[]; workflow: string[]; review: string[]; stories: string[]; check: string[]; repo: string[];
  adr: string; bench: string; stagetpl: string; free: string[]; integration: string; cadence: string;
}
export interface Labs { items: LabItem[]; stages: Record<string, LabStage>; order: string[]; common: LabCommon }

export interface Plan {
  labs: Labs;
  months: Month[];
  sessions: Session[];
  probs: Problem[];
  paths: Pathway[];
  proj: ProjectStep[];
  domains: string[];
}

export type Rating = 0 | 1 | 2; // easy, ok, hard

export interface SessionProgress {
  st: 1 | 2; // in progress, done
  r?: Rating;
  min?: number;
  at?: string; // YYYY-MM-DD the session was completed
}

export interface Review {
  stage: number;
  due: string; // YYYY-MM-DD
}

export interface AppState {
  v: 2;
  s: Record<string, SessionProgress>;
  rows: Record<string, 1 | 2>;
  probs: Record<string, { st: 1 | 2; at: string }>;
  rev: Record<string, Review>; // key: session number, or "p:<problemId>"
  lab: Record<string, 1>; // lab checklist ticks: "K1:3" (stage K1, item 3) or "K:r2" (repo standard item 2 of lab K)
}
