-- The `share` Edge Function reads another user's recipe by token and copies it into
-- the caller's account, so it runs with the service role. The service role skips RLS
-- but still needs table privileges, and this project does not grant them automatically.
-- Keep these to exactly what `supabase/functions/share/index.ts` does.
grant select, insert on public.recipes to service_role;
grant select on public.recipe_shares to service_role;
