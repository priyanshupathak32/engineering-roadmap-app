// Builds the daily reminder email. Pure: no I/O, so it is unit-tested and shared by scripts/send-reminder.ts.
import type { AppState, Plan } from "./types";
import { reviewsDue, stats, ymd, TOTAL_SESSIONS } from "./progress";
import { buildStudyDays, nextDay, sliceDone, sliceWhat } from "./studyday";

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
  const days = buildStudyDays(plan.sessions);
  const next = nextDay(state, days);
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
    const parts = next.parts.map((p) => ({ ...p, s: plan.sessions[p.d - 1] }));
    const first = parts[0].s;
    const month = plan.months.find((m) => m.id === first.m);
    const label = (p: (typeof parts)[number]) => `session ${p.d}${p.scope === "dsa" ? " (DSA half)" : p.scope === "build" ? " (build half)" : ""}`;
    subject = `Study day ${next.n} today: ${parts.map((p) => p.s.task).join(" + ")}`;
    lines.push(
      `Up next: study day ${next.n} (week ${first.wk}, about 1 hour)`,
      `${month ? `${month.id} · ${month.title}` : first.m}`,
      `Covers: ${parts.map(label).join(" + ")}. Marking the day ticks ${next.own.length > 1 ? "sessions" : "session"} ${next.own.join(" + ")}.`,
    );
    h.push(
      `<h2 style="margin:0 0 4px">Study day ${next.n}: ${esc(parts.map((p) => p.s.task).join(" + "))}</h2>`,
      `<p style="color:#666;margin:0 0 12px">Week ${first.wk} · about 1 hour${month ? ` · ${esc(month.id)} ${esc(month.title)}` : ""}<br>Covers ${esc(parts.map(label).join(" + "))}. Marking the day ticks ${next.own.length > 1 ? "sessions" : "session"} ${esc(next.own.join(" + "))}.</p>`,
    );
    for (const p of parts) {
      const what = sliceWhat(p.s.what, p.scope).join("\n");
      const done = sliceDone(p.s.done, p.scope);
      lines.push("", `${label(p)}: ${p.s.task}`, "", "What to do:", what, "", "Done when:", done);
      h.push(
        `<h3 style="margin:16px 0 4px">${esc(label(p))}: ${esc(p.s.task)}</h3>`,
        `<p style="white-space:pre-wrap"><b>What to do</b><br>${esc(what)}</p>`,
        `<p style="white-space:pre-wrap"><b>Done when</b><br>${esc(done)}</p>`,
      );
    }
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

  const status = `${st.done}/${TOTAL_SESSIONS} done · ${st.streak}-day streak (Mon–Fri)${doneToday ? " · you already finished a session today" : ""}`;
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
