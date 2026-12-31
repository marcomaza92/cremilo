import { describe, expect, it } from "vitest";
import { parseStatus } from "../localSupabase";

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
