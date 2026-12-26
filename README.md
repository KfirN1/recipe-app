# Recipes (מתכונים)

A recipe book for the phone. Save recipes from cooking sites, TikTok and Instagram or write your own,
then cook from them step by step and share shopping lists. The interface is in Hebrew.

**Live app:** <https://kfirn1.github.io/recipe-app/>

## Features

- **Import from a link**: reads the recipe data that cooking sites publish, and finds ingredients and steps in video captions
- **Import from a screenshot or pasted text**, processed on the device
- **Cooking mode** with timers found in the recipe's text
- **Shopping lists** grouped by supermarket aisle, which several people can share
- **Installs on the home screen** (PWA) on iPhone and Android

## Architecture

```
                      ┌─► Supabase: Postgres with row-level security, storage, anonymous sign-in
browser (React PWA) ──┤
                      └─► link import: { url } ──► recipe draft
                             live site: Supabase Edge Function (TypeScript)
                             Docker:    import-service (Python, FastAPI)
```

The link import runs on a server because a browser may not read other sites. It has two implementations
with the same request and the same error codes. The live site uses the Edge Function, so there is no
server to maintain. The Python service does the same job in a container. Their tests share the same sample pages.

| Folder | Contents |
|---|---|
| `recipe-app/` | the app: React, TypeScript, Vite, Tailwind |
| `import-service/` | the import service: Python, FastAPI, httpx, BeautifulSoup |
| `supabase/` | SQL migrations and Edge Functions |

### How the import service works

1. **Checks the address.** Users choose the address, so the service refuses private and internal ones (SSRF), again on every redirect.
2. **Downloads the page**, with limits on time, size and number of redirects.
3. **Reads the recipe** from the page's schema.org JSON-LD. Sites write it in many shapes: nested in a graph, split into sections, or as one long string.
4. **Copies the image** to the user's storage folder with the user's own token, so the database's access rules apply.

If a page has no recipe data, the service returns its text, and the app looks for a recipe there with the same rules it uses for pasted text.

## Run with Docker

You need Docker and a Supabase project with the migrations in `supabase/migrations/` applied and anonymous sign-ins enabled.

```bash
cp recipe-app/.env.example recipe-app/.env.local   # fill in the project URL and the publishable key
docker compose --env-file recipe-app/.env.local up --build
```

Open <http://localhost:8080>. The API documentation is at <http://localhost:8080/api/docs>.

To try the import service alone, without Supabase:

```bash
docker build -t import-service import-service
docker run --rm -p 127.0.0.1:8000:8000 import-service
curl -X POST http://localhost:8000/api/import -H "Content-Type: application/json" -d '{"url": "https://..."}'
```

## Tests

```bash
cd import-service && pip install -r requirements-dev.txt && python -m pytest
cd recipe-app && npm ci && npx vitest run
```

GitHub Actions runs the Python tests and starts the Docker setup on every pull request, and runs the app's tests before each deployment.

## Development

I built this project with Claude Code, an AI coding tool.
