// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useUserConfig } from "@/app/hooks/useUserConfig";
import ConfigPage from "../ConfigPage";

/** A stand-in for the database that keeps the one settings row, so that what a save undoes shows. */
const state = {
  failRead: false,
  failWrite: false,
  row: {} as Record<string, unknown>,
  written: [] as Record<string, unknown>[],
};

const STORED = {
  date_format: "YYYY-MM-DD",
  number_format: "dot-suffix",
  global_currency: "ARS",
  global_rate_id: null,
};

const reply = async <T,>(failed: boolean, data: T) =>
  failed ? { data: null, error: { message: "refused" } } : { data, error: null };

const rates = { select: () => ({ order: () => reply(false, []), eq: () => ({ order: () => reply(false, []) }) }) };

const userConfig = {
  select: () => ({ eq: () => ({ maybeSingle: () => reply(state.failRead, { ...state.row }) }) }),
  upsert: (record: Record<string, unknown>) => {
    state.written.push(record);
    if (!state.failWrite) state.row = { ...state.row, ...record };
    return reply(state.failWrite, null);
  },
};

vi.mock("@/utils/supabase/client", () => ({
  createClient: () => ({
    from: (table: string) => (table === "rates" ? rates : userConfig),
    auth: { getUser: async () => ({ data: { user: { id: "user-1" } } }) },
  }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

beforeEach(() => {
  Object.assign(state, { failRead: false, failWrite: false, row: { ...STORED }, written: [] });
});
afterEach(cleanup);

const section = (name: string) => within(screen.getByRole("region", { name }));
const press = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
const loaded = () =>
  waitFor(() => {
    expect(screen.queryByText("Cargando...")).toBeNull();
  });

describe("the settings on the config screen", () => {
  it("keeps a format change when the currency is saved after it", async () => {
    render(<ConfigPage />);
    await loaded();
    await press("DD/MM/YYYY");
    await press("USD");
    expect(state.row).toMatchObject({ date_format: "DD/MM/YYYY", global_currency: "USD" });
  });

  it("keeps a currency change when the format is saved after it", async () => {
    render(<ConfigPage />);
    await loaded();
    await press("USD");
    await press("DD/MM/YYYY");
    expect(state.row).toMatchObject({ date_format: "DD/MM/YYYY", global_currency: "USD" });
  });

  it("BUS-16: writes nothing over the stored settings after a failed load", async () => {
    state.failRead = true;
    render(<ConfigPage />);
    await loaded();
    for (const name of [",", ".", "$ 100", "100 $", "MM/DD/YYYY", "ARS", "USD", "EUR"]) await press(name);
    expect(state.written).toEqual([]);
    expect(state.row).toEqual(STORED);
  });

  it("BUS-16: the settings hook itself refuses to save what it could not load", async () => {
    state.failRead = true;
    const { result } = renderHook(() => useUserConfig());
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    await act(async () => {
      result.current.update({ date_format: "MM/DD/YYYY" });
    });
    expect(state.written).toEqual([]);
    expect(result.current.config.date_format).toBe("DD/MM/YYYY");
  });

  it("BUS-16: says once that the settings could not be loaded", async () => {
    state.failRead = true;
    render(<ConfigPage />);
    await loaded();
    expect(screen.getAllByText(/No se pudo cargar la configuración/)).toHaveLength(1);
  });

  it.each([
    ["FORMATO", "DD/MM/YYYY", "MONEDA GLOBAL"],
    ["MONEDA GLOBAL", "USD", "FORMATO"],
  ])("BUS-16: a failed save is reported once, in %s where it was made", async (where, choice, other) => {
    render(<ConfigPage />);
    await loaded();
    state.failWrite = true;
    await press(choice);
    expect(section(where).getByRole("alert").textContent).toContain("No se pudo guardar la configuración");
    expect(section(other).queryByRole("alert")).toBeNull();
  });
});
