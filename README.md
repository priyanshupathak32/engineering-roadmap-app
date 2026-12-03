# Engineering Roadmap

A private web app for following a 24-month software and AI engineering plan, one session at a time:
**1 hour on weekdays, 2 hours on weekends, 728 sessions in order.** Open it, do what it says, mark it done.

It's self-paced, so there are no due dates and nothing goes "overdue". "Up next" is always the
earliest session you haven't finished.

## Features

- **Today:** the next session, with structured steps (Learn → Practice → Done when → Resources), a focus timer that survives reloads, notes, and one-tap completion rated easy, ok or hard, with undo.
- **Reviews:** sessions marked hard, and DSA problems you needed a hint for, come back for short recall after 3, 10 and 30 days.
- **Plan:** all 104 weeks to browse, with a jump to any month.
- **Roadmap:** the 24 month sheets with every item, why it matters, practice and evidence. Items complete themselves when their session is done.
- **DSA:** 239 problems in NeetCode pattern order, linked to LeetCode, with solved and needed-hint tracking.
- **Progress:** sessions over time, hours per week against the 9-hour plan, completion by discipline, streak, and a pace-based finish estimate.
- **Coach (optional):** explains a topic, gives a hint ladder with no code, or quizzes you. It uses your own free Gemini API key.
- **Works offline,** syncs across phone and laptop, installs to the home screen, and has light and dark themes.

## Deploy it free (about 15 minutes)

Everything runs on Firebase's free **Spark** plan, which needs no credit card. You own the project and the data, and it doesn't depend on any other subscription.

1. **Install the tools.** [Node.js 20+](https://nodejs.org), then:
   ```bash
   npm install
   npm install -g firebase-tools
   ```
2. **Create a Firebase project** at <https://console.firebase.google.com> (Analytics not needed).
   - **Build → Authentication → Get started → Sign-in method → Google → Enable.**
   - **Build → Firestore Database → Create database →** choose *production mode* and a region near you (for example `asia-south1`, Mumbai).
   - **Project settings → General → Your apps → Web (`</>`) →** register an app. You don't need Firebase Hosting setup here; the CLI does it.
3. **Configure the app.** Copy `.env.example` to `.env.local` and fill in `apiKey`, `authDomain`, `projectId` and `appId` from the web app config. Set `VITE_ALLOWED_EMAILS` to your Google address.
4. **Lock the database to you.** In `firestore.rules`, replace `you@gmail.com` with the same address.
5. **Deploy:**
   ```bash
   firebase login
   firebase use --add        # pick your project; alias "default"
   npm run deploy            # tests, builds, deploys hosting + database rules
   ```
6. Open `https://<your-project-id>.web.app`, sign in with Google, and add it to your phone's home screen.

To update the app later, run `npm run deploy` again. Your progress lives in Firestore and is untouched.

## Security model

- **Data:** Firestore rules allow reads and writes only to `users/{uid}/data/*`, only for your verified Google email, and only to your own `uid`. Everything else is denied. Rules run on Google's servers, so they hold even if someone edits the web app.
- **Sign-in:** Google accounts not in `VITE_ALLOWED_EMAILS` see an "isn't allowed" screen. They couldn't read your data anyway, because the rules deny them.
- **Curriculum file:** `plan.json` is a static file on the site. It holds the study plan only, never your progress or notes.
- **Coach key:** the Gemini key is stored in that browser's local storage and sent only to Google's Gemini API.
- **Firebase web config:** it isn't secret. It identifies the project, and access is controlled by the rules above.

## Free-tier limits (more than enough for one person)

| Service | Free allowance | This app's daily use |
|---|---|---|
| Hosting | 10 GB storage, 360 MB/day transfer | ~1.5 MB per fresh load, then cached |
| Firestore | 50k reads, 20k writes per day | a few dozen |
| Authentication | Google sign-in, free | 1 user |

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
```

Without `.env.local`, the app runs in **local mode**: everything works and progress is saved in that browser.

## Project structure

```
public/plan.json        the full curriculum: 24 months, 728 sessions, 239 DSA problems (generated from the workbook)
public/sw.js            offline cache for the app shell
src/lib/progress.ts     pure progress logic (next session, stats, reviews, charts), unit-tested
src/lib/store.ts        state store: debounced, serialised saves; local or Firestore; offline-safe
src/lib/cloud.ts        Firebase auth and Firestore, loaded lazily
src/lib/coach.ts        optional Gemini coach
src/components/         session card, 728-square plan grid, charts, UI parts
src/views/              Today, Plan, Roadmap, Month, DSA, Progress, Pathways, Settings, Sign-in
firestore.rules         server-side access control
```

Run checks with `npm run typecheck` and `npm test`. CI runs both on every push (`.github/workflows/ci.yml`).

## Backups

**Settings → Download backup** saves progress and notes as JSON. **Restore from file** reads it back,
including files from earlier versions.

## Troubleshooting

- **"Sign in" does nothing on a phone:** the popup was blocked, and the app falls back to a full-page redirect. Allow pop-ups or try again.
- **`auth/unauthorized-domain`:** if you host on a custom domain, add it under Authentication → Settings → Authorized domains. `*.web.app` and `*.firebaseapp.com` are already allowed.
- **"Not saved" in the header:** you're offline or the rules email doesn't match yours. Changes are kept locally and sync when it's fixed.
- **Coach error about the model:** set a current model name from Google AI Studio under Settings → Coach.
