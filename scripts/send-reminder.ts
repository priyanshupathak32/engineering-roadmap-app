// Sends the daily reminder email. Run by .github/workflows/daily-reminder.yml (10:30 IST, Mon-Fri).
//   npx tsx scripts/send-reminder.ts          send
//   npx tsx scripts/send-reminder.ts --dry    print the email, send nothing
// Env: FIREBASE_SERVICE_ACCOUNT (JSON), REMINDER_TO, GMAIL_USER, GMAIL_APP_PASSWORD,
//      optional REMINDER_UID (skips the Firestore user lookup), APP_URL, TZ.
import { readFileSync } from "node:fs";
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import nodemailer from "nodemailer";
import { buildReminder } from "../src/lib/reminder";
import { migrate } from "../src/lib/progress";
import type { Plan } from "../src/lib/types";

const need = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`Missing env ${k}`);
  return v;
};
const dry = process.argv.includes("--dry");

async function main() {
  const to = need("REMINDER_TO");
  const app = initializeApp({ credential: cert(JSON.parse(need("FIREBASE_SERVICE_ACCOUNT"))) });
  const db = getFirestore(app);
  const step = async <T>(name: string, f: () => Promise<T>): Promise<T> => {
    try {
      return await f();
    } catch (e) {
      throw new Error(`${name} failed: ${e instanceof Error ? e.message : e}`);
    }
  };
  // Find the user id without needing Auth permissions: the progress doc lives at users/{uid}/data/state.
  const stateRef = process.env.REMINDER_UID
    ? db.doc(`users/${process.env.REMINDER_UID}/data/state`)
    : (await step("Finding your progress in Firestore", () => db.collectionGroup("data").get())).docs.find((d) => d.id === "state")?.ref;
  if (!stateRef) throw new Error("No progress document found in Firestore. Sign in to the app once, or set REMINDER_UID.");
  const snap = await step("Reading progress", () => stateRef.get());
  const state = migrate(snap.exists ? snap.data() : {});
  const plan = JSON.parse(readFileSync(new URL("../public/plan.json", import.meta.url), "utf8")) as Plan;

  const mail = buildReminder(plan, state, new Date(), process.env.APP_URL ?? "");
  if (dry) {
    console.log(`To: ${to}\nSubject: ${mail.subject}\n\n${mail.text}`);
    return;
  }
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: need("GMAIL_USER"), pass: need("GMAIL_APP_PASSWORD").replace(/\s+/g, "") },
  });
  await transport.sendMail({ from: `Roadmap <${need("GMAIL_USER")}>`, to, ...mail });
  console.log(`Reminder sent: ${mail.subject}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
