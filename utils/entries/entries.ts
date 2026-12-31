import type { SupabaseClient } from "@supabase/supabase-js";
import type { DataTableRow, RowStatus } from "@/app/components/DataTable/DataTable";
import type { ItemFormData, PaymentMethod } from "@/app/components/ItemForm";

export type Section = "ingresos" | "gastos" | "tarjetas";

export type EntryRow = DataTableRow & { paymentMethod?: PaymentMethod | undefined };

export const ENTRY_COLUMNS = "id, name, amount, currency, is_paid, due_date, payment_method";

export function rowStatus(isPaid: boolean, dueDate: string): RowStatus {
  if (isPaid) return "Pagado";
  if (dueDate && new Date(dueDate) < new Date()) return "Vencido";
  return "Pendiente";
}

export function toRow(record: Record<string, unknown>): EntryRow {
  const dueDate = (record.due_date as string | null) ?? "";
  return {
    id: record.id as string,
    name: record.name as string,
    amount: Number(record.amount),
    currency: record.currency as string,
    dueDate,
    status: rowStatus(Boolean(record.is_paid), dueDate),
    paymentMethod: (record.payment_method as PaymentMethod | null) ?? undefined,
  };
}

function toRecord(data: ItemFormData) {
  return {
    name: data.name,
    amount: data.amount,
    currency: data.currency,
    is_paid: data.isPaid,
    due_date: data.dueDate || null,
    payment_method: data.paymentMethod,
  };
}

/** The stored entry, or null when the database did not confirm the write. */
export async function createEntry(
  db: SupabaseClient,
  section: Section,
  data: ItemFormData
): Promise<EntryRow | null> {
  try {
    const { data: auth } = await db.auth.getUser();
    if (!auth.user) return null;
    const { data: stored, error } = await db
      .from("transactions")
      .insert({ ...toRecord(data), user_id: auth.user.id, section })
      .select(ENTRY_COLUMNS)
      .single();
    return error ? null : toRow(stored);
  } catch {
    return null;
  }
}

/** The stored entry, or null when the database did not confirm the write. */
export async function updateEntry(
  db: SupabaseClient,
  id: string,
  data: ItemFormData
): Promise<EntryRow | null> {
  try {
    // single() turns "no row matched" into an error, which a bare update does not report.
    const { data: stored, error } = await db
      .from("transactions")
      .update(toRecord(data))
      .eq("id", id)
      .select(ENTRY_COLUMNS)
      .single();
    return error ? null : toRow(stored);
  } catch {
    return null;
  }
}

/** True only when the database confirms that it removed the entry. */
export async function deleteEntry(db: SupabaseClient, id: string): Promise<boolean> {
  try {
    const { data: removed, error } = await db
      .from("transactions")
      .delete()
      .eq("id", id)
      .select("id");
    return !error && removed.length === 1;
  } catch {
    return false;
  }
}
