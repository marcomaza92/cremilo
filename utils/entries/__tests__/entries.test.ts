import { describe, expect, it } from "vitest";
import { ENTRY_COLUMNS, createEntry, deleteEntry, rowStatus, toRow, updateEntry } from "../entries";
import { fakeDb, rent } from "./fakeDb";

const form = {
  name: "Gym",
  amount: 250,
  currency: "ARS" as const,
  isPaid: false,
  paymentMethod: "Débito" as const,
  dueDate: "2999-02-01",
};

const record = {
  name: "Gym",
  amount: 250,
  currency: "ARS",
  is_paid: false,
  due_date: "2999-02-01",
  payment_method: "Débito",
};

describe("rows", () => {
  it("BUS-11: reads the columns it shows, the payment method included", () => {
    expect(ENTRY_COLUMNS).toContain("payment_method");
    expect(toRow(rent)).toEqual({
      id: "rent",
      name: "Rent",
      amount: 100,
      currency: "ARS",
      dueDate: "2999-01-01",
      status: "Pendiente",
      paymentMethod: "Crédito",
    });
  });

  it("BUS-11: an entry saved before payment methods has none", () => {
    expect(toRow({ ...rent, payment_method: null }).paymentMethod).toBeUndefined();
  });

  it("shows no date as empty, and the status from paid and due date", () => {
    expect(toRow({ ...rent, due_date: null }).dueDate).toBe("");
    expect(rowStatus(true, "2000-01-01")).toBe("Pagado");
    expect(rowStatus(false, "2000-01-01")).toBe("Vencido");
    expect(rowStatus(false, "2999-01-01")).toBe("Pendiente");
    expect(rowStatus(false, "")).toBe("Pendiente");
  });
});

describe("createEntry", () => {
  it("BUS-11: stores the payment method with the entry", async () => {
    const { db, state } = fakeDb();
    const row = await createEntry(db, "gastos", form);
    expect(state.records).toEqual([{ id: "new-1", user_id: "user-1", section: "gastos", ...record }]);
    expect(row?.paymentMethod).toBe("Débito");
  });

  it("stores a missing due date as null", async () => {
    const { db, state } = fakeDb();
    await createEntry(db, "gastos", { ...form, dueDate: "" });
    expect(state.records[0]?.due_date).toBeNull();
  });

  it.each(["error", "throw"] as const)("BUS-16: reports a write that fails (%s)", async (fault) => {
    const { db, state } = fakeDb();
    state.fault = fault;
    expect(await createEntry(db, "gastos", form)).toBeNull();
  });

  it("BUS-16: writes nothing and reports it when signed out", async () => {
    const { db, state } = fakeDb();
    state.signedIn = false;
    expect(await createEntry(db, "gastos", form)).toBeNull();
    expect(state.records).toEqual([]);
  });
});

describe("updateEntry", () => {
  it("BUS-11: stores the new payment method", async () => {
    const { db, state } = fakeDb([rent]);
    const row = await updateEntry(db, "rent", form);
    expect(state.records[0]).toEqual({ ...rent, ...record });
    expect(row?.paymentMethod).toBe("Débito");
  });

  it.each(["error", "throw"] as const)("BUS-16: reports a write that fails (%s)", async (fault) => {
    const { db, state } = fakeDb([rent]);
    state.fault = fault;
    expect(await updateEntry(db, "rent", form)).toBeNull();
  });

  it("BUS-16: reports an update that matched no entry", async () => {
    const { db } = fakeDb([rent]);
    expect(await updateEntry(db, "gone", form)).toBeNull();
  });
});

describe("deleteEntry", () => {
  it("confirms a removed entry", async () => {
    const { db, state } = fakeDb([rent]);
    expect(await deleteEntry(db, "rent")).toBe(true);
    expect(state.records).toEqual([]);
  });

  it.each(["error", "throw"] as const)("BUS-16: reports a delete that fails (%s)", async (fault) => {
    const { db, state } = fakeDb([rent]);
    state.fault = fault;
    expect(await deleteEntry(db, "rent")).toBe(false);
  });

  it("BUS-16: reports a delete that removed nothing", async () => {
    const { db } = fakeDb([rent]);
    expect(await deleteEntry(db, "gone")).toBe(false);
  });
});
