-- Display names, "who added it" on shared shopping lists, and credit on shared recipes.

-- ───────────── profiles ─────────────
-- An optional first name the user picks (the app has no accounts, users are anonymous).
-- Others see it only through the functions below: on a shopping list they share, and as
-- "shared by" on a recipe copied from a link.
create table public.profiles (
  user_id       uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  display_name  text not null check (char_length(btrim(display_name)) between 1 and 40),
  updated_at    timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "own profile" on public.profiles
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.profiles to authenticated;
-- The `share` function reads the recipe owner's name for the credit line.
grant select on public.profiles to service_role;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ───────────── who added a shopping item ─────────────
alter table public.shopping_items
  add column added_by uuid default auth.uid() references auth.users (id) on delete set null;

-- Same as before, plus: you can only add items in your own name.
drop policy "shopping list insert" on public.shopping_items;
create policy "shopping list insert" on public.shopping_items
  for insert to authenticated
  with check (
    (shopping_items.user_id = (select auth.uid())
     or exists (select 1 from public.shopping_members m
                where m.owner_id = shopping_items.user_id and m.member_id = (select auth.uid())))
    and (added_by is null or added_by = (select auth.uid()))
    and (recipe_id is null or exists (
      select 1 from public.recipes r where r.id = recipe_id and r.user_id = (select auth.uid())))
  );

-- Names of the people on a list (owner and members), for whoever is on that list.
create function public.shopping_list_people(list_owner uuid)
returns table (user_id uuid, display_name text)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.display_name
  from public.profiles p
  where (select auth.uid()) is not null
    and (
      (select auth.uid()) = list_owner
      or exists (select 1 from public.shopping_members m
                 where m.owner_id = list_owner and m.member_id = (select auth.uid()))
    )
    and (
      p.user_id = list_owner
      or p.user_id in (select m.member_id from public.shopping_members m where m.owner_id = list_owner)
    );
$$;

revoke execute on function public.shopping_list_people(uuid) from public, anon;
grant execute on function public.shopping_list_people(uuid) to authenticated;

-- ───────────── credit on shared recipes ─────────────
-- The sharer's name at the time the copy was saved ("שותף ע״י דנה"). Set by the share function.
alter table public.recipes
  add column shared_by_name text check (shared_by_name is null or char_length(shared_by_name) <= 40);
