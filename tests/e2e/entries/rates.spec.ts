import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { e2eSupabase } from "../../../utils/e2e/localSupabase";

// What the database itself holds to, asked of it through the API the app uses. No page is opened.
// Rates are made up.

const SEEDED = "Dólar Tarjeta";

interface Entry {
  id: string;
  amount: number;
  currency: string;
  is_paid: boolean;
  rate_id: string | null;
  rate_snapshot: number | null;
  rates: { value: number } | null;
}

const COLUMNS = "id, amount, currency, is_paid, rate_id, rate_snapshot, rates(value)";

/** A signed-up user with the seeded rates, which all start at 1: not set. */
async function newUser() {
  const { url, anonKey } = e2eSupabase();
  const db = createClient(url, anonKey, { auth: { persistSession: false } });
  const { data, error } = await db.auth.signUp({
    email: `e2e-${randomUUID()}@cremilo.test`,
    password: randomUUID(),
  });
  if (error || !data.user) throw new Error(`Could not create the test user: ${error?.message}`);
  const userId = data.user.id;

  async function rate(name: string, value?: number): Promise<string> {
    const found =
      value === undefined
        ? await db.from("rates").select("id").eq("name", name).single()
        : await db.from("rates").update({ value }).eq("name", name).select("id").single();
    if (found.error) throw new Error(found.error.message);
    return found.data.id as string;
  }

  const add = (fields: Record<string, unknown> = {}) =>
    db
      .from("transactions")
      .insert({ user_id: userId, section: "gastos", name: "Hosting", amount: 100, currency: "USD", ...fields })
      .select(COLUMNS)
      .single<Entry>();

  const change = (id: string, patch: Record<string, unknown>) =>
    db.from("transactions").update(patch).eq("id", id).select(COLUMNS).single<Entry>();

  async function saved(request: ReturnType<typeof add>): Promise<Entry> {
    const { data, error } = await request;
    if (error) throw new Error(error.message);
    return data;
  }

  const read = (id: string) => saved(db.from("transactions").select(COLUMNS).eq("id", id).single<Entry>());

  /** In ARS: at the frozen value when there is one, otherwise at the rate's current value. */
  async function countsAs(id: string): Promise<number> {
    const entry = await read(id);
    return entry.amount * Number(entry.rate_snapshot ?? entry.rates?.value);
  }

  return { db, userId, rate, add, change, saved, read, countsAs };
}

const refusedAsNotSet = { code: "23514", message: expect.stringContaining("not set") };

test("BUS-01: an ARS entry stores no rate, whatever is sent with it", async () => {
  const user = await newUser();
  const tarjeta = await user.rate(SEEDED, 1500);
  const pesos = await user.saved(
    user.add({ currency: "ARS", amount: 1000, is_paid: true, rate_id: tarjeta, rate_snapshot: 1500 })
  );
  expect(pesos).toMatchObject({ amount: 1000, rate_id: null, rate_snapshot: null });

  const dollars = await user.saved(user.add({ is_paid: true }));
  const now = await user.saved(user.change(dollars.id, { currency: "ARS" }));
  expect(now).toMatchObject({ rate_id: null, rate_snapshot: null });
});

test("BUS-02: an unpaid USD entry follows the current value of its rate", async () => {
  const user = await newUser();
  const tarjeta = await user.rate(SEEDED, 1500);
  const entry = await user.saved(user.add({ rate_id: tarjeta, rate_snapshot: 9 }));
  expect(entry.rate_snapshot).toBeNull();
  expect(await user.countsAs(entry.id)).toBe(150_000);

  await user.rate(SEEDED, 1600);
  expect(await user.countsAs(entry.id)).toBe(160_000);
});

test("BUS-02: a USD entry saved with no rate takes Dólar Tarjeta, and a chosen rate is kept", async () => {
  const user = await newUser();
  const tarjeta = await user.rate(SEEDED, 1500);
  const blue = await user.rate("USD", 1700);
  expect((await user.saved(user.add())).rate_id).toBe(tarjeta);
  expect((await user.saved(user.add({ rate_id: blue }))).rate_id).toBe(blue);
});

