-- Several categories per recipe, and the user's own folders ("מתכונים לילד").
-- Before: recipes.category held one category, set only by hand. Now:
--   * recipes.categories: any number of categories (the app suggests חלבי / בשרי / פרווה /
--     טבעוני from the ingredients). The old `category` column stays for older app versions and
--     is copied into `categories` once here; the app no longer writes it.
--   * recipe_folders: folders a user makes. recipes.folder_ids lists the folders a recipe is in.
--     Deleting a folder takes it out of every recipe (trigger below). The recipes themselves stay.

-- ───────────── categories ─────────────
alter table public.recipes
  add column categories text[] not null default '{}'
    check (cardinality(categories) <= 20 and array_position(categories, null) is null);

update public.recipes
  set categories = array[category]
  where category is not null and btrim(category) <> '';

-- ───────────── folders ─────────────
create table public.recipe_folders (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 40),
  emoji       text not null default '📁' check (char_length(emoji) between 1 and 16),
  created_at  timestamptz not null default now()
);

create index recipe_folders_owner_idx on public.recipe_folders (owner_id, created_at);

alter table public.recipe_folders enable row level security;

create policy "own folders" on public.recipe_folders
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

grant select, insert, update, delete on public.recipe_folders to authenticated;

alter table public.recipes
  add column folder_ids uuid[] not null default '{}'
    check (cardinality(folder_ids) <= 50 and array_position(folder_ids, null) is null);

-- A recipe may only list folders of its own owner (someone else's folder id would leak nothing,
-- but it keeps the data clean).
create function public.check_recipe_folders() returns trigger
language plpgsql set search_path = '' as $$
begin
  if cardinality(new.folder_ids) > 0 and exists (
    select 1 from unnest(new.folder_ids) as f(id)
    where not exists (
      select 1 from public.recipe_folders rf where rf.id = f.id and rf.owner_id = new.user_id)
  ) then
    raise exception 'unknown folder' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger recipes_check_folders before insert or update of folder_ids on public.recipes
  for each row execute function public.check_recipe_folders();

-- Deleting a folder takes it out of the owner's recipes.
create function public.forget_deleted_folder() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.recipes
    set folder_ids = array_remove(folder_ids, old.id)
    where user_id = old.owner_id and old.id = any (folder_ids);
  return old;
end;
$$;

create trigger recipe_folders_forget after delete on public.recipe_folders
  for each row execute function public.forget_deleted_folder();

-- ───────────── updated_at ─────────────
-- Home lists recipes by updated_at. Sorting a recipe into a folder or a category (or the app
-- filling in categories for older recipes) is not an edit of the recipe, so it keeps its place.
create function public.touch_recipe_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) - 'categories' - 'folder_ids' - 'updated_at')
     is distinct from (to_jsonb(old) - 'categories' - 'folder_ids' - 'updated_at') then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger recipes_touch on public.recipes;
create trigger recipes_touch before update on public.recipes
  for each row execute function public.touch_recipe_updated_at();
