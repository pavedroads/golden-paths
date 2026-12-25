create table days (component text not null, day date not null, at timestamptz not null default now(), primary key (component, day));
