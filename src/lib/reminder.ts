// Builds the daily reminder email. Pure: no I/O, so it is unit-tested and shared by scripts/send-reminder.ts.
import type { AppState, Plan } from "./types";
import { nextSession, reviewsDue, stats, ymd, TOTAL_SESSIONS } from "./progress";

export interface Reminder {
  subject: string;
  text: string;
  html: string;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * True when `now` falls inside the hours (IST, startHour inclusive, endHour exclusive) in which the reminder
 * may be sent. GitHub can start a scheduled run many hours late; a late run must not mail at 3 AM.
 */
export function withinSendWindow(now: Date, startHour = 9, endHour = 14): boolean {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" }).format(now));
  return hour >= startHour && hour < endHour;
}

export function buildReminder(plan: Plan, state: AppState, today: Date, appUrl = ""): Reminder {
  const next = nextSession(state);
  const st = stats(state, today);
  const due = reviewsDue(state, today);
  const doneToday = Object.values(state.s).some((v) => v.st === 2 && v.at === ymd(today));
  const probTitle = (id: string) => plan.probs.find((p) => p.id === id)?.title ?? id;
  const reviewTitle = (k: string) =>
    k.startsWith("p:") ? `Problem: ${probTitle(k.slice(2))}` : `Session ${k}: ${plan.sessions[Number(k) - 1]?.task ?? ""}`;

  const lines: string[] = [];
  const h: string[] = [];
  let subject: string;

  if (next === null) {
    subject = "Roadmap complete: all sessions done";
    lines.push(`All ${TOTAL_SESSIONS} sessions are done. Nothing left to schedule.`);
    h.push(`<p>All ${TOTAL_SESSIONS} sessions are done. Nothing left to schedule.</p>`);
  } else {
    const s = plan.sessions[next - 1];
    const month = plan.months.find((m) => m.id === s.m);
    subject = `Session ${next} today: ${s.task}`;
    lines.push(
      `Up next: session ${next} (week ${s.wk}, ${s.t})`,
      `${month ? `${month.id} · ${month.title}` : s.m}`,
      "",
      s.task,
      "",
      "What to do:",
      s.what,
      "",
      "Done when:",
      s.done,
    );
    h.push(
      `<h2 style="margin:0 0 4px">Session ${next}: ${esc(s.task)}</h2>`,
      `<p style="color:#666;margin:0 0 12px">Week ${s.wk} · ${esc(s.t)}${month ? ` · ${esc(month.id)} ${esc(month.title)}` : ""}</p>`,
      `<p style="white-space:pre-wrap"><b>What to do</b><br>${esc(s.what)}</p>`,
      `<p style="white-space:pre-wrap"><b>Done when</b><br>${esc(s.done)}</p>`,
    );
  }

  if (due.length) {
    lines.push("", `Reviews due (${due.length}), redo each from memory for about 10 minutes:`);
    h.push(`<p><b>Reviews due (${due.length})</b> — redo each from memory for about 10 minutes</p><ul>`);
    for (const [k] of due.slice(0, 8)) {
      lines.push(`- ${reviewTitle(k)}`);
      h.push(`<li>${esc(reviewTitle(k))}</li>`);
    }
    if (due.length > 8) {
      lines.push(`- and ${due.length - 8} more`);
      h.push(`<li>and ${due.length - 8} more</li>`);
    }
    h.push("</ul>");
  }

  const status = `${st.done}/${TOTAL_SESSIONS} done · ${st.streak}-day streak${doneToday ? " · you already finished a session today" : ""}`;
  lines.push("", status);
  h.push(`<p style="color:#666">${esc(status)}</p>`);
  if (appUrl) {
    lines.push(appUrl);
    h.push(`<p><a href="${esc(appUrl)}">Open the roadmap</a></p>`);
  }

  return {
    subject,
    text: lines.join("\n"),
    html: `<div style="font-family:system-ui,sans-serif;max-width:560px;line-height:1.5">${h.join("")}</div>`,
  };
}
