import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import { kunciAnon } from "./kunciAnon.ts";

Deno.test("kunciAnon: gagal-tertutup bila env kosong, tidak jatuh ke service role", () => {
  const env: Record<string, string> = { SUPABASE_SERVICE_ROLE_KEY: "rahasia-service" };
  assertThrows(() => kunciAnon((n) => env[n]), Error, "SUPABASE_ANON_KEY");
  env.SUPABASE_ANON_KEY = "";
  assertThrows(() => kunciAnon((n) => env[n]), Error, "SUPABASE_ANON_KEY");
  env.SUPABASE_ANON_KEY = "anon-uji";
  assertEquals(kunciAnon((n) => env[n]), "anon-uji");
});
