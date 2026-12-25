create table work (component text not null, id text not null, at timestamptz not null default now(), primary key (component, id));
