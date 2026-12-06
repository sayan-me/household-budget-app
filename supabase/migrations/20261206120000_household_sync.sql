-- Money Date household sync (AGENTS.md M4, docs/product/mvp-spec.md §6).
-- The server stores ciphertext only: every shared item is sealed on the
-- phone with the household key, which never reaches this database.

create table public.households (
  id uuid primary key,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null default auth.uid(),
  device_id text not null,
  display_name text not null default '',
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create sequence public.shared_items_seq;

create table public.shared_items (
  id text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  author_id text not null,
  type text not null check (type in ('ours_txn', 'loan', 'fund', 'allocation', 'upcoming_cost', 'agenda_note', 'settings')),
  ciphertext text not null,
  nonce text not null,
  updated_at timestamptz not null,
  deleted boolean not null default false,
  -- Server order for pulls, so phones never depend on each other's clocks.
  seq bigint not null default nextval('public.shared_items_seq')
);

create index shared_items_household_seq on public.shared_items (household_id, seq);

create function public.bump_shared_item_seq() returns trigger
language plpgsql as $$
begin
  new.seq := nextval('public.shared_items_seq');
  return new;
end;
$$;

create trigger shared_items_bump_seq before update on public.shared_items
for each row execute function public.bump_shared_item_seq();

-- Is the signed-in user a member of this household?
create function public.is_member(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where household_id = h and user_id = auth.uid());
$$;

alter table public.households enable row level security;
alter table public.members enable row level security;
alter table public.shared_items enable row level security;

create policy "members read their household" on public.households
  for select to authenticated using (public.is_member(id));

create policy "members see each other" on public.members
  for select to authenticated using (public.is_member(household_id));

create policy "members read shared items" on public.shared_items
  for select to authenticated using (public.is_member(household_id));

create policy "members add shared items" on public.shared_items
  for insert to authenticated with check (public.is_member(household_id));

create policy "members update shared items" on public.shared_items
  for update to authenticated
  using (public.is_member(household_id))
  with check (public.is_member(household_id));
-- No delete policy: deletions are tombstones (deleted = true), so the other
-- phone learns about them.

-- Joining goes through this function only (no insert policy on households or
-- members). It creates the household on first use and refuses a third person.
create function public.join_household(p_household uuid, p_device text, p_name text) returns text
language plpgsql security definer set search_path = public as $$
declare
  member_count int;
begin
  if auth.uid() is null then
    raise exception 'sign in first';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_household::text));
  insert into public.households (id, created_by) values (p_household, auth.uid()) on conflict (id) do nothing;
  if exists (select 1 from public.members where household_id = p_household and user_id = auth.uid()) then
    update public.members set device_id = p_device, display_name = p_name
      where household_id = p_household and user_id = auth.uid();
    return 'ok';
  end if;
  select count(*) into member_count from public.members where household_id = p_household;
  if member_count >= 2 then
    return 'full';
  end if;
  insert into public.members (household_id, user_id, device_id, display_name)
    values (p_household, auth.uid(), p_device, p_name);
  return 'ok';
end;
$$;

create function public.household_member_count(p_household uuid) returns int
language sql stable security definer set search_path = public as $$
  select case when public.is_member(p_household)
    then (select count(*)::int from public.members where household_id = p_household)
    else 0 end;
$$;

revoke all on function public.join_household(uuid, text, text) from public, anon;
grant execute on function public.join_household(uuid, text, text) to authenticated;
revoke all on function public.household_member_count(uuid) from public, anon;
grant execute on function public.household_member_count(uuid) to authenticated;

alter publication supabase_realtime add table public.shared_items;