test("BUS-03: a paid USD entry keeps the value its rate had when it became paid", async () => {
  const user = await newUser();
  await user.rate(SEEDED, 1500);
  const entry = await user.saved(user.add());
  await user.rate(SEEDED, 1600);
  await user.saved(user.change(entry.id, { is_paid: true }));

  await user.rate(SEEDED, 1800);
  expect(await user.countsAs(entry.id)).toBe(160_000);
  // Saving it again, even with another value sent, changes nothing.
  await user.saved(user.change(entry.id, { name: "Domain", is_paid: true, rate_snapshot: 9 }));
  expect(await user.countsAs(entry.id)).toBe(160_000);

  const paidFromTheStart = await user.saved(user.add({ is_paid: true, rate_snapshot: 9 }));
  expect(paidFromTheStart.rate_snapshot).toBe(1800);

  const unpaid = await user.saved(user.change(entry.id, { is_paid: false }));
  expect(unpaid.rate_snapshot).toBeNull();
  await user.rate(SEEDED, 1900);
  expect(await user.countsAs(entry.id)).toBe(190_000);
  expect((await user.saved(user.change(entry.id, { is_paid: true }))).rate_snapshot).toBe(1900);
});

test("BUS-13: a rate of 1.00 cannot be chosen, paid or not", async () => {
  const user = await newUser();
  const unset = await user.rate(SEEDED);
  for (const is_paid of [false, true]) {
    expect((await user.add({ rate_id: unset, is_paid })).error).toMatchObject(refusedAsNotSet);
  }
});

test("BUS-13: with no rate set, an entry is stored without one and cannot be paid", async () => {
  const user = await newUser();
  expect((await user.add({ is_paid: true })).error).toMatchObject(refusedAsNotSet);
  const entry = await user.saved(user.add());
  expect(entry).toMatchObject({ rate_id: null, rate_snapshot: null });
  expect((await user.change(entry.id, { is_paid: true })).error).toMatchObject(refusedAsNotSet);
  expect((await user.read(entry.id)).is_paid).toBe(false);

  // Once there is a value, the next save picks it up.
  const tarjeta = await user.rate(SEEDED, 1500);
  const paid = await user.saved(user.change(entry.id, { is_paid: true }));
  expect(paid).toMatchObject({ rate_id: tarjeta, rate_snapshot: 1500 });
});

test("BUS-06: a replaced rate moves unpaid entries, and paid ones keep their value", async () => {
  const user = await newUser();
  const tarjeta = await user.rate(SEEDED, 1500);
  const blue = await user.rate("USD", 1700);
  const unpaid = await user.saved(user.add({ rate_id: tarjeta }));
  const paid = await user.saved(user.add({ rate_id: tarjeta, is_paid: true }));
  await user.db.from("user_config").update({ global_rate_id: tarjeta }).eq("user_id", user.userId);

  // Deleting it outright would leave both with no rate.
  expect((await user.db.from("rates").delete().eq("id", tarjeta)).error?.code).toBe("23503");

  const replaced = await user.db.rpc("replace_rate", { old_rate_id: tarjeta, new_rate_id: blue });
  expect(replaced.error).toBeNull();
  expect((await user.db.from("rates").select("id").eq("id", tarjeta)).data).toEqual([]);
  expect(await user.read(unpaid.id)).toMatchObject({ rate_id: blue, rate_snapshot: null });
  expect(await user.countsAs(unpaid.id)).toBe(170_000);
  expect(await user.read(paid.id)).toMatchObject({ rate_id: blue, rate_snapshot: 1500 });
  expect(await user.countsAs(paid.id)).toBe(150_000);
  const config = await user.db.from("user_config").select("global_rate_id").single();
  expect(config.data?.global_rate_id).toBe(blue);
});

test("BUS-06: a replacement that is not set changes nothing", async () => {
  const user = await newUser();
  const tarjeta = await user.rate(SEEDED, 1500);
  const unset = await user.rate("EUR");
  const entry = await user.saved(user.add({ rate_id: tarjeta }));

  const refused = await user.db.rpc("replace_rate", { old_rate_id: tarjeta, new_rate_id: unset });
  expect(refused.error).toMatchObject(refusedAsNotSet);
  expect(await user.read(entry.id)).toMatchObject({ rate_id: tarjeta });

  for (const new_rate_id of [tarjeta, randomUUID()]) {
    const wrong = await user.db.rpc("replace_rate", { old_rate_id: tarjeta, new_rate_id });
    expect(wrong.error).not.toBeNull();
  }
  expect(await user.rate(SEEDED)).toBe(tarjeta);
});

test("BUS-13: a paid entry cannot be moved to a rate at 1.00", async () => {
  const user = await newUser();
  const tarjeta = await user.rate(SEEDED, 1500);
  const unset = await user.rate("EUR");
  const paid = await user.saved(user.add({ rate_id: tarjeta, is_paid: true }));

  expect((await user.change(paid.id, { rate_id: unset })).error).toMatchObject(refusedAsNotSet);
  expect(await user.read(paid.id)).toMatchObject({ rate_id: tarjeta, rate_snapshot: 1500 });
  // So it can still be unpaid.
  expect((await user.saved(user.change(paid.id, { is_paid: false }))).rate_id).toBe(tarjeta);
});

