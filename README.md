# mvmt tracking — setup guide

Private schedule, calendar and package tracker for one trainer.
Works on iPhone and Samsung Galaxy Tab S7 as a home-screen app. Free to run.

---

## What's in this folder

| File | What it does |
|---|---|
| `index.html` | The page itself |
| `styles.css` | The look (clean cards, light + dark) |
| `js/app.js` | Screens, bottom sheets, buttons, undo |
| `js/logic.js` | Rules: sessions left, 1-left / 0-left alerts, expected last session, pending logs |
| `js/store.js` | Saving + live sync (local mode or Firebase cloud mode) |
| `js/util.js` | Dates and times (Sat–Thu week, 15-minute steps) |
| `firebase-config.js` | **The only file you edit** — paste your Firebase settings here |
| `firestore.rules` | Security rules to paste into Firebase (each account sees only its own data) |
| `sw.js`, `manifest.webmanifest`, `icons/` | Make it installable and work offline |
| `demo.html`, `js/demo.js` | Preview with made-up clients (not needed online; you can skip uploading them) |

How sync works: every change is saved on the device first (so it works with no signal),
then sent to Firebase Firestore. The other device gets it within about a second.

**Local mode:** while `firebase-config.js` still says `null`, the app works fully but keeps data on one device only.
Good for trying it. When you later turn on cloud sync, the app offers to upload that device's data.

---

## Part A — Try it now (optional)

Open the folder's `index.html` through any local web server, or skip straight to Part C
and try it on the GitHub web address in local mode.

---

## Part B — Turn on cloud sync (Firebase, free plan) · about 10 minutes

1. Go to **console.firebase.google.com** and sign in with your Google account.
2. Click **Create a project** → name it `mvmt-tracking` → turn **Google Analytics off** → **Create project**.
3. **Sign-in:** left menu **Build → Authentication → Get started**.
   - Tab **Sign-in method** → **Email/Password** → switch on → **Save**.
   - Optional: **Add new provider → Google** → switch on → pick your email as support email → **Save**.
4. **Allow your web address:** still in Authentication → tab **Settings → Authorized domains → Add domain** →
   type `YOUR-GITHUB-NAME.github.io` (you get this name in Part C) → **Add**.
5. **Database:** left menu **Build → Firestore Database → Create database**.
   - Location: pick the closest one offered (for Saudi Arabia, `me-central2 (Dammam)` if listed). This can't be changed later.
   - Choose **Start in production mode** → **Create**.
6. **Security rules:** in Firestore, tab **Rules** → delete what's there → paste everything from `firestore.rules` → **Publish**.
7. **Get your settings:** gear icon (top left) → **Project settings** → scroll to **Your apps** → click the **`</>`** (Web) icon →
   nickname `mvmt-tracking` → leave "Firebase Hosting" unticked → **Register app**.
   You'll see a block that starts `const firebaseConfig = {`. Copy the part from `{` to `}`.
8. Open `firebase-config.js` in Notepad and replace `null` so it reads:

   ```js
   export const firebaseConfig = {
     apiKey: "…",
     authDomain: "…",
     projectId: "…",
     storageBucket: "…",
     messagingSenderId: "…",
     appId: "…"
   };
   ```

   Keep the `;` at the end. Save the file.
9. Optional extra lock: put your email in `ALLOWED_EMAILS`, e.g. `["you@gmail.com"]`.

These Firebase values are not passwords — it's normal for them to be in a public website.
Your data is protected by the rules from step 6: only your signed-in account can read or write it.

---

## Part C — Put it online with GitHub Pages · about 5 minutes

1. Sign in at **github.com** (create a free account if needed). Your username is the `YOUR-GITHUB-NAME` in Part B, step 4.
2. Top right **+ → New repository** → name `mvmt-tracking` → **Public** → **Create repository**.
   (Free GitHub accounts can only publish Public repositories. Only the app's code is in it — none of your clients or sessions.)
3. On the new repository page click **uploading an existing file**.
4. Open the `mvmt-tracking` folder on your computer, select **everything inside it** (the `js` and `icons` folders and all files) and drag it into the browser.
   Wait for all files to list → **Commit changes**.
5. Repository **Settings → Pages** (left menu) → **Source: Deploy from a branch** → Branch **main**, folder **/ (root)** → **Save**.
6. Wait 1–2 minutes and refresh that page. Your address appears:
   **`https://YOUR-GITHUB-NAME.github.io/mvmt-tracking/`**

---

## Part D — Install on both devices

**iPhone (Safari):** open the address → **Share** button → **Add to Home Screen** → **Add**.

**Galaxy Tab S7 (Chrome or Samsung Internet):** open the address → menu (⋮ or ≡) → **Add to Home screen** / **Install app**.

**First sign-in:**
- On the first device, type your email + a password → **Create account**.
- On the second device, same email + password → **Sign in**.
- The dot in the top bar turns **green = Synced**. Amber = saving / offline (changes are kept and sent later). Grey = local mode.

Email + password is the most reliable sign-in inside a home-screen app. "Continue with Google" works best in the normal browser.

---

## Daily use

- **Tablet** opens on the Sat–Thu week grid. **iPhone** opens on today, with day pills and a **Week** button.
- **Log a session:** tap the block → **✓ Attended**, **✕ Late Cancel** or **↻ Free Reschedule**. Done.
  To backdate, change **Session date** first, then tap the button.
- **Group class:** tap the class → **All Attended** or **Late Cancel Class** in one tap, or set each person. **+ Add Drop-In** for extras.
- **Undo** appears for 5 seconds after every log or change.
- **Dashed blocks = past sessions not logged yet.** The "**N to log**" chip lists them for this week.
- **Add a booking:** **+ Add**, or tap an empty spot on the grid (it snaps to 15 minutes).
  Weekly bookings can be on several days at once. Edit a booking → "This week only" moves one session; "Every week" changes the series.
- **Alerts:** 1 session left → amber card + block, with the reminder line. 0 left → red-orange, "Finished · Renewal due". Nothing at 2 left.
  Tap **1 Left** / **0 Left** in the top bar to see those clients.
- **Client card → + New Package** for a renewal. The old pack moves to **Past packages** with its full log.
- Tap a row in a client's session log to fix its date or status, or delete it.

**Expected last session** counts forward along the client's real weekly slots (Fridays skipped).
A Free Reschedule uses a slot without using a session, so the date moves later. An extra one-off booking moves it earlier.

---

## Backups

Tap the sync dot → **Sync & data**:
- **JSON Backup** — everything in one file. Do this now and then and keep it in Drive or Dropbox.
- **JSON Import** — replaces all data with a backup file (Undo works for 5 seconds).
- **CSV Export** — the full session log for Excel / Google Sheets.

---

## Updating the app later

1. Change the files, then in `sw.js` change `mvmt-tracking-v3` to `mvmt-tracking-v4` (next time `v5`, and so on).
2. Upload the changed files to the GitHub repository the same way (**Add file → Upload files**).
3. The devices pick up the new version the next time the app is opened online.
