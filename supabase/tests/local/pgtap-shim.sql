-- A tiny subset of pgTAP (plan, is, lives_ok, throws_ok, finish) so the RLS
-- tests run without installing the extension. Same names and output shape.
create table if not exists public._tap (n serial, ok boolean, description text);
grant all on public._tap to public;
grant all on sequence public._tap_n_seq to public;

create or replace function public.plan(int) returns text language sql as $$ select '1..' || $1 $$;

create or replace function public._record(ok boolean, description text) returns text language plpgsql security definer as $$
begin
  insert into public._tap (ok, description) values (ok, description);
  return (case when ok then 'ok ' else 'not ok ' end) || (select max(n) from public._tap) || ' - ' || description;
end;
$$;

create or replace function public.is(anyelement, anyelement, text) returns text language sql as $$
  select public._record($1 is not distinct from $2, $3 || case when $1 is distinct from $2 then ' (got ' || coalesce($1::text, 'NULL') || ', want ' || coalesce($2::text, 'NULL') || ')' else '' end)
$$;

create or replace function public.lives_ok(sql text, description text) returns text language plpgsql as $$
begin
  execute sql;
  return public._record(true, description);
exception when others then
  return public._record(false, description || ' (died: ' || sqlerrm || ')');
end;
$$;

create or replace function public.throws_ok(sql text, errcode text, errmsg text, description text) returns text language plpgsql as $$
begin
  execute sql;
  return public._record(false, description || ' (did not throw)');
exception when others then
  return public._record(sqlstate = errcode, description || case when sqlstate <> errcode then ' (threw ' || sqlstate || ')' else '' end);
end;
$$;

create or replace function public.finish() returns setof text language plpgsql security definer as $$
declare failed int;
begin
  select count(*) into failed from public._tap where not ok;
  if failed > 0 then
    raise exception '% of % RLS tests failed', failed, (select count(*) from public._tap);
  end if;
  return next 'all ' || (select count(*) from public._tap) || ' passed';
end;
$$;
