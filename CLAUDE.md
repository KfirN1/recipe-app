# Recipe app ("המתכונים שלי")

A PWA for saving recipes (own recipes, TikTok/Instagram videos, recipe websites), installed on the phone home screen (iPhone and Android). This is also Kfir's practice project for Claude Code features: agents, parallel sessions, worktrees, skills and reviews. The approved plan is in `C:\Users\USER10\.claude\plans\distributed-scribbling-puzzle-of-7a51c856-5412-417a-9be0-75224f7825c7.md`.

## Layout
- `recipe-app/`: React 19 + Vite + TypeScript + Tailwind v4 + vite-plugin-pwa. Run every npm command from here.
- `supabase/migrations/`: SQL schema. RLS is on for every table. `supabase/functions/`: Deno Edge Functions.
- `import-service/`: Python (FastAPI) version of the link import, used only by the Docker setup (`docker-compose.yml`). The live site uses the Edge Function. When you change the import rules or error codes in one, change the other.
- `.github/workflows/`: `deploy.yml` deploys to GitHub Pages at `/recipe-app/`. `docker.yml` tests the Python service and the Docker setup.

## Commands (from `recipe-app/`)
- `npm run dev`: dev server. `npm run build`: typecheck and build. `npx vitest run`: tests. `npm run lint`: oxlint.
- From `import-service/`: `python -m pytest`. From the repository root: `docker compose --env-file recipe-app/.env.local up --build`.
- `npx pwa-assets-generator`: regenerate icons from `public/logo.svg`.

## Rules
- **UI language:** Hebrew, right-to-left (`<html dir="rtl">`). Write every user-facing string in Hebrew. Use logical Tailwind classes (`ms-`/`me-`/`ps-`/`pe-`/`start`/`end`) rather than `ml`/`mr`/`left`/`right`.
- **Mobile first:** at least 44px tap targets. Respect `env(safe-area-inset-*)`.
- **Data access:** only through `src/lib/api/*`, with the single client from `src/lib/supabase.ts`. Pages never call `supabase.from` directly.
- **Shared contract:** the types are in `src/lib/types.ts` and must match the migration. Change both together, and only in the main session, not inside a parallel track.
- **Routes:** every route is defined in `src/App.tsx`. Tracks do not edit it.
- **No login screen:** users are anonymous Supabase users (`signInAnonymously`). Never add password auth.
- **Secrets:** never put the service_role / secret key in `recipe-app/`. Only Edge Functions use it, through `Deno.env`.
- **Router:** `HashRouter`, which GitHub Pages needs. Links look like `#/recipe/<id>`.
- **Dependencies:** no new runtime dependencies without a good reason. Prefer the platform.

## Parallel tracks (file ownership)
- **Track A, import and share:** `supabase/functions/import-recipe/*`, `supabase/functions/share/*`, `src/lib/api/import.ts`, `src/lib/api/share.ts`, `src/components/ShareButton.tsx`, `src/pages/AddFromLink.tsx`, `src/pages/SharedRecipe.tsx`.
- **Track B, recipes:** `src/lib/api/recipes.ts`, `src/lib/image.ts`, `src/pages/{Home,RecipeView,RecipeEdit,Settings,Privacy}.tsx`, plus new components under `src/components/recipe/`.
- **Track C, cooking and shopping:** `src/lib/api/shopping.ts`, `src/pages/{CookMode,Shopping,InstallHelp}.tsx`, plus new components under `src/components/cook/` and `src/components/shopping/`.
- **Added during the merge:** `src/lib/api/account.ts` (backup, export, delete-all) belongs to B. `src/lib/install/*` belongs to C. `installPrompt` is imported in `main.tsx`, because the pages are lazy-loaded.
- **Outside your track:** don't edit files owned by another track. If you need a change in shared code, note it in your final report instead.
