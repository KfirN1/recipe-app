# Track C report: cooking mode, shopping list, install guide

Branch: `claude/determined-bardeen-8m2wa3`, cut from `main` at `1cce481`.

## Files

Pages (owned by track C):
- `recipe-app/src/pages/Shopping.tsx`: the list grouped by recipe ("כללי" first). Tapping a row checks it, and the change shows at once (optimistic). Checked items sink to the bottom and are struck through. The ✕ button deletes, and these also work: "נקה מסומנים", "שתף רשימה" (`navigator.share`, or a clipboard copy if it fails), an add input (pasting several lines adds one item per line) and an empty state. An "אופליין" badge appears when `navigator.onLine` is false. The list reloads when the connection returns. If a change fails, it is rolled back and a toast explains.
- `recipe-app/src/pages/CookMode.tsx`: full screen, one step at a time in large text, with "שלב X מתוך Y" and a progress bar. Prev/next buttons, swipe (swiping right goes to the next step, since the UI is RTL) and arrow keys move between steps. Also: an ingredients sheet with checkboxes, an exit ✕ to `/recipe/:id` and "סיימתי" on the last step. The wake lock is requested on entry, requested again on `visibilitychange` and released on exit. A dismissible note appears when it is unsupported or refused. The step, the ingredient checks and the timers are kept in `sessionStorage` per recipe, so a reload keeps them.
- `recipe-app/src/pages/InstallHelp.tsx`: instructions for each platform, based on the detected platform:
  - iOS Safari: 3 illustrated steps (Share ⬆️ → "הוסף למסך הבית" → "הוסף").
  - Inside an app's browser (Instagram, TikTok, WhatsApp, Facebook…): "פתחו בספארי/כרום" plus a copy-link button.
  - Chrome on iOS: a hint to use Safari, then the iOS steps.
  - Android: an "התקן אפליקציה" button from `beforeinstallprompt`. If the event has not fired after 3 s, the manual ⋮ menu steps show instead.
  - Desktop: "open on your phone", plus iPhone/Android tabs.
  - Already installed: a short confirmation.
  - Every platform also gets the share tips: on Android, share from TikTok straight to the app; on iPhone, copy the link and use "הדבק קישור".

New helpers and components:
- `src/lib/cook/durations.ts` (+ test): `parseDurations(text)` and `formatDuration(sec)`.
  - Hebrew forms: digits, number words, דקה/שעה/שעתיים/דקותיים, חצי/רבע/שלושת רבעי שעה, "שעה וחצי"/"ורבע", "2 וחצי שעות", 1.5 / 1,5, ranges with - – עד או (the upper bound is used), glued prefixes כ-/ל-/כ, דק'.
  - English forms: sec/min/hour/hr in every form, plus a/an/half an hour and "and a half".
  - "שעה ו-20 דקות" and "2 hours and 15 minutes" are merged into one timer.
  - Ignored: "דקה" meaning thin ("פרוסה דקה"), times of day ("בשעה 18:00"), temperatures and quantities.
- `src/lib/cook/timers.ts` (+ test): timers based on `Date.now()` end times, so a backgrounded tab stays accurate. Each timer fires once, and "+1 דקה" restarts a finished one.
- `src/lib/cook/alarm.ts`: a WebAudio beep (5 double beeps) and `navigator.vibrate`. The AudioContext is unlocked by the tap that starts a timer, which iOS requires.
- `src/lib/cook/wakeLock.ts`: the `useWakeLock` hook.
- `src/components/cook/`: `StepText` (durations highlighted, with a "⏱ 25:00" button for each), `TimerBar` (sticky, several timers at once), `TimerAlert` (the visible alert, "סגור"/"עוד דקה"), `IngredientsSheet` and `useSessionState`.
- `src/components/shopping/list.ts` (+ test): `groupItems`, `sortItems`, `buildShareText` (unchecked items only, grouped) and `splitInput`. Also in that folder: `ShoppingRow.tsx` and `useOnline.ts`.
- `src/lib/install/platform.ts` (+ test): `detectPlatform({ userAgent, maxTouchPoints, displayStandalone, iosStandalone })`. **This folder is new and outside the folders listed for track C.** No track owns it; move it if you prefer.
- `src/lib/install/installPrompt.ts`: captures `beforeinstallprompt` and `appinstalled` at module load. App.tsx imports InstallHelp at startup, so the listener is in place before Chrome fires the event. If InstallHelp is ever lazy-loaded, import this module from `main.tsx` instead.

Changed:
- `src/lib/api/shopping.ts`: added the `ShoppingItemWithRecipe` type and `listItemsWithRecipe()`, which runs `select('*, recipes(title)')` through the existing `recipe_id` foreign key. The existing functions are unchanged.

## Verified
- `npm run build`, `npx vitest run` (84 tests, 4 files) and `npm run lint` all pass. The only lint warnings left are the two from before this track, in `src/lib/auth.tsx`, which is not a track C file.
- A Playwright smoke test at 375x812 against `npm run dev`, with Supabase mocked through request interception: the cloud network blocks `*.supabase.co`, and the session was seeded in `localStorage`. These all passed with no console errors:
  - Shopping: grouping, check, add, delete, clear checked, the share fallback text in the clipboard, the offline badge and the empty state.
  - Cook mode: no bottom nav, the next button, swipe, the timer button reading 25:00 for "20-25 דקות", the alarm alert after a simulated 25-minute jump, the ingredients sheet, "סיימתי" back to `/recipe/r1`, and the wake-lock fallback note (headless Chromium refuses the lock).
  - Install: iOS Safari steps, an Android fake `beforeinstallprompt` (button, then "הותקנה"), the Android manual steps when no event fires, and the "open in Safari" screen for Instagram in-app.

## Not verified
- Anything against the live Supabase project: the network blocks it. In particular, the PostgREST embed `recipes(title)` in `listItemsWithRecipe` was only checked against a mock. It relies on the FK `shopping_items.recipe_id → recipes.id` in the migration, which should work.
- Offline reading through the service worker (no SW runs in dev). The query is a plain REST GET, so the existing NetworkFirst rule should cache it.
- On real devices: wake lock, sound and vibration when a timer ends (above all on iOS with the silent switch on or the screen locked), the iOS share sheet, a real `beforeinstallprompt`, TikTok's share to the app on Android, and how swipe feels.

## Contract and other-track notes
- No changes to `types.ts`, the migration, `App.tsx` or other tracks' files.
- Track B (RecipeView): link a "מצב בישול" button to `#/cook/<id>`. The shopping list links each recipe group back to `/recipe/:id`.
- Track B (Settings): a link to `/install` would help users find the install guide.
- `package-lock.json` changed locally after `npm install` with the container's npm version (only `libc` fields). It is not committed.
