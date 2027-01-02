// @vitest-environment jsdom
import { act, cleanup, fireEvent, render as renderAlone, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import FormatSection from "../FormatSection";
import GlobalCurrencySection from "../GlobalCurrencySection";
import RatesSection from "../RatesSection";
import { SharedUserConfigProvider } from "../SharedUserConfig";

type Fault = "error" | "throw" | "signed out" | undefined;

const storedRates = [
  { id: "blue", name: "Blue", value: 1000 },
  { id: "tarjeta", name: "Tarjeta", value: 1200 },
];

/** A stand-in for the rates and user_config tables, with switches that make reads or writes fail. */
const state = {
  read: undefined as Fault,
  write: undefined as Fault,
  /** How many rows the next delete removes. */
  matched: 1,
  /** One entry per write that is to be kept waiting, settled by calling it with the outcome. */
  held: [] as ((fault: Fault) => void)[],
  hold: false,
  currency: "ARS",
  written: [] as Record<string, unknown>[],
};

async function reply<T>(fault: Fault, data: T) {
  if (fault === "throw") throw new TypeError("network down");
  if (fault === "error") return { data: null, error: { message: "refused" } };
  return { data, error: null };
}

async function write<T>(data: T) {
  const fault = state.hold
    ? await new Promise<Fault>((settle) => state.held.push(settle))
    : state.write;
  return reply(fault, data);
}

// The call that is reading or writing is the one that finds the session gone.
let signedOut = false;

const rates = {
  select: () => ({
    order: () => reply(state.read, storedRates),
    eq: () => ({ order: () => reply(state.read, storedRates) }),
  }),
  insert: (record: Record<string, unknown>) => ({
    select: () => ({ single: () => write({ id: "new", ...record }) }),
  }),
  delete: () => ({
    eq: (_column: string, id: string) => ({
      select: () => write(Array.from({ length: state.matched }, () => ({ id }))),
    }),
  }),
};

const readSettings = () =>
  reply(state.read, {
    date_format: "DD/MM/YYYY",
    number_format: "comma-prefix",
    global_currency: state.currency,
    global_rate_id: null,
  });

const userConfig = {
  select: () => ({ eq: () => ({ maybeSingle: readSettings, single: readSettings }) }),
  upsert: (record: Record<string, unknown>) => {
    state.written.push(record);
    return write(null);
  },
};

vi.mock("@/utils/supabase/client", () => ({
  createClient: () => ({
    from: (table: string) => (table === "rates" ? rates : userConfig),
    auth: {
      getUser: async () => ({ data: { user: signedOut ? null : { id: "user-1" } } }),
    },
  }),
}));

beforeEach(() => {
  Object.assign(state, {
    read: undefined,
    write: undefined,
    matched: 1,
    held: [],
    hold: false,
    currency: "ARS",
    written: [],
  });
  signedOut = false;
});
afterEach(cleanup);

// The settings sections read the state that ConfigPage shares between them.
const render = (ui: ReactElement) => renderAlone(ui, { wrapper: SharedUserConfigProvider });

function fail(kind: "read" | "write", fault: Fault) {
  if (fault === "signed out") signedOut = true;
  else state[kind] = fault;
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const alert = async () => (await screen.findByRole("alert")).textContent;
const pressed = (name: string) => button(name).getAttribute("aria-pressed");
const names = () => screen.getAllByRole("row").map((row) => row.firstElementChild?.textContent);

async function addRate() {
  fireEvent.click(button("+ AGREGAR TASA"));
  fireEvent.change(screen.getByLabelText("Nombre de la tasa"), { target: { value: "MEP" } });
  fireEvent.change(screen.getByLabelText("Valor de la tasa"), { target: { value: "1100" } });
  await act(async () => {
    fireEvent.click(button("GUARDAR"));
  });
}

describe("rates", () => {
  it.each(["error", "throw"] as const)("BUS-16: a failed read says so (%s)", async (fault) => {
    fail("read", fault);
    render(<RatesSection />);
    expect(await alert()).toContain("No se pudieron cargar las tasas");
  });

  it.each(["error", "throw", "signed out"] as const)(
    "BUS-16: a failed add says so and keeps what was typed (%s)",
    async (fault) => {
      render(<RatesSection />);
      await screen.findByText("Blue");
      fail("write", fault);
      await addRate();
      expect(await alert()).toContain('No se pudo guardar "MEP"');
      expect(screen.getByLabelText<HTMLInputElement>("Nombre de la tasa").value).toBe("MEP");
      expect(screen.getByLabelText<HTMLInputElement>("Valor de la tasa").value).toBe("1100");
      expect(screen.queryByRole("cell", { name: "MEP" })).toBeNull();
    }
  );

  it("BUS-16: an old error is gone when the form closes or opens", async () => {
    render(<RatesSection />);
    await screen.findByText("Blue");
    fail("write", "error");
    await addRate();
    await screen.findByRole("alert");
    fireEvent.click(button("CANCELAR"));
    expect(screen.queryByRole("alert")).toBeNull();
    await act(async () => {
      fireEvent.click(button("Eliminar Blue"));
    });
    await screen.findByRole("alert");
    fireEvent.click(button("+ AGREGAR TASA"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each(["error", "throw", "nothing removed"] as const)(
    "BUS-16: a failed delete says so and puts the rate back where it was (%s)",
    async (fault) => {
      render(<RatesSection />);
      await screen.findByText("Blue");
      const before = names();
      if (fault === "nothing removed") state.matched = 0;
      else fail("write", fault);
      await act(async () => {
        fireEvent.click(button("Eliminar Blue"));
      });
      expect(await alert()).toContain('No se pudo eliminar "Blue"');
      expect(names()).toEqual(before);
    }
  );

  it("BUS-16: a failed read stays reported, and the list is not called empty", async () => {
    fail("read", "error");
    render(<RatesSection />);
    await screen.findByRole("alert");
    expect(screen.queryByText("Sin tasas configuradas.")).toBeNull();
    fireEvent.click(button("+ AGREGAR TASA"));
    fireEvent.click(button("CANCELAR"));
    expect(screen.getByRole("alert").textContent).toContain("No se pudieron cargar las tasas");
    expect(screen.queryByText("Sin tasas configuradas.")).toBeNull();
    await addRate();
    expect(screen.getByRole("cell", { name: "MEP" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("No se pudieron cargar las tasas");
  });

  it("puts two rates that could not be deleted back in their order", async () => {
    render(<RatesSection />);
    await screen.findByText("Blue");
    const before = names();
    state.hold = true;
    await act(async () => {
      fireEvent.click(button("Eliminar Blue"));
    });
    await act(async () => {
      fireEvent.click(button("Eliminar Tarjeta"));
    });
    await act(async () => state.held[0]?.("error"));
    await act(async () => state.held[1]?.("error"));
    expect(names()).toEqual(before);
  });

  it("adds and deletes a rate when the writes succeed", async () => {
    render(<RatesSection />);
    await screen.findByText("Blue");
    await addRate();
    expect(screen.getByRole("cell", { name: "MEP" })).toBeTruthy();
    expect(screen.queryByLabelText("Nombre de la tasa")).toBeNull();
    await act(async () => {
      fireEvent.click(button("Eliminar Blue"));
    });
    expect(screen.queryByText("Blue")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("settings", () => {
  const sections = [
    ["format", FormatSection],
    ["global currency", GlobalCurrencySection],
  ] as const;

  describe.each(sections)("%s", (_name, Section) => {
    it.each(["error", "throw", "signed out"] as const)(
      "BUS-16: a failed read says so (%s)",
      async (fault) => {
        fail("read", fault);
        render(<Section />);
        expect(await alert()).toContain("No se pudo cargar la configuración");
      }
    );
  });

  it.each(["error", "throw", "signed out"] as const)(
    "BUS-16: a failed save says so and shows the stored setting again (%s)",
    async (fault) => {
      render(<FormatSection />);
      await screen.findByRole("button", { name: "MM/DD/YYYY" });
      fail("write", fault);
      await act(async () => {
        fireEvent.click(button("MM/DD/YYYY"));
      });
      expect(await alert()).toContain("No se pudo guardar la configuración");
      expect(pressed("MM/DD/YYYY")).toBe("false");
      expect(pressed("DD/MM/YYYY")).toBe("true");
    }
  );

  it("goes back to the last saved setting, and drops the error on the next save", async () => {
    render(<FormatSection />);
    await screen.findByRole("button", { name: "MM/DD/YYYY" });
    await act(async () => {
      fireEvent.click(button("MM/DD/YYYY"));
    });
    fail("write", "error");
    await act(async () => {
      fireEvent.click(button("YYYY-MM-DD"));
    });
    expect(pressed("MM/DD/YYYY")).toBe("true");
    state.write = undefined;
    await act(async () => {
      fireEvent.click(button("YYYY-MM-DD"));
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(pressed("YYYY-MM-DD")).toBe("true");
  });

  it("lets the latest change settle the screen when an earlier save fails", async () => {
    render(<FormatSection />);
    await screen.findByRole("button", { name: "MM/DD/YYYY" });
    state.hold = true;
    await act(async () => {
      fireEvent.click(button("MM/DD/YYYY"));
    });
    await act(async () => {
      fireEvent.click(button("."));
    });
    await act(async () => state.held[0]?.("error"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(pressed("MM/DD/YYYY")).toBe("true");
    await act(async () => state.held[1]?.(undefined));
    expect(state.written[1]).toMatchObject({ date_format: "MM/DD/YYYY", number_format: "dot-prefix" });
    expect(pressed("MM/DD/YYYY")).toBe("true");
    expect(pressed(".")).toBe("true");
  });

  it.each([
    ["format", FormatSection, "MM/DD/YYYY"],
    ["global currency", GlobalCurrencySection, "USD"],
  ] as const)(
    "BUS-16: a failed read stays reported after a change (%s)",
    async (_name, Section, choice) => {
      fail("read", "error");
      render(<Section />);
      await screen.findByRole("alert");
      await act(async () => {
        fireEvent.click(button(choice));
      });
      const alerts = screen.getAllByRole("alert").map((banner) => banner.textContent);
      expect(alerts.join()).toContain("No se pudo cargar la configuración");
    }
  );

  it("shows an earlier change that is confirmed after a later one has failed", async () => {
    render(<FormatSection />);
    await screen.findByRole("button", { name: "MM/DD/YYYY" });
    state.hold = true;
    await act(async () => {
      fireEvent.click(button("MM/DD/YYYY"));
    });
    await act(async () => {
      fireEvent.click(button("."));
    });
    await act(async () => state.held[1]?.("error"));
    expect(pressed("DD/MM/YYYY")).toBe("true");
    await act(async () => state.held[0]?.(undefined));
    expect(pressed("MM/DD/YYYY")).toBe("true");
    expect(pressed(",")).toBe("true");
    expect(await alert()).toContain("No se pudo guardar la configuración");
  });

  it("does not let an earlier change that is confirmed late replace a later one", async () => {
    render(<FormatSection />);
    await screen.findByRole("button", { name: "MM/DD/YYYY" });
    state.hold = true;
    await act(async () => {
      fireEvent.click(button("MM/DD/YYYY"));
    });
    await act(async () => {
      fireEvent.click(button("."));
    });
    await act(async () => state.held[1]?.(undefined));
    await act(async () => state.held[0]?.(undefined));
    state.hold = false;
    fail("write", "error");
    await act(async () => {
      fireEvent.click(button("YYYY-MM-DD"));
    });
    expect(pressed("MM/DD/YYYY")).toBe("true");
    expect(pressed(".")).toBe("true");
  });

  it("BUS-16: a failed currency change says so and keeps the stored currency", async () => {
    render(<GlobalCurrencySection />);
    await screen.findByRole("button", { name: "USD" });
    fail("write", "error");
    await act(async () => {
      fireEvent.click(button("USD"));
    });
    expect(await alert()).toContain("No se pudo guardar la configuración");
    expect(pressed("ARS")).toBe("true");
  });

  it.each(["error", "throw"] as const)(
    "BUS-16: a failed read of the rates says so, not that there are none (%s)",
    async (fault) => {
      state.currency = "USD";
      // The settings are read first; only the rates fail.
      const select = rates.select;
      rates.select = () => ({
        order: () => reply(fault, storedRates),
        eq: () => ({ order: () => reply(fault, storedRates) }),
      });
      render(<GlobalCurrencySection />);
      expect(await alert()).toContain("No se pudieron cargar las tasas");
      expect(screen.queryByText(/Agregá una tasa/)).toBeNull();
      rates.select = select;
    }
  );
});
