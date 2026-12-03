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

export type CoachKind = "explain" | "hint" | "quiz";

export function coachPrompt(kind: CoachKind, s: Session, problems: string[]) {
  const ctx = `Session: ${s.task}\nWhat to do:\n${s.what}\nDone when: ${s.done}`;
  if (kind === "hint")
    return `You are a DSA coach using a hints-first method. For each problem give three graded hints: Hint 1 names the pattern, Hint 2 the key data structure or invariant, Hint 3 an approach outline in words. Never give code or a full solution. End each with the target time and space complexity. Plain text only.\nProblems: ${problems.join("; ")}\n${ctx}`;
  if (kind === "quiz")
    return `Write 4 short questions that test real understanding of this study session (concepts and tradeoffs, not trivia), then a line "Answers:" followed by a concise answer to each. Plain text only.\n${ctx}`;
  return `You are a patient senior engineer tutoring someone who has one focused hour after work. Explain the key ideas of this session simply, in under 220 words, with one concrete example from a real backend or AI system, then list the 3 things to focus on. Plain text only.\n${ctx}`;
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
