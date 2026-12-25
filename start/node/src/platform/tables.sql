-- The tables that src/platform/ needs. They are there before the first step of tables/.

-- Which files of tables/ ran already.
create table if not exists steps (name text primary key, made timestamptz not null default now());
-- The key of each message, and of each day of a job, whose work is done.
create table if not exists done (key text primary key, at timestamptz not null default now());
-- What we answered to a call that had an Idempotency-Key.
create table if not exists answers (key text primary key, digest text not null, body json, at timestamptz not null default now());
-- Messages that still have to go out.
create table if not exists outbox (id bigint generated always as identity primary key, topic text not null, key text not null, message jsonb not null, trace text);

-- Nobody asks again after this time.
delete from done where at < now() - interval '30 days';
delete from answers where at < now() - interval '30 days';
