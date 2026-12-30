import type { SupabaseClient } from "@supabase/supabase-js";

export type Fault = "error" | "throw" | undefined;
type Stored = Record<string, unknown>;

/** An in-memory stand-in for the transactions table, with a switch that makes writes fail. */
export function fakeDb(initial: Stored[] = []) {
  const state = {
    records: initial.map((r) => ({ ...r })),
    fault: undefined as Fault,
    signedIn: true,
    selected: [] as string[],
  };
  const failure = { data: null, error: { message: "write refused" } };

  async function write<T>(apply: () => T) {
    if (state.fault === "throw") throw new TypeError("network down");
    if (state.fault === "error") return failure;
    return apply();
  }

  const one = (record: Stored | undefined) =>
    record ? { data: { ...record }, error: null } : { data: null, error: { message: "no row" } };

  const table = {
    select: (columns: string) => ({
      eq: (column: string, value: unknown) => ({
        order: async () => {
          state.selected.push(columns);
          return { data: state.records.filter((r) => r[column] === value), error: null };
        },
      }),
    }),
    insert: (record: Stored) => ({
      select: () => ({
        single: () =>
          write(() => {
            const stored = { id: `new-${state.records.length + 1}`, ...record };
            state.records.push(stored);
            return one(stored);
          }),
      }),
    }),
    update: (patch: Stored) => ({
      eq: (column: string, value: unknown) => ({
        select: () => ({
          single: () =>
            write(() => {
              const record = state.records.find((r) => r[column] === value);
              if (record) Object.assign(record, patch);
              return one(record);
            }),
        }),
      }),
    }),
    delete: () => ({
      eq: (column: string, value: unknown) => ({
        select: () =>
          write(() => {
            const removed = state.records.filter((r) => r[column] === value);
            state.records = state.records.filter((r) => r[column] !== value);
            return { data: removed, error: null };
          }),
      }),
    }),
  };

  const db = {
    from: () => table,
    auth: { getUser: async () => ({ data: { user: state.signedIn ? { id: "user-1" } : null } }) },
  } as unknown as SupabaseClient;

  return { db, state };
}

export const rent = {
  id: "rent",
  user_id: "user-1",
  section: "ingresos",
  name: "Rent",
  amount: 100,
  currency: "ARS",
  is_paid: false,
  due_date: "2999-01-01",
  payment_method: "Crédito",
};
