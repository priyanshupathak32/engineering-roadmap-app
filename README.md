# Engineering Roadmap

A private, single-user web app for following a 24-month software and AI engineering plan, one study day at a time:
**Monday to Friday, about 1 hour a day, 728 sessions in order.** Open it, do what it says, mark the day done.

It is self-paced: no due dates, nothing goes "overdue". "Up next" is always the earliest study day you haven't finished. A weekday holiday just means the next study day starts where you left off; nothing is made up on weekends.

## Study rhythm (from Dec 2026)

The plan keeps its 728 numbered sessions and 7 sessions per week (Mon–Sun). Session numbers and saved progress never change. On top of them, the app adds **study days**: the 7 sessions of each plan week are folded into 5 weekday study days, which keeps the 24-month finish with no weekend study.

| Study day | Covers | Ticks session |
|---|---|---|
| 1 | Mon (Learn) | Mon |
| 2 | Tue (Learn) | Tue |
| 3 | Wed (DSA) + the DSA half of Sat | Wed |
| 4 | Thu + Fri (two Learn topics, taught fast) | Thu, Fri |
| 5 | Build half of Sat + Sun (integration, failure lab, recall) | Sat, Sun |

- Week 1 ran before study days existed, so it keeps one session per day (study days 1–7). From week 2 every plan week is 5 study days: 7 + 103 × 5 = 522 study days.
- Quarter challenge weeks keep both 2-hour challenge sessions on their own days (Thu + Fri catch-up share day 3 of the week).
- If a day overflows an hour, finish the core part and roll the rest to the next study day. Failure labs are never dropped; trim revision and optional rows first. Core rows are never skipped for enrichment.
- Marking a study day ticks all the sessions it owns. A Saturday's DSA half does not tick the session; day 5 does.
- The streak counts weekdays: an idle Saturday or Sunday never breaks it.
- The daily reminder email runs Monday to Friday at 10:30 IST and names the study day and the sessions it covers.

**Teaching style.** The coach (a Claude chat, or the optional in-app Gemini coach) teaches the theory first, gives complete paste-ready code with an explanation of the non-obvious lines, and you paste, run and report. You still predict before running a key command and explain the idea back in one sentence at the end. DSA goes brute force → pattern → full solution with time and space, plus a test that breaks the naive version.

The code is public so you can read it, fork it and run your own copy. **Each deployment is private to its owner:** sign-in is restricted to an allow-list of Google accounts, and the database rules are enforced on Google's servers (see [Security model](#security-model)).

**Stack:** React 19 · TypeScript · Vite · Firebase (Authentication, Firestore, Hosting) · Vitest · GitHub Actions

---

## Contents

