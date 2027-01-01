// Renders one mockup from designs/flows, named by ?screen=<TICKET>/<screen>.<state>.
import type { ComponentType } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import "../../app/globals.css";
import "./preview.css";

async function show() {
  const screen = new URLSearchParams(window.location.search).get("screen") ?? "";
  if (!/^[A-Z][A-Z0-9]*-[0-9]+\/[a-z0-9.-]+$/.test(screen)) throw new Error(`Not a screen: "${screen}"`);
  const { default: Screen } = (await import(/* @vite-ignore */ `/designs/flows/${screen}.tsx`)) as { default: ComponentType };
  const root = document.getElementById("root");
  if (!root) throw new Error("No #root to draw in");
  flushSync(() => createRoot(root).render(<Screen />));
  document.body.dataset["ready"] = "true";
}

void show();
