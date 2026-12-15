# Track B report: recipes, settings, privacy

Branch: `claude/funny-keller-5u9v9i`, cut from `main` at `1cce481`. Not merged, no PR.

## Files

**Changed (owned by B)**
- `recipe-app/src/lib/image.ts`: `uploadRecipeImage(file, userId)`. Decodes with `createImageBitmap` (with `imageOrientation: 'from-image'`), falling back to `<img>` (needed for HEIC on iOS). Draws to a canvas at max 1600px, JPEG 0.85, on a white background for transparent PNGs. Re-encoding strips EXIF/GPS. Uploads to `${userId}/${uuid}.jpg` and returns the path.
- `recipe-app/src/lib/api/recipes.ts`:
  - `getRecipe` now uses `maybeSingle()` and throws `RecipeNotFoundError` for a missing, not-mine or malformed id. It still returns `Promise<Recipe>`, so callers such as CookMode keep working.
  - New: `setFavorite`, `createRecipes` (bulk, takes optional client-made ids), `removeImages` and `imageUrls(paths)`. `imageUrls` signs many images in one request. Signed URLs are cached in memory for 50 minutes.
  - `deleteRecipe` now deletes the row before the image.
- `recipe-app/src/pages/Home.tsx`, `RecipeView.tsx`, `RecipeEdit.tsx`, `Settings.tsx`, `Privacy.tsx`.

