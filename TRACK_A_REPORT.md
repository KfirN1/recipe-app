# Track A report: import from a link, and sharing

Branch: `claude/intelligent-fermi-vtkwps`, cut from `main` at `1cce481`.

## Action needed before deploy: `service_role` table grants

The `share` function reads and writes `public.recipes` and reads `public.recipe_shares` with the service role. The service role skips RLS, but it still needs table privileges. The init migration says this project "does NOT auto-expose new tables" and grants only to `authenticated`. So `service_role` probably has **no** privileges on these tables, and the function would fail with `permission denied` (it returns HTTP 500).

I could not check this, because I have no secret key. Please check, and if needed add a migration in the main session. I did not touch migrations.

```sql
grant select, insert on public.recipes to service_role;
grant select on public.recipe_shares to service_role;
```

Storage needs nothing new, because `service_role` already bypasses the storage policies.

## Files changed (all in track A)

New:
- `supabase/functions/import-recipe/index.ts`: the handler. It checks the JWT, applies the SSRF guard, handles TikTok, Instagram and websites, and copies the image into storage.
- `supabase/functions/import-recipe/parse.ts`: pure parsing with no Deno APIs. It reads JSON-LD and og:/twitter: tags, and TikTok oEmbed.
- `supabase/functions/import-recipe/ssrf.ts`: pure URL and host checks, and TikTok/Instagram detection.
- `supabase/functions/import-recipe/parse.test.ts` (23 tests) and `ssrf.test.ts` (10 tests).
- `supabase/functions/import-recipe/fixtures/`: 3 recipe-site shapes (WordPress/Yoast `@graph`; a top-level array with `HowToSection[]`; `mainEntity` with instructions as one string), an og-only page with broken JSON-LD, an Instagram page and a TikTok oEmbed JSON.
- `supabase/functions/share/index.ts`.
- `recipe-app/src/lib/api/import.test.ts` (3 tests, with the Supabase client mocked).
- `TRACK_A_REPORT.md` (this file).

Rewritten (exported signatures kept):
- `recipe-app/src/lib/api/import.ts`: `importFromUrl`. New exports: `ImportError` (Hebrew `message`, plus `code`), `extractUrl`, `shareTokenFromUrl`.
- `recipe-app/src/lib/api/share.ts`: `createShare`, `revokeShare`, `getShared`, `saveSharedCopy`, `shareLink`. New exports: `getActiveShare`, `ShareNotFoundError`.
- `recipe-app/src/components/ShareButton.tsx`, `recipe-app/src/pages/AddFromLink.tsx`, `recipe-app/src/pages/SharedRecipe.tsx`.

I did not edit `types.ts`, `App.tsx`, the migration or any other track's files.

## Behaviour

