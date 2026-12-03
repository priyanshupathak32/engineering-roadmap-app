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

export interface Plan {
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
}
