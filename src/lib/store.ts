// Single source of truth for progress. Writes are debounced and serialized; remote snapshots are
// ignored while a local change is still unsaved, so a slow network can never undo a click.
import { useSyncExternalStore } from "react";
import type { AppState } from "./types";
import { emptyState, migrate } from "./progress";
import { firebase } from "./cloud";

const LOCAL_KEY = "roadmap-state-v2";
const LEGACY_KEY = "roadmap-state-v1";
const notesKey = (m: string) => `roadmap-notes-${m}`;

export type SyncState = "local" | "loading" | "saving" | "saved" | "offline" | "error";

interface Snapshot {
  state: AppState;
  sync: SyncState;
  ready: boolean;
}

let snap: Snapshot = { state: emptyState(), sync: "loading", ready: false };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const set = (patch: Partial<Snapshot>) => {
  snap = { ...snap, ...patch };
  emit();
};

let uid: string | null = null;
let unsubscribeRemote: (() => void) | null = null;
let dirty = false;
let saving = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | null = null;

function readLocal(): AppState | null {
  try {
    const raw = localStorage.getItem(LOCAL_KEY) ?? localStorage.getItem(LEGACY_KEY);
    return raw ? migrate(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}
function writeLocal(s: AppState) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(s));
  } catch {
    /* storage full or blocked: cloud copy still saves */
  }
}

/** Local mode: the browser is the only copy. */
export function startLocal() {
  set({ state: readLocal() ?? emptyState(), sync: "local", ready: true });
}

/** Cloud mode: Firestore document users/{uid}/data/state, live-synced, offline-capable. */
export async function startCloud(userId: string) {
  stopCloud();
  uid = userId;
  const local = readLocal();
  set({ state: local ?? emptyState(), sync: "loading", ready: false });
  const { db } = await firebase();
  const { doc, onSnapshot } = await import("firebase/firestore");
  const ref = doc(db, "users", userId, "data", "state");
  let first = true;
  unsubscribeRemote = onSnapshot(
    ref,
    { includeMetadataChanges: true },
    (s) => {
      if (dirty) return;
      if (s.exists()) {
        const remote = migrate(s.data());
        writeLocal(remote);
        set({ state: remote, ready: true, sync: s.metadata.fromCache ? "offline" : "saved" });
      } else if (!s.metadata.fromCache) {
        // First sign-in on a fresh database: upload whatever this browser already had.
        if (first && local && Object.keys(local.s).length) update(() => local);
        set({ ready: true, sync: "saved" });
      } else set({ ready: true, sync: "offline" });
      first = false;
    },
    () => set({ ready: true, sync: "error" }),
  );
}

export function stopCloud() {
  unsubscribeRemote?.();
  unsubscribeRemote = null;
  uid = null;
}

async function flush() {
  if (!uid) return;
  if (saving) {
    again = true;
    return;
  }
  saving = true;
  set({ sync: "saving" });
  try {
    const { db } = await firebase();
    const { doc, setDoc } = await import("firebase/firestore");
    await setDoc(doc(db, "users", uid, "data", "state"), JSON.parse(JSON.stringify(snap.state)));
    set({ sync: navigator.onLine ? "saved" : "offline" });
  } catch {
    set({ sync: "error" });
  }
  saving = false;
  if (again) {
    again = false;
    void flush();
  } else dirty = false;
}

/** Apply a pure update; persists locally at once and to the cloud after a short pause. */
export function update(fn: (s: AppState) => AppState) {
  const next = fn(snap.state);
  if (next === snap.state) return;
  set({ state: next });
  writeLocal(next);
  if (!uid) return;
  dirty = true;
  if (timer) clearTimeout(timer);
  timer = setTimeout(flush, 400);
}

export function replaceAll(s: AppState) {
  update(() => migrate(s));
}

export function useStore() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snap,
  );
}

// ---------- notes: one document per month, loaded on demand ----------
const notesCache: Record<string, Record<string, string>> = {};
const notesTimers: Record<string, ReturnType<typeof setTimeout>> = {};

export async function loadNotes(month: string): Promise<Record<string, string>> {
  if (notesCache[month]) return notesCache[month];
  let o: Record<string, string> = {};
  try {
    o = JSON.parse(localStorage.getItem(notesKey(month)) ?? "{}");
  } catch {
    o = {};
  }
  if (uid) {
    try {
      const { db } = await firebase();
      const { doc, getDoc } = await import("firebase/firestore");
      const s = await getDoc(doc(db, "users", uid, "data", `notes-${month}`));
      if (s.exists()) o = { ...o, ...(s.data() as Record<string, string>) };
    } catch {
      /* offline: keep the local copy */
    }
  }
  notesCache[month] = o;
  return o;
}

export const saveNote = (month: string, session: number, text: string) => saveNoteKey(month, String(session), text);

/** Notes live in one document per group ("M05", or "labs"); key is a session number or a stage id. */
export function saveNoteKey(month: string, key: string, text: string) {
  notesCache[month] = { ...(notesCache[month] ?? {}), [key]: text };
  clearTimeout(notesTimers[month]);
  notesTimers[month] = setTimeout(async () => {
    const data = notesCache[month];
    try {
      localStorage.setItem(notesKey(month), JSON.stringify(data));
    } catch {
      /* ignore */
    }
    if (!uid) return;
    try {
      const { db } = await firebase();
      const { doc, setDoc } = await import("firebase/firestore");
      await setDoc(doc(db, "users", uid, "data", `notes-${month}`), data);
    } catch {
      set({ sync: "error" });
    }
  }, 700);
}

export async function allNotes(months: string[]) {
  const out: Record<string, Record<string, string>> = {};
  for (const m of months) out[m] = await loadNotes(m);
  return out;
}
