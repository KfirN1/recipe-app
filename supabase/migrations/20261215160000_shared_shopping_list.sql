-- Shared shopping lists.
-- Every user still has exactly one list: the shopping_items rows whose user_id is theirs.
-- The owner can share it by link. Whoever opens the link either
--   * joins it ("household"): both phones read and edit the same rows, live (Realtime), or
--   * copies the open items into the list they use now, and the two lists stay separate.
-- A user is a member of at most one other list at a time. While they are, the app shows
-- and fills that list instead of their own; their own rows wait until they leave.

-- ───────────── share links ─────────────
create table public.shopping_shares (
  token       text primary key default
              rtrim(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'), '='),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  revoked_at  timestamptz
);

create index shopping_shares_owner_idx on public.shopping_shares (owner_id);

-- ───────────── members ─────────────
-- member_id is the primary key: one shared list per member.
create table public.shopping_members (
  member_id  uuid primary key references auth.users (id) on delete cascade,
  owner_id   uuid not null references auth.users (id) on delete cascade,
  joined_at  timestamptz not null default now(),
  check (owner_id <> member_id)
);

create index shopping_members_owner_idx on public.shopping_members (owner_id);

alter table public.shopping_shares  enable row level security;
alter table public.shopping_members enable row level security;

create policy "own shopping shares" on public.shopping_shares
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- Nobody inserts membership rows directly: joining goes through join_shopping_list(), which
-- checks the token. Members can leave, and owners can see and remove their members.
create policy "my memberships" on public.shopping_members
  for select to authenticated
  using (member_id = (select auth.uid()) or owner_id = (select auth.uid()));
create policy "leave or remove members" on public.shopping_members
  for delete to authenticated
  using (member_id = (select auth.uid()) or owner_id = (select auth.uid()));

grant select, insert, update, delete on public.shopping_shares to authenticated;  -- stop sharing = update revoked_at
grant select, delete on public.shopping_members to authenticated;

-- ───────────── shopping items: owner or member ─────────────
drop policy "own shopping items" on public.shopping_items;

create policy "shopping list read" on public.shopping_items
  for select to authenticated
  using (
    shopping_items.user_id = (select auth.uid())
    or exists (select 1 from public.shopping_members m
               where m.owner_id = shopping_items.user_id and m.member_id = (select auth.uid()))
  );

-- recipe_id may only point at the caller's own recipe (as before).
create policy "shopping list insert" on public.shopping_items
  for insert to authenticated
  with check (
    (shopping_items.user_id = (select auth.uid())
     or exists (select 1 from public.shopping_members m
                where m.owner_id = shopping_items.user_id and m.member_id = (select auth.uid())))
    and (recipe_id is null or exists (
      select 1 from public.recipes r where r.id = recipe_id and r.user_id = (select auth.uid())))
  );

create policy "shopping list update" on public.shopping_items
  for update to authenticated
  using (
    shopping_items.user_id = (select auth.uid())
    or exists (select 1 from public.shopping_members m
               where m.owner_id = shopping_items.user_id and m.member_id = (select auth.uid()))
  );

create policy "shopping list delete" on public.shopping_items
  for delete to authenticated
  using (
    shopping_items.user_id = (select auth.uid())
    or exists (select 1 from public.shopping_members m
               where m.owner_id = shopping_items.user_id and m.member_id = (select auth.uid()))
  );

-- Updates may only tick items or fix their text: never move a row to another list or
-- re-point its recipe (an item a member added can point at the member's recipe).
revoke update on public.shopping_items from authenticated;
grant update (text, checked) on public.shopping_items to authenticated;

-- ───────────── functions (by token) ─────────────

-- The list behind a link, for the "join or copy" screen. null when the link is unknown or revoked.
create function public.shared_shopping_list(share_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  list_owner uuid;
begin
  if me is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  select s.owner_id into list_owner
    from public.shopping_shares s where s.token = share_token and s.revoked_at is null;
  if list_owner is null then
    return null;
  end if;
  return jsonb_build_object(
    'is_owner', list_owner = me,
    'is_member', exists (select 1 from public.shopping_members m
                         where m.owner_id = list_owner and m.member_id = me),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('text', i.text, 'checked', i.checked) order by i.created_at)
      from (select text, checked, created_at from public.shopping_items
            where user_id = list_owner order by created_at limit 500) i
    ), '[]'::jsonb)
  );
end;
$$;

-- Join the list behind a link (leaving any other shared list). Returns the list owner's id.
create function public.join_shopping_list(share_token text) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  list_owner uuid;
begin
  if me is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  select s.owner_id into list_owner
    from public.shopping_shares s where s.token = share_token and s.revoked_at is null;
  if list_owner is null then
    raise exception 'share_not_found' using errcode = 'P0002';
  end if;
  if list_owner = me then
    return me;
  end if;
  insert into public.shopping_members (member_id, owner_id) values (me, list_owner)
  on conflict (member_id) do update set owner_id = excluded.owner_id, joined_at = now();
  return list_owner;
end;
$$;

-- Copy the open (unchecked) items of the list behind a link into the list the caller uses
-- now (their own, or the shared list they are a member of). Returns how many were copied.
create function public.copy_shared_shopping_list(share_token text) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  list_owner uuid;
  target uuid;
  copied int;
begin
  if me is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;
  select s.owner_id into list_owner
    from public.shopping_shares s where s.token = share_token and s.revoked_at is null;
  if list_owner is null then
    raise exception 'share_not_found' using errcode = 'P0002';
  end if;
  select coalesce((select m.owner_id from public.shopping_members m where m.member_id = me), me) into target;
  if target = list_owner then
    return 0;
  end if;
  insert into public.shopping_items (user_id, text)
    select target, i.text from (
      select text, created_at from public.shopping_items
      where user_id = list_owner and not checked order by created_at limit 500
    ) i order by i.created_at;
  get diagnostics copied = row_count;
  return copied;
end;
$$;

revoke execute on function public.shared_shopping_list(text), public.join_shopping_list(text),
  public.copy_shared_shopping_list(text) from public, anon;
grant execute on function public.shared_shopping_list(text), public.join_shopping_list(text),
  public.copy_shared_shopping_list(text) to authenticated;

-- ───────────── realtime ─────────────
-- Live updates for the Shopping page. Realtime checks the same RLS policies per subscriber.
alter publication supabase_realtime add table public.shopping_items;
