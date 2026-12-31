import type { SupabaseClient } from "@supabase/supabase-js";

export type Fault = "error" | "throw" | undefined;
type Stored = Record<string, unknown>;

/** An in-memory stand-in for the transactions table, with switches that make reads or writes fail. */
export function fakeDb(initial: Stored[] = []) {
  const state = {
    records: initial.map((r) => ({ ...r })),
    fault: undefined as Fault,
    readFault: undefined as Fault,
    signedIn: true,
    /** Set to a pending promise to keep writes waiting. */
    hold: undefined as Promise<void> | undefined,
  };
  const failure = { data: null, error: { message: "write refused" } };

  async function write<T>(apply: () => T) {
    await state.hold;
    if (state.fault === "throw") throw new TypeError("network down");
    if (state.fault === "error") return failure;
    return apply();
  }

  // Like the real client, return only the columns that were asked for.
  const only = (columns: string, record: Stored) =>
    Object.fromEntries(columns.split(", ").map((column) => [column, record[column]]));

  const one = (columns: string, record: Stored | undefined) =>
    record ? { data: only(columns, record), error: null } : { data: null, error: { message: "no row" } };

  const table = {
    select: (columns: string) => ({
      eq: (column: string, value: unknown) => ({
        order: async () => {
          if (state.readFault === "throw") throw new TypeError("network down");
          if (state.readFault === "error") return { data: null, error: { message: "read refused" } };
          return {
            data: state.records.filter((r) => r[column] === value).map((r) => only(columns, r)),
            error: null,
          };
        },
      }),
    }),
    insert: (record: Stored) => ({
      select: (columns: string) => ({
        single: () =>
          write(() => {
            const stored = { id: `new-${state.records.length + 1}`, ...record };
            state.records.push(stored);
            return one(columns, stored);
          }),
      }),
    }),
    update: (patch: Stored) => ({
      eq: (column: string, value: unknown) => ({
        select: (columns: string) => ({
          single: () =>
            write(() => {
              const record = state.records.find((r) => r[column] === value);
              if (record) Object.assign(record, patch);
              return one(columns, record);
            }),
        }),
      }),
    }),
    delete: () => ({
      eq: (column: string, value: unknown) => ({
        select: (columns: string) =>
          write(() => {
            const removed = state.records.filter((r) => r[column] === value).map((r) => only(columns, r));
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