test("BUS-13: a rate at 1.00 replaces no rate, used by paid entries only or by none", async () => {
  const user = await newUser();
  const tarjeta = await user.rate(SEEDED, 1500);
  const blue = await user.rate("USD", 1700);
  const unset = await user.rate("EUR");
  const paid = await user.saved(user.add({ rate_id: tarjeta, is_paid: true }));
  await user.db.from("user_config").update({ global_rate_id: blue }).eq("user_id", user.userId);

  for (const old_rate_id of [tarjeta, blue]) {
    const refused = await user.db.rpc("replace_rate", { old_rate_id, new_rate_id: unset });
    expect(refused.error).toMatchObject(refusedAsNotSet);
  }
  expect(await user.read(paid.id)).toMatchObject({ rate_id: tarjeta, rate_snapshot: 1500 });
  const config = await user.db.from("user_config").select("global_rate_id").single();
  expect(config.data?.global_rate_id).toBe(blue);
  expect(await user.rate("USD")).toBe(blue);
});

test("BUS-15: a user neither sees nor uses another's entries and rates", async () => {
  const owner = await newUser();
  const other = await newUser();
  const ownersRate = await owner.rate(SEEDED, 1500);
  const ownersEntry = await owner.saved(owner.add({ rate_id: ownersRate, is_paid: true }));
  await other.rate(SEEDED, 1700);
  const othersRate = await other.rate("USD", 1600);

  expect((await other.db.from("transactions").select("id")).data).toEqual([]);
  expect((await other.change(ownersEntry.id, { is_paid: false })).error).not.toBeNull();
  // Not as a rate for their own entry, paid or not, and not through a replacement.
  expect((await other.add({ rate_id: ownersRate })).error?.code).toBe("23503");
  expect((await other.add({ rate_id: ownersRate, is_paid: true })).error).not.toBeNull();
  for (const [old_rate_id, new_rate_id] of [
    [ownersRate, othersRate],
    [othersRate, ownersRate],
  ]) {
    const taken = await other.db.rpc("replace_rate", { old_rate_id, new_rate_id });
    expect(taken.error).not.toBeNull();
  }
  expect(await owner.read(ownersEntry.id)).toMatchObject({ rate_id: ownersRate, rate_snapshot: 1500 });
});

/**
 * Runs the migration's own one-time fill over entries as they were before rates were stored,
 * inside a transaction that is thrown away. Only reaches the database container on this machine.
 */
function fillOldEntries(tarjetaValue: number): string[] {
  const migration = readFileSync("supabase/migrations/20270102120000_entry_rates.sql", "utf8");
  const fill = migration.split("-- fill: begin")[1]?.split("-- fill: end")[0];
  if (!fill) throw new Error("The migration no longer marks its fill.");
  const user = randomUUID();
  const script = `
    begin;
    insert into auth.users (id, email, created_at) values ('${user}', '${user}@cremilo.test', now());
    update public.rates set value = ${tarjetaValue} where user_id = '${user}' and name = '${SEEDED}';
    -- No triggers here, so the rows arrive as old ones are: with no rate.
    set local session_replication_role = replica;
    insert into public.transactions (user_id, section, name, amount, currency, is_paid) values
      ('${user}', 'gastos', 'dollars, paid', 100, 'USD', true),
      ('${user}', 'gastos', 'dollars, unpaid', 100, 'USD', false),
      ('${user}', 'gastos', 'pesos', 100, 'ARS', true);
    set local session_replication_role = origin;
    ${fill}
    select t.name, coalesce(r.name, '-'), coalesce(t.rate_snapshot::float8::text, '-')
      from public.transactions t left join public.rates r on r.id = t.rate_id
     where t.user_id = '${user}' order by t.name;
    rollback;
  `;
  const output = execFileSync(
    "docker",
    ["exec", "-i", "supabase_db_cremilo", "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt"],
    { input: script, encoding: "utf8" }
  );
  return output.trim().split("\n");
}

test("BUS-12: old USD entries get Dólar Tarjeta once, and the paid ones freeze at its value", () => {
  expect(fillOldEntries(1500)).toEqual([
    `dollars, paid|${SEEDED}|1500`,
    `dollars, unpaid|${SEEDED}|-`,
    "pesos|-|-",
  ]);
});

test("BUS-13: the one-time fill does not run while Dólar Tarjeta is at 1.00", () => {
  expect(fillOldEntries(1)).toEqual(["dollars, paid|-|-", "dollars, unpaid|-|-", "pesos|-|-"]);
});
