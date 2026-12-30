// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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

  it("MC-11: shows the saved payment method when the entry is edited", async () => {
    render(<Section />);
    await rowAction("Edit");
    expect(method().value).toBe("Crédito");
  });

  it("MC-11: keeps the chosen payment method through save and reopen", async () => {
    render(<Section />);
    await rowAction("Edit");
    fireEvent.change(method(), { target: { value: "Transferencia" } });
    fireEvent.click(button("SAVE CHANGES"));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await rowAction("Edit");
    expect(method().value).toBe("Transferencia");
    expect(fake.state.records[0].payment_method).toBe("Transferencia");
  });

  it("MC-16: a failed add says so, keeps the form and shows no new row", async () => {
    render(<Section />);
    await screen.findByText("Rent");
    fake.state.fault = "error";
    fillNewEntry();
    expect((await screen.findByRole("alert")).textContent).toContain('Could not save "Gym"');
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>(/^Name$/).value).toBe("Gym");
    expect(screen.queryByText("Gym")).toBeNull();
  });

  it("MC-16: a failed edit leaves the old name on screen", async () => {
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

  it("MC-16: a failed delete says so and keeps the row", async () => {
    render(<Section />);
    await screen.findByText("Rent");
    fake.state.fault = "error";
    await rowAction("Delete");
    expect((await screen.findByRole("alert")).textContent).toContain('Could not delete "Rent"');
    expect(screen.getByText("Rent")).toBeTruthy();
  });

  it("adds and deletes an entry when the writes succeed", async () => {
    render(<Section />);
    await screen.findByText("Rent");
    fillNewEntry();
    expect(await screen.findByText("Gym")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "Row actions" })[1]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    await vi.waitFor(() => expect(screen.queryByText("Gym")).toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
