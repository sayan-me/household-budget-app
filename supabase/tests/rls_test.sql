-- RLS policy tests (pgTAP). Run with the Supabase CLI against a local stack:
--   supabase start && supabase test db
begin;
select plan(13);

-- Three signed-up users: A and B share a household, C is a stranger.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.test'),
  ('00000000-0000-0000-0000-00000000000c', 'c@example.test');

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  select set_config('role', 'authenticated', true);
$$;

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select is(public.join_household('11111111-1111-4111-8111-111111111111', 'dev-a', 'A'), 'ok', 'A creates the household');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select is(public.join_household('11111111-1111-4111-8111-111111111111', 'dev-b', 'B'), 'ok', 'B joins');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is(public.join_household('11111111-1111-4111-8111-111111111111', 'dev-c', 'C'), 'full', 'a third person is refused');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select lives_ok($$
  insert into public.shared_items (id, household_id, author_id, type, ciphertext, nonce, updated_at)
  values ('dev-a:ours_txn:1', '11111111-1111-4111-8111-111111111111', 'dev-a', 'ours_txn', 'Y2lwaGVy', 'bm9uY2U=', now())
$$, 'a member can add a shared item');
select is(public.household_member_count('11111111-1111-4111-8111-111111111111'), 2, 'members see the member count');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from public.shared_items), 1, 'the partner reads it');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select is((select count(*)::int from public.shared_items), 0, 'a stranger reads nothing');
select is((select count(*)::int from public.members), 0, 'a stranger sees no members');
select is(public.household_member_count('11111111-1111-4111-8111-111111111111'), 0, 'a stranger gets no count');
select throws_ok($$
  insert into public.shared_items (id, household_id, author_id, type, ciphertext, nonce, updated_at)
  values ('dev-c:ours_txn:1', '11111111-1111-4111-8111-111111111111', 'dev-c', 'ours_txn', 'eA==', 'eA==', now())
$$, '42501', null, 'a stranger cannot write into the household');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
delete from public.shared_items;
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from public.shared_items), 1, 'nobody can hard-delete: deletions are tombstones');

-- One live allocation per slot (month); a tombstone frees it.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
insert into public.shared_items (id, household_id, author_id, type, ciphertext, nonce, updated_at, slot)
values ('dev-a:allocation:1', '11111111-1111-4111-8111-111111111111', 'dev-a', 'allocation', 'eA==', 'eA==', now(), 'slot-nov');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select throws_ok($$
  insert into public.shared_items (id, household_id, author_id, type, ciphertext, nonce, updated_at, slot)
  values ('dev-b:allocation:1', '11111111-1111-4111-8111-111111111111', 'dev-b', 'allocation', 'eA==', 'eA==', now(), 'slot-nov')
$$, '23505', null, 'a second allocation for the same month is refused');
update public.shared_items set deleted = true where id = 'dev-a:allocation:1';
select lives_ok($$
  insert into public.shared_items (id, household_id, author_id, type, ciphertext, nonce, updated_at, slot)
  values ('dev-b:allocation:2', '11111111-1111-4111-8111-111111111111', 'dev-b', 'allocation', 'eA==', 'eA==', now(), 'slot-nov')
$$, 'after an undo the month is free again');

select * from finish();
rollback;