**New (B)**
- `recipe-app/src/lib/imageSize.ts` (+ `.test.ts`): the pure `fitWithin` size math. It is separate from `image.ts` so tests don't load the Supabase client, which throws without env vars (e.g. in CI). `image.ts` re-exports it.
- `recipe-app/src/lib/api/account.ts`: email backup and restore (OTP), JSON export/import, and "delete all data". **This is a new file under `src/lib/api/`, which no track owns. Please confirm it can stay there.**
- `recipe-app/src/components/recipe/`:
  - Pure, tested modules: `filter.ts` (search and filters), `validate.ts` (form model plus validation against the migration's limits), `backup.ts` (backup file parsing) and `source.ts` (source type, labels, host).
  - UI: `RecipeCard`, `RecipeImage`, `FavoriteButton`, `SourceBadge`, `TagsInput`, `ImagePicker`, `RowsEditor`, `Toast` (a `useToast` hook) and `ui.ts` (shared class strings, 44px tap targets).

**Not touched:** `types.ts`, `App.tsx`, the migration, and all track A/C files. From track C, `listItems`, `addItems` and `ingredientText` are imported read-only.

## What works
- **Home:**
  - 2-column card grid with a signed image (one batched request), title, source badge, total minutes and a heart (optimistic, with rollback on error).
  - Search covers title, tags, ingredient names and category. It ignores case and niqqud, and every word must match.
  - Category chips (plus any custom categories in use), a tag `<select>`, and a favorites toggle.
  - Empty state with "מקישור" → `/add` and "מתכון משלי" → `/new`.
  - The list and filters survive back-navigation (module cache).
- **RecipeView:**
  - Hero image, back button and heart.
  - Badges, category and tags. Meta line: servings, prep and cook minutes. Description.
  - Source button ("צפה בסרטון" for TikTok/Instagram, "למתכון המקורי" otherwise), opening in a new tab, with a credit line.
  - Ingredients with checkboxes, and "הוסף לרשימת הקניות" for the selected items or all of them (texts cut to 300 characters to fit `shopping_items.text`), with a toast.
  - Numbered steps, a big "מצב בישול" button → `/cook/:id`, and inline-editable notes.
  - `<ShareButton recipeId>`, edit, and delete with a confirm. Not-found and error states.
- **RecipeEdit (`/new` and `/recipe/:id/edit`):**
  - Prefills from `location.state.draft`. A short "check before saving" hint is shown for drafts.
  - Fields: title (required), category, tag chips, servings and minutes (numeric keypad), description, ingredient rows (name + amount; add, remove, up/down), step rows, notes and source URL.
  - Image picker (`accept="image/*"`, so camera or gallery). The picked image is uploaded only on save, so cancelling leaves no orphan file. A replaced or removed image is deleted after a successful save, and an upload is rolled back if the save fails.
  - The source type comes from the URL: TikTok, Instagram or website; no URL means "manual".
  - Validation runs before saving, and the page scrolls to the first error. Save errors are shown in Hebrew.
- **Settings:**
  - Backup status, with a clear warning that without a backup, deleting the app or clearing data loses the recipes.
  - Backup flow: `updateUser({ email })`, then a 6-digit code checked with `verifyOtp({ type: 'email_change' })`. A pending `new_email` resumes at the code step.
  - Restore flow: `signInWithOtp({ shouldCreateUser: false })`, then `verifyOtp({ type: 'email' })`, then the app reloads.
  - JSON export (recipes plus shopping list) and import. Import adds rows, never overwrites, remaps shopping items' recipe ids, and copies same-account images to new files.
  - "מחק את כל הנתונים": deletes shopping items, recipes (share links cascade) and every file under `{user_id}/`, then signs out. The app then reloads and gets a fresh anonymous user.
  - Links to `/install` and `/privacy`.
- **Privacy:** what is stored, where (Supabase, EU Frankfurt), no ads or tracking, how to delete, and terms (users are responsible for content, imports keep credit links, videos are never copied).

## Verified
- From `recipe-app/`: `npm run build` OK. `npx vitest run`: 35 tests in 5 files pass (image size math, filter, validation, backup parsing, source helpers).
- `npm run lint`: 0 errors. The only 2 warnings are in `src/lib/auth.tsx`, which is pre-existing scaffold code.
- **Live smoke test** with Playwright/Chromium at 375x812 against `npm run dev` and the real Supabase project, run several times with no console errors. It checked:
  - Empty state, the required-title error, and creating a recipe with an image upload, tags, ingredients (including reordering) and steps. The TikTok link became source type `tiktok`.
  - The view page with its hero image, "add 1 item to shopping list" with its toast, inline notes, the favorite toggle, and editing then saving.
  - `/new` prefilled from `NewRecipeRouteState.draft`, then saved.
  - Search, favorites and tag filters on Home.
  - JSON export, then import (4 recipes; the imported copy has its own image file and it loads).
  - Deleting a recipe, then the not-found page.
  - Delete-all, ending on the empty state with a new anonymous user.
- **Performance:** with 200 imported recipes (10 ingredients each), Home reached 200 cards in about 1.4 s cold, including auth and network, in the dev build. Six keystrokes of search took about 100 ms including re-render.

## Not verified
- **Email backup and restore were not run end to end:** I have no inbox to receive codes. The calls follow the supabase-js v2 API and typecheck.
- **Real phones** (iOS Safari HEIC decoding, the camera picker, safe areas in standalone mode) were not tested; only desktop Chromium with phone viewport emulation.
- **ShareButton** is still track A's disabled stub.

## Manual dashboard steps (Supabase → Authentication)
1. **Email templates.** Put `{{ .Token }}` in:
   - **"Change Email Address"**, used by backup (`email_change`).
   - **"Magic Link"**, used by restore (`signInWithOtp`).

   Example body: `<p>קוד האימות שלך: <strong>{{ .Token }}</strong></p>`. You can drop the link, since the app only uses the code.
2. **Custom SMTP** (Authentication → Emails → SMTP settings). The built-in sender only delivers to the project's team members and has a very low hourly limit, so real users will not get codes without it.
3. **Check settings:**
   - The email provider is enabled.
   - The OTP length is 6. The input accepts 6–10 digits, but the Hebrew hint says 6.
   - Anonymous sign-ins stay enabled.

## Follow-ups / requests for the main session
- **Deleting the auth user** needs the service role. "Delete all" removes all data and signs out but leaves an empty anonymous `auth.users` row. Suggested fix: a `delete-account` Edge Function that calls `auth.admin.deleteUser(uid)` (rows cascade). Separately, consider a scheduled cleanup of stale anonymous users.
- **Bundle size:** the main chunk is now 532 KB (482 KB on `main`), which triggers Vite's 500 KB warning. The fix belongs in `App.tsx`, which B may not edit: `React.lazy` + `Suspense` for routes, at least Settings, Privacy, RecipeEdit, CookMode, Shopping and InstallHelp.
- **Restore switches accounts:** recipes saved on the new device's anonymous account before a restore are not merged. The UI tells users to export first, then import after restoring. A server-side merge would need the service role.
- **Live test data:** my smoke tests ran against the live project. Every successful run ended with "delete all". Three early runs failed before that step and left test rows in three anonymous accounts. Each has about 3 recipes titled "שקשוקה של סבתא חריפה" / "פסטה ברוטב עגבניות", 1–2 shopping items and 1 image. The tests also created roughly 12 empty anonymous users. Cleanup needs the service role. First find the leftover test accounts (read only):
  ```sql
  select user_id, count(*) from public.recipes
  where title in ('שקשוקה של סבתא חריפה', 'פסטה ברוטב עגבניות') group by user_id;
  ```
  Then delete those users in Authentication → Users. Their rows cascade; their storage folders `recipe-images/<user_id>/` must be emptied separately. Empty anonymous test users can be left for a general cleanup of stale anonymous users.
- **No contract change needed.** `RecipeDraft`, `NewRecipeRouteState` and `Recipe` were used as they are.
