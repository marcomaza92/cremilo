// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import ExpensesSection from "../ExpensesSection";

afterEach(cleanup);

it("Gastos del mes shows no entry that nobody entered", () => {
  render(<ExpensesSection />);
  expect(screen.getByText("No items yet.")).toBeTruthy();
});
