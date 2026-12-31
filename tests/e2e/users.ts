import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, type Page } from "@playwright/test";
import { e2eSupabase } from "../../utils/e2e/localSupabase";

/**
 * Signs a new user up in the local database and logs the page in as them. Every test gets its
 * own, so no test depends on, or trips over, what another one left behind.
 */
export async function signInAsNewUser(page: Page) {
  const email = `e2e-${randomUUID()}@cremilo.test`;
  const password = randomUUID();
  const { url, anonKey } = e2eSupabase();
  const db = createClient(url, anonKey, {
    auth: { persistSession: false },
  });
  const { error } = await db.auth.signUp({ email, password });
  if (error) throw new Error(`Could not create the test user: ${error.message}`);

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL("/dashboard");
}
