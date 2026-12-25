-- The tables that src/platform/ needs. They are there before the first step of tables/.

-- Which files of tables/ ran already.
create table if not exists steps (name text primary key, made timestamptz not null default now());
-- The component, and the key of each message or each day whose work it has done.
create table if not exists done (key text primary key, at timestamptz not null default now());
-- What we answered to a call that had an Idempotency-Key. `call` is the method and the address. It came later, and a version that does not know it leaves it empty.
-- Asked first and added then: to add a column holds up every call with a key, also when the column is there already.
create table if not exists answers (key text primary key, digest text not null, body json, at timestamptz not null default now());
do $$ begin
  if not exists (select from pg_attribute where attrelid = 'answers'::regclass and attname = 'call') then alter table answers add column call text; end if;
end $$;
-- Messages that still have to go out.
create table if not exists outbox (id bigint generated always as identity primary key, topic text not null, key text not null, message jsonb not null, trace text);

-- Nobody asks again after this time.
delete from done where at < now() - interval '30 days';
delete from answers where at < now() - interval '30 days';
