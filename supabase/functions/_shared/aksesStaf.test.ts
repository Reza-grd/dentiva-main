import { assert, assertEquals } from "jsr:@std/assert@1";
import { cekPassword, klinikAktif, klinikBolehBerlangganan } from "./aksesStaf.ts";

Deno.test("cekPassword: minimal 8, huruf + angka, maks 72", () => {
  assert(cekPassword("abc123") !== null);
  assert(cekPassword("abcdefgh") !== null);
  assert(cekPassword("12345678") !== null);
  assert(cekPassword("a1".repeat(37)) !== null);
  assertEquals(cekPassword("rahasia123"), null);
});

Deno.test("status klinik: kelola staf hanya trial/active; langganan juga suspended & pending", () => {
  for (const s of ["trial", "active"]) { assert(klinikAktif(s)); assert(klinikBolehBerlangganan(s)); }
  for (const s of ["suspended", "pending"]) { assert(!klinikAktif(s)); assert(klinikBolehBerlangganan(s)); }
  for (const s of ["closed", null, undefined]) { assert(!klinikAktif(s)); assert(!klinikBolehBerlangganan(s)); }
});
