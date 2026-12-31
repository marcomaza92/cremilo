import { execFileSync } from "node:child_process";

const LOCAL_HOSTS = ["127.0.0.1", "localhost"];

/** Reads `supabase status -o env`, and refuses a database that is not on this machine. */
export function parseStatus(output: string): { url: string; anonKey: string } {
  const values = Object.fromEntries(
    Array.from(output.matchAll(/^([A-Z_]+)="(.*)"$/gm), (match) => [match[1], match[2]])
  );
  const { API_URL: url, ANON_KEY: anonKey } = values;
  if (!url || !anonKey) {
    throw new Error("`supabase status` gave no API_URL and ANON_KEY. Run `supabase start` first.");
  }
  if (!LOCAL_HOSTS.includes(new URL(url).hostname)) {
    throw new Error(`Browser tests only run against a database on this machine, not ${url}`);
  }
  return { url, anonKey };
}

/** The local database's address and key, as the Playwright config leaves them for its workers. */
export function e2eSupabase(env: Record<string, string | undefined> = process.env) {
  const { E2E_SUPABASE_URL: url, E2E_SUPABASE_ANON_KEY: anonKey } = env;
  if (!url || !anonKey) {
    throw new Error("E2E_SUPABASE_URL and E2E_SUPABASE_ANON_KEY are not set. Run `pnpm test:e2e`.");
  }
  return { url, anonKey };
}

export function localSupabase() {
  return parseStatus(execFileSync("supabase", ["status", "-o", "env"], { encoding: "utf8" }));
}
