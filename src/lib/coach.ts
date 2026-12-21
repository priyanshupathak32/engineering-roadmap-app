// Optional AI coach using the learner's own Google Gemini API key (free tier), kept in this browser only.
import type { Session } from "./types";

const KEY = "roadmap-gemini-key";
const MODEL = "roadmap-gemini-model";
export const DEFAULT_MODEL = "gemini-2.5-flash";

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } },
  set: (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* ignore */ } },
};
export const coachSettings = () => ({ key: ls.get(KEY), model: ls.get(MODEL) || DEFAULT_MODEL });
export const saveCoachSettings = (key: string, model: string) => { ls.set(KEY, key.trim()); ls.set(MODEL, model.trim()); };

export type CoachKind = "explain" | "solve" | "quiz";

// Teaching style (from Dec 2026): the coach teaches and gives complete, paste-ready code with explanations.
// The learner pastes, runs, predicts before running key commands, and explains the idea back at the end.
export function coachPrompt(kind: CoachKind, s: Session, problems: string[]) {
  const ctx = `Session: ${s.task}\nWhat to do:\n${s.what}\nDone when: ${s.done}`;
  if (kind === "solve")
    return `You are a DSA coach. For each problem: 1) restate it in one line, 2) show the brute force with its time and space complexity, 3) name the pattern and when it applies, 4) give the full optimal solution in Python with time and space complexity and a comment on each non-obvious line, 5) give one test case that breaks the naive version, 6) ask for a one-sentence explanation back. Plain text, code in plain indented blocks.\nProblems: ${problems.join("; ")}\n${ctx}`;
  if (kind === "quiz")
    return `Write 3 short questions that test real understanding of this study session (concepts and tradeoffs, not trivia), then a line "Answers:" followed by a concise answer to each. Plain text only.\n${ctx}`;
  return `You are a patient senior engineer teaching someone who has one focused hour after work. Teach the key ideas of this session: first a plain explanation, then why it matters in production, then the 3 or 4 subtopics. Give one concrete example from a real backend or AI system, and one command or code block they can paste and run, explained line by line. Plain text only.\n${ctx}`;
}

export async function askCoach(prompt: string, signal?: AbortSignal): Promise<string> {
  const { key, model } = coachSettings();
  if (!key) throw new Error("Add a free Gemini API key in Settings to use the coach.");
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }] }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  if (!res.ok) throw new Error(json.error?.message ?? `HTTP ${res.status}`);
  const text = (json.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
  if (!text) throw new Error("No answer came back. Try again.");
  return text;
}
