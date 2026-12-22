import { assertEquals } from "jsr:@std/assert@1";
import { jalurCekOrganisasi, nilaiCekOrganisasi } from "./cekOrganisasi.ts";

const ORG = "1a2b3c4d-1111-2222-3333-444455556666";

Deno.test("jalurCekOrganisasi: GET Organization/{id}, bukan pencarian identifier", () => {
  assertEquals(jalurCekOrganisasi(ORG), `Organization/${ORG}`);
  assertEquals(jalurCekOrganisasi(` ${ORG} `), `Organization/${ORG}`);
});

Deno.test("nilaiCekOrganisasi: resource Organization dengan id sama → ok", () => {
  const r = nilaiCekOrganisasi({ ok: true, status: 200, data: { resourceType: "Organization", id: ORG, name: "Klinik Review", active: true } }, ORG);
  assertEquals(r.status, "ok");
  assertEquals(r.organisasi, { id: ORG, nama: "Klinik Review", aktif: true });
});

Deno.test("nilaiCekOrganisasi: Bundle total 0 (pola lama) atau 404 → failed", () => {
  assertEquals(nilaiCekOrganisasi({ ok: true, status: 200, data: { resourceType: "Bundle", total: 0 } }, ORG).status, "failed");
  const r = nilaiCekOrganisasi({ ok: false, status: 404, data: { resourceType: "OperationOutcome", issue: [{ code: "not-found", details: { text: "Resource not found" } }] } }, ORG);
  assertEquals(r.status, "failed");
  assertEquals(r.pesan, "Resource not found");
});
