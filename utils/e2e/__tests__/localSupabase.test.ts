import { describe, expect, it } from "vitest";
import { e2eSupabase, parseStatus } from "../localSupabase";

const status = (url: string) => `ANON_KEY="anon"\nAPI_URL="${url}"\nDB_URL="postgresql://x"\n`;

describe("parseStatus", () => {
  it.each(["http://127.0.0.1:54321", "http://localhost:54321"])("accepts %s", (url) => {
    expect(parseStatus(status(url))).toEqual({ url, anonKey: "anon" });
  });

  it.each(["https://abc.supabase.co", "http://127.0.0.1.example.com:54321"])("refuses %s", (url) => {
    expect(() => parseStatus(status(url))).toThrow("on this machine");
  });

  it("says to start Supabase when there is no status", () => {
    expect(() => parseStatus("")).toThrow("supabase start");
  });
});

describe("e2eSupabase", () => {
  const found = { E2E_SUPABASE_URL: "http://127.0.0.1:54321", E2E_SUPABASE_ANON_KEY: "anon" };

  it("reads what the Playwright config left", () => {
    expect(e2eSupabase(found)).toEqual({ url: found.E2E_SUPABASE_URL, anonKey: "anon" });
  });

  it.each(["E2E_SUPABASE_URL", "E2E_SUPABASE_ANON_KEY"])("says so when %s is missing", (name) => {
    expect(() => e2eSupabase({ ...found, [name]: undefined })).toThrow("not set");
  });
});
