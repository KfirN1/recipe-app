-- Initial schema for the recipe app.
-- Security model: every row belongs to auth.uid(); RLS on every table; explicit grants only
-- (the project does NOT auto-expose new tables). Anonymous users get the "authenticated" role.

-- ───────────── recipes ─────────────
create table public.recipes (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 200),
  source_type   text not null default 'manual'
                check (source_type in ('manual', 'website', 'tiktok', 'instagram', 'other')),
  source_url    text check (source_url is null or (source_url ~* '^https?://' and char_length(source_url) <= 2000)),
  image_path    text check (image_path is null or char_length(image_path) <= 300),
  description   text check (description is null or char_length(description) <= 5000),
  ingredients   jsonb not null default '[]'::jsonb check (jsonb_typeof(ingredients) = 'array'),
  steps         text[] not null default '{}',
  servings      int check (servings is null or servings between 1 and 1000),
  prep_minutes  int check (prep_minutes is null or prep_minutes between 0 and 10000),
  cook_minutes  int check (cook_minutes is null or cook_minutes between 0 and 10000),
  category      text check (category is null or char_length(category) <= 50),
  tags          text[] not null default '{}',
  notes         text check (notes is null or char_length(notes) <= 10000),
  is_favorite   boolean not null default false,
  shared_from   uuid references public.recipes (id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index recipes_user_updated_idx on public.recipes (user_id, updated_at desc);

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger recipes_touch before update on public.recipes
  for each row execute function public.touch_updated_at();

-- ───────────── shopping list ─────────────
create table public.shopping_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  text        text not null check (char_length(text) between 1 and 300),
  recipe_id   uuid references public.recipes (id) on delete set null,
  checked     boolean not null default false,
  created_at  timestamptz not null default now()
);

create index shopping_items_user_idx on public.shopping_items (user_id, created_at);

-- ───────────── share links ─────────────
-- 128-bit random token, base64url. Recipients never read this table directly:
-- the "share" Edge Function looks tokens up with the service role.
create table public.recipe_shares (
  token       text primary key default
              rtrim(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'), '='),
  recipe_id   uuid not null references public.recipes (id) on delete cascade,
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  revoked_at  timestamptz
);

create index recipe_shares_recipe_idx on public.recipe_shares (recipe_id);

-- ───────────── RLS ─────────────
alter table public.recipes        enable row level security;
alter table public.shopping_items enable row level security;
alter table public.recipe_shares  enable row level security;

create policy "own recipes" on public.recipes
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "own shopping items" on public.shopping_items
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (recipe_id is null or exists (
      select 1 from public.recipes r where r.id = recipe_id and r.user_id = (select auth.uid())))
  );

create policy "own shares" on public.recipe_shares
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.recipes r where r.id = recipe_id and r.user_id = (select auth.uid()))
  );

-- Explicit grants (anon gets nothing: the app always signs in, at least anonymously).
grant select, insert, update, delete on public.recipes, public.shopping_items to authenticated;
grant select, insert, update on public.recipe_shares to authenticated;  -- revoke = update revoked_at

-- ───────────── storage ─────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-images', 'recipe-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

-- Files live under "<user_id>/..." and only the owner can touch them.
create policy "own images read" on storage.objects for select to authenticated
  using (bucket_id = 'recipe-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own images insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'recipe-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own images update" on storage.objects for update to authenticated
  using (bucket_id = 'recipe-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own images delete" on storage.objects for delete to authenticated
  using (bucket_id = 'recipe-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