**import-recipe** (`POST { url }` returns a `RecipeDraft`; errors return `{ error: code }`)
- Auth: it needs a Bearer token and checks it with `auth.getUser`. The client it uses is built from the anon key plus the caller's `Authorization` header, so RLS applies to the image upload. It never uses the service role.
- SSRF guard: http/https only; no `user:pass@`; ports 80 and 443 only; URLs up to 2000 characters. It blocks `localhost`, `*.localhost`, `*.local`, `*.internal`, `*.lan` and single-label names. It also blocks private, loopback, link-local, CGNAT, multicast and reserved IPv4 literals, including decimal, hex, octal and short forms (the URL parser normalises them), and loopback, ULA, link-local, multicast, NAT64 and IPv4-mapped IPv6 literals.
- Fetching: redirects are followed manually, at most 3, and every hop is checked again. There is an 8s timeout per fetch and a 3MB cap enforced while streaming. As an extra step, it also resolves A/AAAA records with `Deno.resolveDns` and rejects private answers. It skips that check if the runtime cannot resolve DNS. A DNS-rebinding window remains between that check and the fetch.
- TikTok: `vm.`/`vt.tiktok.com` links are resolved to the full video URL first, then sent to the official oEmbed. The caption's first line, without hashtags and at most 80 characters, becomes the title. The full caption plus "מאת @user בטיקטוק" becomes the description, and the thumbnail becomes the image. If oEmbed fails, the draft is "מתכון מטיקטוק" with the link only.
- Instagram: one plain fetch for og: tags, and a quiet fallback to "מתכון מאינסטגרם" with the link only. There are no scraping workarounds.
- Websites: a JSON-LD `Recipe` found anywhere (`@graph`, arrays, `@type` arrays, `mainEntity`). It reads `recipeIngredient`, splitting a leading amount and unit in Hebrew or English ("2 כוסות" / "קמח"); lines without one stay whole. Instructions can be a string (split on lines, numbering removed), `HowToStep[]` or `HowToSection[]` (each section name becomes a step ending in ":" when there are several). Durations are read in ISO-8601. If `cookTime` is missing it uses `totalTime − prepTime`. `recipeYield` gives the first integer. Images can be a string, an array or an `ImageObject`, and relative URLs are resolved. `keywords` become up to 8 tags. Without JSON-LD it falls back to og:/twitter:/`<title>`, then to "מתכון מ-<host>".
- Image: only `image/jpeg|png|webp`, at most 3MB. **Path:** `${uid}/${uuid}.<ext>`, where the extension matches the content type (`.jpg`, `.png` or `.webp`). This is not always `.jpg`, so the extension never lies about the bytes. If the copy fails, `image_path` is `null` and the import still succeeds.
- Error codes: `unauthorized` 401, `invalid_url` 400, `blocked_url` 400, `not_found`/`fetch_failed`/`too_many_redirects` 502, `timeout` 504, `too_large` 413. `import.ts` turns each one into a Hebrew message.

**share**
- `GET ?token=` returns `SharedRecipeView`: only the 11 whitelisted fields, plus a 1-hour signed image URL. It returns 404 for an unknown, malformed or revoked token. It never returns `id`, `user_id`, `owner_id` or `notes`.
- `POST { token }` copies the recipe: `user_id` = the caller (set explicitly, since the service role skips RLS defaults), `shared_from` = the original id, `source_url` kept, `notes` cleared, `is_favorite` false. The image is copied to `${caller}/${uuid}.<ext>`. If the insert fails, the copied image is removed. It is idempotent: saving the same recipe again returns the caller's earlier copy, and an owner saving their own link gets their own id.
- Both: CORS for `GET`/`POST`/`OPTIONS`. The service key comes from `SUPABASE_SERVICE_ROLE_KEY`, or from `SUPABASE_SECRET_KEYS` (the new key format) as a fallback.

**UI**
- `ShareButton`: on mount it looks up an existing active link, so a tap can open `navigator.share` straight away (iOS rejects it after a slow request). Otherwise it creates the link, then shares it. Fallback: copy to the clipboard plus a toast. Closing the share sheet without sharing shows nothing. When a link exists it also shows "בטל שיתוף", with a confirm dialog. Tap targets are at least 44px.
- `SharedRecipe` (`#/s/:token`): a read-only preview with a source credit (link + host). It has loading, not-found and retry states. "שמור לספר שלי" saves, then calls `navigate('/recipe/:newId', { replace: true })`. In iOS Safari outside the installed app (`navigator.standalone !== true`) it shows a hint and a "העתק קישור" button.
- `AddFromLink`: a URL input (`dir="ltr"`, `noValidate`, so pasted text with words around the link still works). "📋 הדבק קישור" appears only when `clipboard.readText` exists. It autostarts on `?url=`, once, StrictMode-safe. It takes the first URL out of shared text, and adds `https://` to a bare `example.com/...`. Our own `#/s/<token>` links navigate to the shared page. Otherwise it calls `importFromUrl` and then `navigate('/new', { state: { draft }, replace: true })`. There are Hebrew loading and error states. "הוסף ידנית" links to `/new`. After a failed import, that link carries `{ draft: { title: '', source_type, source_url } }` so the link isn't lost.

