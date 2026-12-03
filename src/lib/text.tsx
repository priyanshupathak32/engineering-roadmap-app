import type { ReactNode } from "react";

// Turns bare domains in resource text ("docs.python.org/3/tutorial") into links. React escapes everything else.
const TLD = "com|org|io|dev|net|ai|sh|app|guide|gov\\.in|in|edu|co|info|me|so|tech|rs|xyz";
const RE = new RegExp(`\\b((?:https?://)?(?:[a-z0-9-]+\\.)+(?:${TLD})(?:/[^\\s·|,;)]*)?)`, "gi");

export function Linkify({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(RE)) {
    const i = m.index ?? 0;
    if (i > last) out.push(text.slice(last, i));
    const raw = m[0].replace(/[.]+$/, "");
    const url = "https://" + raw.replace(/^https?:\/\//, "");
    out.push(<a key={i} href={url} target="_blank" rel="noopener noreferrer">{raw}</a>);
    last = i + raw.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

export const TYPE_LABEL: Record<string, string> = {
  Learn: "Learn", Practice: "Practice", DSA: "DSA", "DSA + Build": "DSA + Build",
  "Integrate & revise": "Integrate", "Month close": "Month close", Buffer: "Catch-up", Challenge: "Challenge",
};

export const fmtDate = (d: Date) => d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
