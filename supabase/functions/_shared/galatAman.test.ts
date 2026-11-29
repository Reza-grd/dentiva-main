import { assert, assertEquals, assertMatch } from "jsr:@std/assert@1";
import { galatAman, galatSatusehat, kodeRujukan, pesanSatusehatAman } from "./galatAman.ts";

Deno.test("kodeRujukan: format G- + 8 karakter tanpa huruf/angka yang mirip", () => {
  for (let i = 0; i < 50; i++) assertMatch(kodeRujukan(), /^G-[A-HJ-NP-Z2-9]{8}$/);
});

Deno.test("galatAman: detail teknis tidak ikut ke respons", () => {
  const asli = console.error;
  const tercatat: unknown[][] = [];
  console.error = (...a: unknown[]) => { tercatat.push(a); };
  try {
    const r = galatAman("uji", new Error('duplicate key value violates unique constraint "users_pkey"'));
    assert(!r.error.includes("users_pkey"));
    assert(r.error.includes(r.kode));
    assertEquals(tercatat.length, 1);
    assert(String(tercatat[0][0]).includes(r.kode));
  } finally {
    console.error = asli;
  }
});

Deno.test("pesanSatusehatAman: buang isi FHIR & pesan DB, samarkan NIK, pertahankan validasi", () => {
  assertEquals(
    pesanSatusehatAman('Failed to create Patient on SatuSehat: HTTP 400 - {"resourceType":"OperationOutcome","issue":[{"diagnostics":"NIK 3201234567890001"}]}'),
    "Failed to create Patient on SatuSehat: HTTP 400",
  );
  assertEquals(pesanSatusehatAman('Failed to query visit treatments: relation "x" does not exist'), "Sinkronisasi SATUSEHAT gagal.");
  assertEquals(pesanSatusehatAman("Validasi Gagal: NIK wajib diisi dan harus berupa 16 digit angka."), "Validasi Gagal: NIK wajib diisi dan harus berupa 16 digit angka.");
  assertEquals(pesanSatusehatAman('Gagal menyelesaikan Encounter (diagnosis/status finished): {"issue":[]}'), "Gagal menyelesaikan Encounter (diagnosis/status finished)");
  assertEquals(pesanSatusehatAman("Pasien 3201234567890001 ditolak"), "Pasien [NIK] ditolak");
  assertEquals(pesanSatusehatAman(""), "Sinkronisasi SATUSEHAT gagal.");
});

Deno.test("galatSatusehat: log server tanpa NIK, respons memuat kode rujukan", () => {
  const asli = console.error;
  const tercatat: unknown[][] = [];
  console.error = (...a: unknown[]) => { tercatat.push(a); };
  try {
    const r = galatSatusehat("uji", new Error("HTTP 500 - Patient 3201234567890001"));
    assert(!JSON.stringify(tercatat).includes("3201234567890001"));
    assert(r.error.includes(r.kode));
  } finally {
    console.error = asli;
  }
});
