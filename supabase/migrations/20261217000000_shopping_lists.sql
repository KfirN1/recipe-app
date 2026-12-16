-- Several shopping lists per user, all usable at once.
-- Before: one list per user (shopping_items.user_id), and a member could join one other list
-- at a time, which replaced their own. Now:
--   * shopping_lists: every user has a default list ("הרשימה שלי") and can open more lists.
--   * shopping_list_members: joining a list adds it next to the others (no more "leave to go back").
--   * shopping_items.list_id says which list an item is on. user_id stays the list owner's id
--     (a trigger keeps it in step), so backups and "delete everything" keep working by user.
--   * shopping_shares.list_id: each list has its own invite link.

-- ───────────── lists ─────────────
create table public.shopping_lists (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 40),
  is_default  boolean not null default false,
  created_at  timestamptz not null default now()
);

create unique index shopping_lists_one_default on public.shopping_lists (owner_id) where is_default;
create index shopping_lists_owner_idx on public.shopping_lists (owner_id, created_at);

create table public.shopping_list_members (
  list_id    uuid not null references public.shopping_lists (id) on delete cascade,
  member_id  uuid not null references auth.users (id) on delete cascade,
  joined_at  timestamptz not null default now(),
  primary key (list_id, member_id)
);

create index shopping_list_members_member_idx on public.shopping_list_members (member_id);

-- ───────────── move the existing data ─────────────
insert into public.shopping_lists (owner_id, name, is_default)
select s.owner_id, 'הרשימה שלי', true
from (
  select user_id as owner_id from public.shopping_items
  union select owner_id from public.shopping_shares
  union select owner_id from public.shopping_members
) s;

alter table public.shopping_items
  add column list_id uuid references public.shopping_lists (id) on delete cascade;
update public.shopping_items i
  set list_id = l.id
  from public.shopping_lists l
  where l.owner_id = i.user_id and l.is_default;
alter table public.shopping_items alter column list_id set not null;
create index shopping_items_list_idx on public.shopping_items (list_id, created_at);

insert into public.shopping_list_members (list_id, member_id, joined_at)
select l.id, m.member_id, m.joined_at
from public.shopping_members m
join public.shopping_lists l on l.owner_id = m.owner_id and l.is_default;

alter table public.shopping_shares
  add column list_id uuid references public.shopping_lists (id) on delete cascade;
update public.shopping_shares s
  set list_id = l.id
  from public.shopping_lists l
  where l.owner_id = s.owner_id and l.is_default;
alter table public.shopping_shares alter column list_id set not null;
create index shopping_shares_list_idx on public.shopping_shares (list_id);

-- ───────────── who may use a list ─────────────
-- security definer so the policies below can look at lists and members without RLS recursion.
create function public.is_list_owner(list uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shopping_lists l
                 where l.id = list and l.owner_id = (select auth.uid()));
$$;

create function public.can_use_list(list uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shopping_lists l
                 where l.id = list and l.owner_id = (select auth.uid()))
      or exists (select 1 from public.shopping_list_members m
                 where m.list_id = list and m.member_id = (select auth.uid()));
$$;

revoke execute on function public.is_list_owner(uuid), public.can_use_list(uuid) from public, anon;
grant execute on function public.is_list_owner(uuid), public.can_use_list(uuid) to authenticated;

alter table public.shopping_lists        enable row level security;
alter table public.shopping_list_members enable row level security;

create policy "lists read" on public.shopping_lists
  for select to authenticated
  using (owner_id = (select auth.uid()) or public.can_use_list(id));
create policy "lists create" on public.shopping_lists
  for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "lists rename" on public.shopping_lists
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
-- The default list stays: items added from a recipe always have somewhere to go.
create policy "lists delete" on public.shopping_lists
  for delete to authenticated
  using (owner_id = (select auth.uid()) and not is_default);

grant select, insert, delete on public.shopping_lists to authenticated;
grant update (name) on public.shopping_lists to authenticated;

-- Joining goes through join_shopping_list() (it checks the token). Members can leave, and
-- owners can see and remove the members of their lists.
create policy "list members read" on public.shopping_list_members
  for select to authenticated
  using (member_id = (select auth.uid()) or public.is_list_owner(list_id));
create policy "list members leave or remove" on public.shopping_list_members
  for delete to authenticated
  using (member_id = (select auth.uid()) or public.is_list_owner(list_id));

grant select, delete on public.shopping_list_members to authenticated;

-- Share links: only for a list I own.
drop policy "own shopping shares" on public.shopping_shares;
create policy "own shopping shares" on public.shopping_shares
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and public.is_list_owner(list_id));

-- ───────────── shopping items ─────────────
drop policy "shopping list read" on public.shopping_items;
drop policy "shopping list insert" on public.shopping_items;
drop policy "shopping list update" on public.shopping_items;
drop policy "shopping list delete" on public.shopping_items;

create policy "shopping list read" on public.shopping_items
  for select to authenticated
  using (public.can_use_list(list_id));

-- Added in your own name; recipe_id may only point at your own recipe (as before).
create policy "shopping list insert" on public.shopping_items
  for insert to authenticated
  with check (
    public.can_use_list(list_id)
    and (added_by is null or added_by = (select auth.uid()))
    and (recipe_id is null or exists (
      select 1 from public.recipes r where r.id = recipe_id and r.user_id = (select auth.uid())))
  );

create policy "shopping list update" on public.shopping_items
  for update to authenticated
  using (public.can_use_list(list_id));

create policy "shopping list delete" on public.shopping_items
  for delete to authenticated
  using (public.can_use_list(list_id));

-- (column grants stay: updates may only change text and checked.)

