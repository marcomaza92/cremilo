// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb, rent } from "@/utils/entries/__tests__/fakeDb";
import GastosFijosSection from "../GastosFijosSection";
import IngresosSection from "../IngresosSection";
import TarjetasSection from "../TarjetasSection";

let fake = fakeDb();
vi.mock("@/utils/supabase/client", () => ({ createClient: () => fake.db }));

const sections = [
  ["ingresos", IngresosSection],
  ["gastos", GastosFijosSection],
  ["tarjetas", TarjetasSection],
] as const;

afterEach(cleanup);

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const method = () => screen.getByLabelText<HTMLSelectElement>("Payment Method");

async function rowAction(action: "Edit" | "Delete") {
  fireEvent.click(await screen.findByRole("button", { name: "Row actions" }));
  fireEvent.click(screen.getByRole("menuitem", { name: action }));
}

/** Keeps every write waiting until the returned function is called. */
function holdWrites() {
  let release = () => {};
  fake.state.hold = new Promise<void>((resolve) => (release = resolve));
  return async () => {
    release();
    await new Promise((resolve) => setTimeout(resolve));
  };
}

function fillNewEntry() {
  fireEvent.click(button(/\+|add/i));
  type(/^Name$/, "Gym");
  type(/Real value/, "250");
  type(/Due Date/, "2999-02-01");
  fireEvent.change(method(), { target: { value: "Débito" } });
  fireEvent.click(button("ADD ITEM"));
}

describe.each(sections)("%s section", (section, Section) => {
  beforeEach(() => {
    fake = fakeDb([{ ...rent, section }]);
  });

  it("BUS-11: shows the saved payment method when the entry is edited", async () => {
    render(<Section />);
    await rowAction("Edit");
    expect(method().value).toBe("Crédito");
  });

  it("BUS-11: keeps the chosen payment method through save and reopen", async () => {
    render(<Section />);
    await rowAction("Edit");
    fireEvent.change(method(), { target: { value: "Transferencia" } });
    fireEvent.click(button("SAVE CHANGES"));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await rowAction("Edit");
    expect(method().value).toBe("Transferencia");
    expect(fake.state.records[0]?.payment_method).toBe("Transferencia");
  });

  it("BUS-16: a failed add says so, keeps the form and shows no new row", async () => {
    render(<Section />);
    await screen.findByText("Rent");
    fake.state.fault = "error";
    fillNewEntry();
    expect((await screen.findByRole("alert")).textContent).toContain('Could not save "Gym"');
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>(/^Name$/).value).toBe("Gym");
    expect(screen.queryByText("Gym")).toBeNull();
  });

  it("BUS-16: a failed edit leaves the old name on screen", async () => {
    render(<Section />);
    await rowAction("Edit");
    fake.state.fault = "throw";
    type(/^Name$/, "Flat");
    fireEvent.click(button("SAVE CHANGES"));
    expect((await screen.findByRole("alert")).textContent).toContain('Could not save "Flat"');
    fireEvent.click(button("CANCEL"));
    expect(screen.getByText("Rent")).toBeTruthy();
    expect(screen.queryByText("Flat")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("BUS-16: a failed delete says so and keeps the row", async () => {
    render(<Section />);
    await screen.findByText("Rent");
    fake.state.fault = "error";
    await rowAction("Delete");
    expect((await screen.findByRole("alert")).textContent).toContain('Could not delete "Rent"');
    expect(screen.getByText("Rent")).toBeTruthy();
  });

  it("ignores a second delete while the first is waiting", async () => {
    render(<Section />);
    await screen.findByText("Rent");
    const release = holdWrites();
    await rowAction("Delete");
    await rowAction("Delete");
    await act(release);
    expect(screen.queryByText("Rent")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("opens no form for an entry that is being deleted", async () => {
    render(<Section />);
    await screen.findByText("Rent");
    const release = holdWrites();
    await rowAction("Delete");
    await rowAction("Edit");
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(release);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("BUS-16: allows another try after a failed delete", async () => {
    render(<Section />);
    await screen.findByText("Rent");
    fake.state.fault = "error";
    await rowAction("Delete");
    await screen.findByRole("alert");
    fake.state.fault = undefined;
    await rowAction("Delete");
    await vi.waitFor(() => expect(screen.queryByText("Rent")).toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("BUS-16: an old error is gone when a form opens", async () => {
    render(<Section />);
    await screen.findByText("Rent");
    fake.state.fault = "error";
    await rowAction("Delete");
    await screen.findByRole("alert");
    fireEvent.click(button(/add item/i));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps a newly opened form when an earlier save finishes", async () => {
    render(<Section />);
    await rowAction("Edit");
    const release = holdWrites();
    fireEvent.click(button("SAVE CHANGES"));
    fireEvent.click(button("CANCEL"));
    fireEvent.click(button(/add item/i));
    await act(release);
    expect(screen.getByRole("dialog").textContent).toContain("ADD ITEM");
  });

  it("BUS-16: a failed save leaves focus where the user was", async () => {
    render(<Section />);
    await rowAction("Edit");
    fake.state.fault = "error";
    const date = screen.getByLabelText<HTMLInputElement>(/Due Date/);
    date.focus();
    fireEvent.click(button("SAVE CHANGES"));
    await screen.findByRole("alert");
    expect(document.activeElement).toBe(date);
  });

  it.each(["error", "throw"] as const)("BUS-16: a failed read says so (%s)", async (fault) => {
    fake.state.readFault = fault;
    render(<Section />);
    expect((await screen.findByRole("alert")).textContent).toContain(
      `Could not load your ${section} entries`
    );
  });

  it("BUS-16: a failed read stays reported, and the list is not called empty", async () => {
    fake.state.readFault = "error";
    render(<Section />);
    await screen.findByRole("alert");
    expect(screen.queryByText("No items yet.")).toBeNull();
    fireEvent.click(button(/add item/i));
    fireEvent.click(button("CANCEL"));
    expect(screen.getByRole("alert").textContent).toContain("Could not load");
    fillNewEntry();
    expect(await screen.findByText("Gym")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Could not load");
  });

  it("adds and deletes an entry when the writes succeed", async () => {
    render(<Section />);
    await screen.findByText("Rent");
    fillNewEntry();
    expect(await screen.findByText("Gym")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    const gym = within(screen.getByRole("row", { name: /Gym/ }));
    fireEvent.click(gym.getByRole("button", { name: "Row actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    await vi.waitFor(() => expect(screen.queryByText("Gym")).toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
