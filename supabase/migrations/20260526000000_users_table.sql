-- public.users was first created by hand in the dashboard, so no migration made it and an
-- empty database could not be built. This is that table as it was before 20260527000002.
--
-- It does nothing where the table already exists. That matters: the read-all policy below is one
-- 20260527000002 removed, and adding it back to a live database would show every user's row to
-- anyone holding the public key.
do $$
begin
  if to_regclass('public.users') is not null then
    return;
  end if;

  create table public.users (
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
end
$$;