1. [Features](#features)
2. [Architecture](#architecture)
3. [Data model](#data-model)
4. [Sync and offline behaviour](#sync-and-offline-behaviour)
5. [Security model](#security-model)
6. [Run locally](#run-locally)
7. [Deploy it yourself](#deploy-it-yourself)
8. [Deploy from GitHub (CI/CD)](#deploy-from-github-cicd)
9. [Daily email reminder](#daily-email-reminder)
10. [Configuration reference](#configuration-reference)
11. [Project structure](#project-structure)
12. [Testing](#testing)
13. [Backups](#backups)
14. [Troubleshooting](#troubleshooting)
15. [Free-tier limits](#free-tier-limits)

---

## Features

- **Today:** the next study day (one or two sessions, or half a session) with structured steps (Learn → Practice → Done when → Resources), a 60-minute focus timer that survives reloads, notes, and one-tap "Day done" rated easy, ok or hard, with undo.
- **Reviews:** sessions marked hard, and DSA problems you needed a hint for, come back for short recall after 3, 10 and 30 days.
- **Plan:** all 104 weeks to browse as study days, with a jump to any month.
- **Roadmap:** the 24 month sheets with every item, why it matters, practice and evidence. Items complete themselves when their session is done.
- **DSA:** 239 problems in NeetCode pattern order, linked to LeetCode, with solved and needed-hint tracking.
- **Progress:** sessions over time, hours per week against the 5-hour plan, completion by discipline, weekday streak, and a pace-based finish estimate.
- **Pathways:** career tracks and the project ladder the plan builds towards.
- **Coach (optional):** teaches a topic, walks through a DSA solution, or quizzes you, using your own free Gemini API key.
- **Works offline,** syncs across phone and laptop, installs to the home screen, and has light and dark themes.

---

## Architecture

The app is a static single-page application. There is **no server of our own**: the browser talks directly to Firebase, and Firebase enforces who may read or write.

```mermaid
flowchart LR
    subgraph Browser["Browser (PWA)"]
        UI["React UI<br/>views + components"]
        Store["store.ts<br/>state store"]
        Prog["progress.ts<br/>pure logic"]
        LS[("localStorage<br/>local copy")]
        FSC[("Firestore<br/>offline cache")]
        SW["Service worker<br/>app-shell cache"]
        UI --> Store
        UI --> Prog
        Store --> LS
        Store --> FSC
    end

    subgraph Firebase["Firebase (free Spark plan)"]
        Host["Hosting<br/>static files + plan.json"]
        Auth["Authentication<br/>Google sign-in"]
        FS[("Firestore<br/>users/uid/data/*")]
        Rules{{"Security rules<br/>email allow-list + uid"}}
    end

    Gemini["Gemini API<br/>(optional coach)"]

    SW -- "caches" --> Host
    Browser -- "loads app" --> Host
    UI -- "sign in" --> Auth
    Store -- "read / write" --> Rules --> FS
    UI -. "your own API key" .-> Gemini
```

### Key design decisions

| Decision | Why |
|---|---|
| **No backend** | Nothing to run, patch or pay for. Firebase rules are the access-control layer. |
| **Curriculum is a static file** (`public/plan.json`) | The plan is the same for everyone and never changes at runtime. Only *your progress* is stored in the database. |
| **Progress logic is pure functions** (`src/lib/progress.ts`, `src/lib/studyday.ts`) | Next study day, streaks, review scheduling and pace estimates are deterministic and unit-tested without a browser or network. |
| **Study days are a view, not data** | The 5-day folding is computed from `plan.json` at load time. Session numbers and saved progress are untouched, so changing the rhythm never needs a migration. |
| **Firebase is lazy-loaded** | In local mode (no config) the Firebase SDK is never downloaded. |
| **Offline-first** | Writes go to a local cache first and sync later; the service worker serves the app shell offline. |
| **One small document for progress** | All state lives in one Firestore document, keeping reads and writes to a handful per day. |

### Request flow

```mermaid
sequenceDiagram
    participant U as You
    participant A as React app
    participant S as store.ts
    participant F as Firestore
    U->>A: Open site
    A->>A: Load plan.json (cached by service worker)
    A->>F: Google sign-in (Firebase Auth)
    A->>A: Email in allow-list? If not, show "not allowed"
    A->>S: startCloud(uid)
    S->>F: Listen to users/uid/data/state
    F-->>S: Snapshot (or empty on first sign-in)
    U->>A: Mark session done
    A->>S: update(state)
    S->>S: Save to localStorage, debounce
    S->>F: setDoc (serialised, one at a time)
    F-->>S: ok → status "Saved"
```

---

## Data model

**Static (shipped with the site):** `public/plan.json`

| Entity | Count | Notes |
|---|---|---|
| Months | 24 | Each has a focus, milestone, prerequisites and curriculum sections |
| Sessions | 728 | Numbered 1..728, grouped into 104 weeks; each has task, steps, "done when", resources |
| DSA problems | 239 | In pattern order, linked to LeetCode |
| Pathways / project steps | | Career tracks and the project ladder |

**Dynamic (your data, in Firestore):** under `users/{uid}/data/`

| Document | Contents |
|---|---|
| `state` | Per-session status and rating, completion dates, DSA solved/hint flags, review schedule, timer, settings |
| `notes-{month}` | Your notes for one month, split per month to keep each document small |

Every write is capped at 900 KB by the rules (Firestore's hard limit is 1 MiB).

---

## Sync and offline behaviour

- **Single source of truth:** `src/lib/store.ts` holds the state and exposes it to React through `useSyncExternalStore`.
- **Debounced, serialised saves:** rapid clicks collapse into one write, and only one write is in flight at a time, so ordering is preserved.
- **No lost clicks:** while a local change is unsaved, incoming remote snapshots are ignored, so a slow network can never undo something you just did.
- **First sign-in on an empty database** uploads whatever progress that browser already had in local mode.
- **Offline:** Firestore's persistent local cache accepts writes without a connection and syncs when it returns; the header shows "Offline · will sync".
- **Status indicator** in the header: `Saved in this browser` (local mode), `Syncing…`, `Saving…`, `Saved`, `Offline · will sync`, `Not saved · check connection`.
- **Service worker** (`public/sw.js`) caches the app shell, plan and icon. Navigation is network-first with an offline fallback; Firebase traffic is never cached by it.

---

## Security model

This repository is public, but a deployment is private. Nothing sensitive is in the code.

- **Database (enforced server-side):** `firestore.rules` allows access only to `users/{uid}/data/*`, only when the caller is signed in, has a **verified Google email that matches the allow-list**, and the path `uid` equals their own. Everything else is denied. Writes are capped at 900 KB. Because rules run on Google's servers, they hold even if someone modifies the web app.
- **Sign-in:** Google accounts not in `VITE_ALLOWED_EMAILS` see an "isn't allowed" screen. They also couldn't read anything, because the rules reject them.
- **Firebase web config is not a secret.** The `apiKey`, `projectId` and `appId` identify the project and ship in every Firebase web app's JavaScript. Access is controlled by Authentication and the rules above, not by hiding these values. As good hygiene you can still restrict the key to your site's domain in Google Cloud Console → APIs & Services → Credentials.
- **Curriculum file:** `plan.json` is public static content. It holds the study plan only, never progress or notes.
- **Coach key:** your Gemini key is stored in that browser's local storage and sent only to Google's Gemini API.
- **Not in the repo:** `.env.local`, `.firebaserc` and deploy credentials are git-ignored or kept as CI secrets. The committed rules use a placeholder email.
- **Never commit** a Firebase *service account* JSON. That one is a real secret (see [Deploy from GitHub](#deploy-from-github-cicd)).

---

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
```

Without `.env.local` the app runs in **local mode**: everything works and progress is saved in that browser only. To exercise sign-in and sync locally, create a Firebase project (below) and fill in `.env.local`.

---

## Deploy it yourself

Everything runs on Firebase's free **Spark** plan: no credit card needed. You own the project and the data.

1. **Install the tools:** [Node.js 20+](https://nodejs.org), then `npm install` and `npm install -g firebase-tools`.
2. **Create a Firebase project** at <https://console.firebase.google.com> (Analytics not needed).
   - **Build → Authentication → Get started → Sign-in method → Google → Enable.**
   - **Build → Firestore Database → Create database →** *Standard edition*, **production mode**, and a region near you. **Create it in the console.** If you let the CLI create it, Google asks for billing.
   - **Project settings → General → Your apps → Web (`</>`) →** register an app and note `apiKey`, `authDomain`, `projectId`, `appId`.
3. **Configure the app:** copy `.env.example` to `.env.local` and fill in those four values. Set `VITE_ALLOWED_EMAILS` to your Google address (comma-separated for several).
4. **Lock the database to you:** in `firestore.rules`, replace `you@gmail.com` with the same address.
5. **Link the project:** copy `.firebaserc.example` to `.firebaserc` and set your project ID (or run `firebase use --add`).
6. **Deploy:**
   ```bash
   firebase login
   npm run deploy     # tests, builds, deploys hosting and rules
   ```
7. Open `https://<your-project-id>.web.app`, sign in with Google, and add it to your phone's home screen.

To update later, run `npm run deploy` again. Your progress lives in Firestore and is untouched.

---

## Deploy from GitHub (CI/CD)

Deploying from your own machine means every new computer needs Node, the Firebase CLI, a login and your `.env.local`. Instead, let GitHub Actions do it: **push to `main` and the site updates.** Nothing needs to stay on your laptop.

The workflow in `.github/workflows/ci.yml` has two jobs:

```mermaid
flowchart LR
    Push["push / pull request"] --> Check["check<br/>typecheck · tests · build"]
    Check -- "push to main only" --> Deploy["deploy<br/>build with secrets →<br/>firebase deploy"]
    Deploy --> Live["Hosting + Firestore rules live"]
```

- **check** runs on every push and pull request.
- **deploy** runs only on pushes to `main`, after `check` passes, and only if the `FIREBASE_PROJECT_ID` variable is set. Pull requests, including from forks, never run it and never see the secrets.

### One-time setup

1. **Create a deploy service account.** In Google Cloud Console → IAM & Admin → Service Accounts for your Firebase project, create one and grant it **Firebase Hosting Admin** and **Firebase Rules Admin** (plus **Service Usage Consumer**). Create a JSON key and download it.
2. **Add repository secrets** (GitHub → Settings → Secrets and variables → Actions → *Secrets*):

   | Secret | Value |
   |---|---|
   | `FIREBASE_SERVICE_ACCOUNT` | the entire JSON key file contents |
   | `VITE_FIREBASE_API_KEY` | web app `apiKey` |
   | `ALLOWED_EMAIL` | your Google address (used for the rules and the sign-in allow-list) |

3. **Add repository variables** (same page → *Variables*):

   | Variable | Value |
   |---|---|
   | `FIREBASE_PROJECT_ID` | your project ID |
   | `VITE_FIREBASE_AUTH_DOMAIN` | `<project-id>.firebaseapp.com` |
   | `VITE_FIREBASE_APP_ID` | web app `appId` |

4. *(Recommended)* In Settings → Environments, open **production** (created on first run) and add yourself as a required reviewer if you want to approve each deploy.
5. Push to `main`. The Actions tab shows the deploy.

Delete the downloaded JSON key from the machine once it's saved as a secret.

---

## Daily email reminder

A scheduled GitHub Action emails you every day at about **10:37 IST** (05:07 UTC) with the next session, any reviews due and your streak. It costs nothing and needs no server.

How it works: `.github/workflows/daily-reminder.yml` runs `scripts/send-reminder.ts`, which reads your progress from Firestore with the deploy service account, builds the email with `src/lib/reminder.ts` and sends it through Gmail SMTP. GitHub may start scheduled runs a few minutes late.

**One-time setup**

1. Pick the Gmail account the mail should come **from** (it can be a different account from the one you sign in with). Turn on 2-Step Verification, then create an app password at <https://myaccount.google.com/apppasswords>. Spaces in it are fine.
2. In the repo, go to **Settings → Environments → production** and add two secrets:

   | Name | Value |
   |---|---|
   | `GMAIL_USER` | the sending Gmail address |
   | `GMAIL_APP_PASSWORD` | the 16-character app password |

   The mail is sent **to** `ALLOWED_EMAIL`, and the job reuses `FIREBASE_SERVICE_ACCOUNT` from the deploy setup. Optionally set the repo variable `APP_URL` to your app's address so the email links to it.
3. In Google Cloud Console → IAM, give the deploy service account (`github-deploy@<project>.iam.gserviceaccount.com`) the role **Cloud Datastore User**, so it can read Firestore. This is not the same as *Cloud Spanner Database User*.
4. Test it: **Actions → Daily reminder → Run workflow**. Leave *dry run* ticked to print the email in the log, or untick it to send a real one.

If a run fails, the log names the step: `Finding your progress in Firestore failed … PERMISSION_DENIED` means step 3 is missing. To stop the emails, disable the workflow or delete the app password.

---

## Configuration reference

| Variable | Where | Purpose |
|---|---|---|
| `VITE_FIREBASE_API_KEY` | `.env.local` / CI secret | Firebase web API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | `.env.local` / CI variable | `<project-id>.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | `.env.local` / CI variable | Project ID |
| `VITE_FIREBASE_APP_ID` | `.env.local` / CI variable | Web app ID |
| `VITE_ALLOWED_EMAILS` | `.env.local` / CI secret | Comma-separated Google accounts allowed to sign in. Must match `firestore.rules`. |

Leave the Firebase values empty to run in local mode. Vite inlines `VITE_*` values into the built JavaScript at build time, so they are public in the deployed site, which is expected for Firebase web config.

---

## Project structure

```
public/plan.json          the full curriculum: 24 months, 728 sessions, 239 DSA problems
public/sw.js              offline cache for the app shell
public/manifest.webmanifest, icon*.{png,svg}   installable PWA assets
src/main.tsx              entry point
src/App.tsx               auth phases, routing, header and sync status
src/lib/progress.ts       pure progress logic (next session, stats, reviews, charts), unit-tested
src/lib/studyday.ts       folds the 7 weekly sessions into 5 study days, marks a day, slices a Saturday session
src/lib/store.ts          state store: debounced, serialised saves; local or Firestore; offline-safe
src/lib/cloud.ts          Firebase auth and Firestore, loaded lazily; email allow-list check
src/lib/coach.ts          optional Gemini coach
src/lib/reminder.ts       builds the daily reminder email (pure, unit-tested)
src/lib/plan.ts           loads and indexes plan.json
src/lib/types.ts          data types for the plan and your state
src/lib/hooks.ts          hash router and small hooks
src/components/           study-day card, session card, 728-square plan grid, charts, shared UI
src/views/                Today, Plan, Roadmap, Month, DSA, Progress, Pathways, Settings, Sign-in
firestore.rules           server-side access control
firebase.json             hosting config: SPA rewrite, cache headers, security headers
.github/workflows/ci.yml  CI checks and deploy to Firebase
.github/workflows/daily-reminder.yml  ~10:37 IST email reminder
scripts/send-reminder.ts  reads progress from Firestore and sends the email
```

---

## Testing

```bash
npm run typecheck   # tsc -b
npm test            # vitest, covers the progress logic
npm run build       # production build into dist/
```

CI runs all three on every push and pull request.

---

## Backups

**Settings → Download backup** saves progress and notes as JSON. **Restore from file** reads it back, including files from earlier versions. Do this before any big change.

---

## Troubleshooting

- **"Not saved · check connection" while signed in:** a Firestore request is being rejected. Open DevTools → Network, filter `firestore`, and look at the `channel` response for `"code": 7` (permission denied). Check that the email in the deployed rules matches the account you signed in with, and that the rules were deployed after being edited. Rule changes can take a few seconds to apply.
- **Deploy fails with "requires billing":** the Firestore database doesn't exist yet. Create it in the console (Standard edition, production mode); don't let the CLI create it.
- **"Sign in" does nothing on a phone:** the popup was blocked and the app falls back to a full-page redirect. Allow pop-ups or try again.
- **`auth/unauthorized-domain`:** on a custom domain, add it under Authentication → Settings → Authorized domains. `*.web.app` and `*.firebaseapp.com` are already allowed.
- **Stale version after a deploy:** hard-refresh (Ctrl+Shift+R) or clear site data; the service worker may be serving the previous shell.
- **Coach error about the model:** set a current model name from Google AI Studio under Settings → Coach.

---

## Free-tier limits

| Service | Free allowance | This app's daily use |
|---|---|---|
| Hosting | 10 GB storage, 360 MB/day transfer | ~1.5 MB per fresh load, then cached |
| Firestore | 50k reads, 20k writes per day | a few dozen |
| Authentication | Google sign-in, free | 1 user |
| GitHub Actions | Free for public repositories | a few minutes per push |
