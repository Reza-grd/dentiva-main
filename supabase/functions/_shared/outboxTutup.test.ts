import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { putuskanItemAntrean } from "./outboxTutup.ts";

Deno.test("putuskanItemAntrean: kembaran sukses → sukses dengan id yang sama", () => {
  assertEquals(putuskanItemAntrean({ deleted_at: "2026-12-22T12:13:43Z" }, "obs-1"), { aksi: "sukses", resourceId: "obs-1" });
});

Deno.test("putuskanItemAntrean: kunjungan dihapus tanpa kembaran → tutup permanen", () => {
  const k = putuskanItemAntrean({ deleted_at: "2026-12-22T12:13:43Z" }, null);
  assertEquals(k.aksi, "tutup");
});

Deno.test("putuskanItemAntrean: kunjungan aktif → lanjut dicoba ulang", () => {
  assertEquals(putuskanItemAntrean({ deleted_at: null }, null), { aksi: "lanjut" });
  assertEquals(putuskanItemAntrean(undefined, undefined), { aksi: "lanjut" });
});
