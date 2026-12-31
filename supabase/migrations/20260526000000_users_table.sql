-- public.users was first created by hand in the dashboard, so no migration made it and an
-- empty database could not be built. This is that table as it was before 20260527000002.
-- Production already has it; this is for databases built from nothing.
create table if not exists public.users (
  id          uuid primary key,
  created_at  timestamptz not null default now(),
  email       character varying,
  first_name  text,
  last_name   text,
  address     text,
  city        text,
  country     text,
  birthday    text,
  age         bigint,
  role        bigint
);

alter table public.users enable row level security;

-- 20260527000002 drops this policy and replaces it with own-row ones.
create policy "Enable read access for all users"
  on public.users for select using (true);
