import { assert, assertEquals } from "jsr:@std/assert@1";
import { ipKlien, pemanggilLayanan, samaAman } from "./samaAman.ts";

Deno.test("samaAman: sama hanya bila identik", () => {
  assert(samaAman("abc", "abc"));
  assert(!samaAman("abc", "abd"));
  assert(!samaAman("abc", "abcd"));
  assert(!samaAman("", "a"));
  assert(!samaAman(null, "a"));
  assert(samaAman("é", "é"));
});

Deno.test("pemanggilLayanan: kunci kosong tidak pernah cocok", () => {
  assert(pemanggilLayanan("Bearer k1", "k1"));
  assert(!pemanggilLayanan("Bearer ", ""));
  assert(!pemanggilLayanan("Bearer undefined", undefined));
  assert(!pemanggilLayanan(null, "k1"));
});

Deno.test("ipKlien: hanya X-Forwarded-For (nilai pertama), abaikan header palsu", () => {
  const r = new Request("https://x", { headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.1", "cf-connecting-ip": "9.9.9.9" } });
  assertEquals(ipKlien(r), "1.2.3.4");
  assertEquals(ipKlien(new Request("https://x", { headers: { "x-real-ip": "9.9.9.9" } })), "tanpa-ip");
});
