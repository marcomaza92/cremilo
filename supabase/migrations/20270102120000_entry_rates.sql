-- Each entry stores its rate, and a paid USD entry is frozen at the value it was paid at.
-- Rules BUS-01, BUS-02, BUS-03, BUS-06, BUS-12, BUS-13 and BUS-15.
--
-- rate_id        the selected rate. Empty for ARS, and for USD while no rate is set.
-- rate_snapshot  the value a paid entry is frozen at. Empty while unpaid: it follows rate_id.
--
-- It only adds: the app that does not send these columns keeps working against it.

-- A rate belongs to one user, and an entry can only point at one of its own user's.
alter table public.rates
  add constraint rates_id_user_id_key unique (id, user_id);

alter table public.transactions
  add column rate_id uuid,
  add column rate_snapshot numeric(18, 6),
  -- No action on delete: a rate in use is replaced (replace_rate), never just removed.
  add constraint transactions_rate_fkey
    foreign key (rate_id, user_id) references public.rates (id, user_id),
  add constraint transactions_rate_only_usd
    check (currency = 'USD' or (rate_id is null and rate_snapshot is null)),
  add constraint transactions_snapshot_only_paid
    check (rate_snapshot is null or is_paid),
  -- A rate of exactly 1.00 counts as not set.
  add constraint transactions_snapshot_is_set
    check (rate_snapshot <> 1);

create index transactions_rate_id_idx on public.transactions (rate_id);

-- The rate a USD entry takes when none is sent with it, if the user has set its value.
create function public.default_rate_id(owner_id uuid)
returns uuid
language sql
stable
set search_path = public
as $$
  select id from public.rates
   where user_id = owner_id and name = 'Dólar Tarjeta' and value <> 1
   order by updated_at desc, id
   limit 1
$$;

-- The database decides rate_snapshot. What a client sends for it is ignored.
create function public.set_entry_rate()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  current_value numeric;
  was_paid_usd boolean := false;
begin
  if new.currency <> 'USD' then
    new.rate_id := null;
    new.rate_snapshot := null;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    was_paid_usd := old.is_paid and old.currency = 'USD';
    if was_paid_usd and new.is_paid and old.rate_snapshot is not null then
      -- It keeps its value, and still cannot be moved to a rate that is not set.
      if new.rate_id is distinct from old.rate_id and exists (
        select 1 from public.rates
         where id = new.rate_id and user_id = new.user_id and value = 1
      ) then
        raise exception 'The rate is not set: its value is 1.00'
          using errcode = 'check_violation';
      end if;
      new.rate_snapshot := old.rate_snapshot;
      return new;
    end if;
  end if;

  new.rate_snapshot := null;
  if new.rate_id is null then
    new.rate_id := public.default_rate_id(new.user_id);
  end if;

  select value into current_value
    from public.rates
   where id = new.rate_id and user_id = new.user_id;

  if current_value = 1 then
    raise exception 'The rate is not set: its value is 1.00'
      using errcode = 'check_violation';
  end if;

  if new.is_paid then
    if current_value is not null then
      new.rate_snapshot := current_value;
    -- An entry that was paid before rates were stored, and still has none, stays as it is.
    elsif new.rate_id is null and not was_paid_usd then
      raise exception 'A USD entry cannot be paid while its rate is not set'
        using errcode = 'check_violation';
    end if;
  end if;

  return new;
end;
$$;

create trigger transactions_entry_rate
  before insert or update on public.transactions
  for each row execute function public.set_entry_rate();

-- One-time fill of the USD entries that exist already: they take Dólar Tarjeta, and the trigger
-- freezes the paid ones at its current value. A user whose Dólar Tarjeta is not set is left alone.
-- fill: begin
update public.transactions
   set rate_id = public.default_rate_id(user_id)
 where currency = 'USD'
   and rate_id is null
   and public.default_rate_id(user_id) is not null;
-- fill: end

-- Replaces a rate in one step: unpaid entries follow the new one, paid ones keep their value.
-- It runs as the caller, so row level security limits it to the caller's own rows.
create function public.replace_rate(old_rate_id uuid, new_rate_id uuid)
returns void
language plpgsql
set search_path = public
as $$
begin
  if old_rate_id = new_rate_id or not exists (
    select 1
      from public.rates o
      join public.rates n on n.user_id = o.user_id
     where o.id = old_rate_id and n.id = new_rate_id
  ) then
    raise exception 'A rate is replaced by another of your own rates'
      using errcode = 'check_violation';
  end if;

  -- Checked here too: with no unpaid entry to move, the trigger would not see it.
  if exists (select 1 from public.rates where id = new_rate_id and value = 1) then
    raise exception 'The rate is not set: its value is 1.00'
      using errcode = 'check_violation';
  end if;

  update public.transactions set rate_id = new_rate_id where rate_id = old_rate_id;
  update public.user_config set global_rate_id = new_rate_id where global_rate_id = old_rate_id;
  delete from public.rates where id = old_rate_id;
end;
$$;

revoke execute on function public.replace_rate(uuid, uuid) from public, anon;
grant execute on function public.replace_rate(uuid, uuid) to authenticated, service_role;