## Verified, and how

- `npm run build`: clean.
- `npm run lint`: 0 errors. The only warnings are 2 older ones in `src/lib/auth.tsx`, which is not my file.
- `npx vitest run`: 3 files, 36 tests passing.
- `deno check import-recipe/index.ts share/index.ts` with Deno 2.9.9: clean. Imports use `npm:@supabase/supabase-js@2`, so no import map is needed.
- **Live database (real project, two throwaway anonymous users, test rows deleted afterwards):**
  - the `createShare` lookup and insert both work; the token is 22 characters (it matches the function's `^[A-Za-z0-9_-]{16,64}$`);
  - the second lookup returns the same active share, so links are reused;
  - user B cannot see A's share rows and cannot create a share for A's recipe (RLS error);
  - `revokeShare` works, and afterwards there is no active share.
- **import-recipe run locally under Deno, against the live auth:**
  - with no token: 401;
  - with garbage: `invalid_url`;
  - with `127.0.0.1`, `169.254.169.254` and `ftp:`: `blocked_url`;
  - CORS preflight: OK;
  - Instagram and TikTok: the quiet link-only fallbacks, since the outside hosts are blocked from this container;
  - a website: `fetch_failed` (blocked host).
- **Browser (Playwright, iPhone user agent, functions mocked because they are not deployed):**
  - the shared page renders RTL with the iOS hint;
  - `?url=` autostarts and shows the Hebrew timeout error;
  - pasting text that contains a `#/s/<token>` link navigates to the shared page.
  - This caught and fixed two bugs: a StrictMode remount left the autostarted import spinning forever, and `type="url"` validation blocked pasted text with words around the link.

## Not verified

- The deployed functions: not deployed, so there were no live end-to-end calls.
- Real fetches of recipe sites, TikTok oEmbed and Instagram: those hosts are blocked from this container. The parser is covered by the fixtures instead.
- The image copy into storage (import and share), and the whole `share` function: no service key, and no outside image host reachable.
- Whether `Deno.resolveDns` is available in the hosted Edge runtime. If it isn't, the DNS check skips itself.
- A real iPhone or Android: `navigator.share`, clipboard permissions, Android share_target → `#/add?url=`.

## Deploy

From the repo root, after adding the grants above if they are needed:

```
supabase functions deploy import-recipe share
```

- No secrets to set. `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` (or the new `SUPABASE_PUBLISHABLE_KEYS` and `SUPABASE_SECRET_KEYS`) are injected by Supabase.
- `verify_jwt` stays at its default (on). Both functions also check the JWT themselves with `auth.getUser`. If the project uses the new asymmetric JWT signing keys and the gateway rejects valid user tokens, redeploy with `--no-verify-jwt`: the in-function check still enforces auth.
- Smoke test after deploy: in the app, add `https://www.allrecipes.com/recipe/...` or a Hebrew recipe site, and a TikTok link. Share a recipe, open the link in another browser, and save it.

## Contract and other-track notes

- **No `types.ts` change is required.** `image_path` may end in `.png` or `.webp` (see above). The `types.ts` comment says `.jpg`; update the comment if you like.
- **Track B (`RecipeEdit`)** should accept a `NewRecipeRouteState.draft` that has an empty `title` (the manual fallback after a failed import) and an `image_path` that already exists in storage. On save it should keep `source_type`, `source_url` and `image_path`. If the user discards the draft, the imported image stays orphaned in their folder: a small cleanup, optional.
- **Track B (`RecipeView`)** places `<ShareButton recipeId={id} />`. It renders a small inline flex row (the "שתף" and "בטל שיתוף" buttons) and a fixed toast above the tab bar.
- **Track B (`deleteRecipe`)**: shares are removed by `on delete cascade`, and copies keep working (`shared_from` is set to null).