-- An item without list_id (a backup restore, or an app version from before this migration)
-- goes to the default list of the user_id it names, or the caller's. user_id always becomes
-- the list owner. The insert policy above still decides whether the caller may use that list.
create function public.shopping_items_set_list() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  list_owner uuid;
begin
  if new.list_id is null then
    list_owner := coalesce(new.user_id, auth.uid());
    insert into public.shopping_lists (owner_id, name, is_default)
      values (list_owner, 'הרשימה שלי', true)
      on conflict (owner_id) where is_default do nothing;
    select l.id into new.list_id from public.shopping_lists l
      where l.owner_id = list_owner and l.is_default;
  end if;
  select l.owner_id into new.user_id from public.shopping_lists l where l.id = new.list_id;
  return new;
end;
$$;

create trigger shopping_items_set_list before insert on public.shopping_items
  for each row execute function public.shopping_items_set_list();

-- ───────────── functions ─────────────

-- Every list I can use, for the tabs on the Shopping page: my default list first, then the
-- lists I opened, then the ones I joined. Creates my default list the first time.
create function public.my_shopping_lists() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  insert into public.shopping_lists (owner_id, name, is_default) values (me, 'הרשימה שלי', true)
    on conflict (owner_id) where is_default do nothing;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
        'id', l.id,
        'name', l.name,
        'is_default', l.is_default,
        'is_owner', l.owner_id = me,
        'owner_id', l.owner_id,
        'owner_name', p.display_name,
        'member_count', (select count(*) from public.shopping_list_members m where m.list_id = l.id),
        'open_count', (select count(*) from public.shopping_items i where i.list_id = l.id and not i.checked)
      ) order by (l.owner_id <> me), (not l.is_default), l.created_at)
    from public.shopping_lists l
    left join public.profiles p on p.user_id = l.owner_id
    where l.owner_id = me
       or exists (select 1 from public.shopping_list_members m where m.list_id = l.id and m.member_id = me)
  ), '[]'::jsonb);
end;
$$;

-- The list behind a link, for the "join or copy" screen. null when the link is unknown or revoked.
create or replace function public.shared_shopping_list(share_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  list public.shopping_lists;
begin
  if me is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  select l.* into list
    from public.shopping_shares s join public.shopping_lists l on l.id = s.list_id
    where s.token = share_token and s.revoked_at is null;
  if list.id is null then
    return null;
  end if;
  return jsonb_build_object(
    'list_id', list.id,
    'name', list.name,
    'is_default', list.is_default,
    'owner_name', (select p.display_name from public.profiles p where p.user_id = list.owner_id),
    'is_owner', list.owner_id = me,
    'is_member', exists (select 1 from public.shopping_list_members m
                         where m.list_id = list.id and m.member_id = me),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('text', i.text, 'checked', i.checked) order by i.created_at)
      from (select text, checked, created_at from public.shopping_items
            where list_id = list.id order by created_at limit 500) i
    ), '[]'::jsonb)
  );
end;
$$;

-- Join the list behind a link. It is added next to my other lists. Returns the list id.
create or replace function public.join_shopping_list(share_token text) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  list public.shopping_lists;
begin
  if me is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  select l.* into list
    from public.shopping_shares s join public.shopping_lists l on l.id = s.list_id
    where s.token = share_token and s.revoked_at is null;
  if list.id is null then
    raise exception 'share_not_found' using errcode = 'P0002';
  end if;
  if list.owner_id <> me then
    insert into public.shopping_list_members (list_id, member_id) values (list.id, me)
      on conflict do nothing;
  end if;
  return list.id;
end;
$$;

-- Copy the open (unchecked) items of the list behind a link into one of my lists
-- (target_list, or my default list). Returns how many were copied.
drop function public.copy_shared_shopping_list(text);
create function public.copy_shared_shopping_list(share_token text, target_list uuid default null) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  source uuid;
  target uuid := target_list;
  copied int;
begin
  if me is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  select s.list_id into source
    from public.shopping_shares s where s.token = share_token and s.revoked_at is null;
  if source is null then
    raise exception 'share_not_found' using errcode = 'P0002';
  end if;
  if target is null or not public.can_use_list(target) then
    insert into public.shopping_lists (owner_id, name, is_default) values (me, 'הרשימה שלי', true)
      on conflict (owner_id) where is_default do nothing;
    select l.id into target from public.shopping_lists l where l.owner_id = me and l.is_default;
  end if;
  if target = source then
    return 0;
  end if;
  insert into public.shopping_items (list_id, text)
    select target, i.text from (
      select text, created_at from public.shopping_items
      where list_id = source and not checked order by created_at limit 500
    ) i order by i.created_at;
  get diagnostics copied = row_count;
  return copied;
end;
$$;

-- Names of the people on a list (owner and members), for whoever may use that list.
drop function public.shopping_list_people(uuid);
create function public.shopping_list_people(list uuid)
returns table (user_id uuid, display_name text)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.display_name
  from public.profiles p
  where public.can_use_list(list)
    and (
      p.user_id = (select l.owner_id from public.shopping_lists l where l.id = list)
      or p.user_id in (select m.member_id from public.shopping_list_members m where m.list_id = list)
    );
$$;

revoke execute on function public.my_shopping_lists(), public.shared_shopping_list(text),
  public.join_shopping_list(text), public.copy_shared_shopping_list(text, uuid),
  public.shopping_list_people(uuid) from public, anon;
grant execute on function public.my_shopping_lists(), public.shared_shopping_list(text),
  public.join_shopping_list(text), public.copy_shared_shopping_list(text, uuid),
  public.shopping_list_people(uuid) to authenticated;

-- The one-list-per-member table is replaced by shopping_list_members.
drop table public.shopping_members;
