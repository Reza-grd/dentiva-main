/**
 * Uji K2 · Fase 1 (Informed Consent v2 & foto before–after) pada skema produksi ASLI (PGlite).
 *   npm run db:fase1
 */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { buildDb } from "./schema.mjs";
import { bantu } from "./bantu.mjs";

const A = "f1000000-0000-4000-8000-000000000001";
const B = "f1000000-0000-4000-8000-000000000002";
const DOK = "f1000000-0000-4000-8000-0000000000d1";
const RESEP = "f1000000-0000-4000-8000-0000000000c1";
const ADMIN = "f1000000-0000-4000-8000-0000000000a1";
const DOK_B = "f1000000-0000-4000-8000-0000000000b1";
const P1 = "f1000000-0000-4000-8000-0000000000e1";
const PB = "f1000000-0000-4000-8000-0000000000e2";
const TTD = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const TPL = "c0a5e000-0000-4000-8000-000000000001";

let db;
const { asUser, rows, one, rejects, siapkanKlinik } = bantu(() => db);
const consent = (extra = {}) => JSON.stringify({
  patient_id: P1, template_id: TPL, title: "Persetujuan Pencabutan Gigi", treatment_type: "Pencabutan 36",
  patient_name: "Budi Santoso", consent_content: { pernyataan: ["Saya telah dijelaskan risikonya"], risiko: ["Nyeri"], gigi: "36" },
  signature_data: TTD, doctor_signature_data: TTD, photo_publication_consent: true, ...extra,
});
const simpan = (extra) => one("select public.simpan_consent_v2($1::jsonb) r", [consent(extra)]).then((x) => x.r);

// Padanan JS fungsi json_kanonik (dipakai klien bila ingin memverifikasi sendiri).
const kanonik = (v) => Array.isArray(v) ? `[${v.map(kanonik).join(",")}]`
  : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + kanonik(v[k])).join(",")}}`
  : JSON.stringify(v);

before(async () => {
  db = await buildDb();
  await siapkanKlinik({ [A]: "Klinik F1 A", [B]: "Klinik F1 B" }, {
    [DOK]: ["dokter", A, "drg. Sinta"], [RESEP]: ["resepsionis", A], [ADMIN]: ["admin", A], [DOK_B]: ["dokter", B],
  });
  await db.exec(`insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values
    ('${P1}', 'RM-F1', 'Budi Santoso', '${A}'), ('${PB}', 'RM-FB', 'Pasien B', '${B}')`);
});

test("json_kanonik sama dengan padanan JS (kunci terurut, bersarang, unicode)", async () => {
  const contoh = { z: 1, a: [true, null, { y: "é\"x\n", b: 2.5 }], m: { b: "2", a: "1" } };
  const r = await one("select public.json_kanonik($1::jsonb) t", [JSON.stringify(contoh)]);
  assert.equal(r.t, kanonik(contoh));
});

test("dokter menyimpan consent lewat RPC (versi 3 sejak KMK P1): hash dihitung server & bisa diverifikasi", async () => {
  await asUser(DOK, async () => {
    const r = await simpan();
    assert.match(r.content_sha256, /^[0-9a-f]{64}$/);
    assert.equal(r.doctor_name, "drg. Sinta");
    const v = await one("select public.verifikasi_consent($1) v", [r.id]);
    assert.equal(v.v.utuh, true);
    const row = await one("select * from public.informed_consents where id = $1", [r.id]);
    // Sejak 20261228110000_kmk_rawat_jalan_p1 RPC menyimpan versi 3 (setuju/tolak + saksi 2).
    // Dokumen lama versi 2 tetap diuji di kasus berikut lewat sisipan langsung versi 2.
    assert.equal(row.versi, 3);
    assert.equal(row.keputusan, "setuju");
    assert.equal(row.signer_role, "pasien");
    assert.equal(row.signed_by, DOK);
    return r;
  }).then(async (r) => {
    // Hash dapat dihitung ulang di luar database dari isi kanonik tersimpan.
    const isi = await one("select public.consent_isi_kanonik(c) t from public.informed_consents c where id = $1", [r.id]);
    assert.equal(createHash("sha256").update(isi.t).digest("hex"), r.content_sha256);
  });
});

test("consent v2 final: tidak bisa diubah/dihapus; hash palsu dari insert langsung ditimpa", async () => {
  await asUser(DOK, async () => {
    const r = await simpan();
    await rejects(db.query("update public.informed_consents set title = 'x' where id = $1", [r.id]), /tidak dapat diubah/);
    await rejects(db.query("delete from public.informed_consents where id = $1", [r.id]), /tidak dapat diubah/);
    const palsu = await one(`insert into public.informed_consents (clinic_id, patient_id, title, treatment_type, patient_name, doctor_name, signature_data, versi, content_sha256)
      values ($1, $2, 'T', 'X', 'Budi', 'D', $3, 2, 'palsu') returning id, content_sha256`, [A, P1, TTD]);
    assert.notEqual(palsu.content_sha256, "palsu");
    assert.equal((await one("select public.verifikasi_consent($1) v", [palsu.id])).v.utuh, true);
  });
  // Consent lama (v1) tetap bisa dihapus seperti sebelumnya.
  await asUser(DOK, async () => {
    const v1 = await one(`insert into public.informed_consents (clinic_id, patient_id, title, treatment_type, patient_name, doctor_name, signature_data)
      values ($1, $2, 'Lama', 'X', 'Budi', 'D', $3) returning id, content_sha256`, [A, P1, TTD]);
    assert.equal(v1.content_sha256, null);
    assert.equal((await db.query("delete from public.informed_consents where id = $1 returning id", [v1.id])).rows.length, 1);
  });
});

test("validasi RPC: wali wajib nama+hubungan, tanda tangan dokter wajib, saksi berpasangan", async () => {
  await asUser(DOK, async () => {
    await rejects(simpan({ signer_role: "wali" }), /wali\/keluarga/);
    const w = await simpan({ signer_role: "wali", signer_name: "Ani", signer_relation: "Ibu kandung" });
    assert.ok(w.id);
    await rejects(simpan({ doctor_signature_data: null }), /Tanda tangan/);
    await rejects(simpan({ signature_data: "javascript:alert(1)" }), /Tanda tangan/);
    await rejects(simpan({ witness_name: "Rudi" }), /saksi/);
    assert.ok((await simpan({ witness_name: "Rudi", witness_signature_data: TTD })).id);
    await rejects(simpan({ patient_id: PB }), /Pasien tidak ditemukan/);
    await rejects(simpan({ consent_content: "teks" }), /Isi persetujuan/);
  });
});

test("hanya dokter: resepsionis/admin/klinik lain ditolak; resepsionis melihat status saja", async () => {
  for (const uid of [RESEP, ADMIN]) {
    await asUser(uid, async () => {
      await rejects(simpan(), /Hanya dokter/);
      assert.equal((await rows("select id from public.informed_consents")).length, 0);
    });
  }
  await asUser(DOK_B, async () => {
    await rejects(simpan(), /Pasien tidak ditemukan/);
    assert.equal((await rows("select id from public.informed_consents")).length, 0);
  });
  await asUser(RESEP, async () => {
    const r = await rows("select * from public.ringkasan_consent_pasien($1)", [P1]);
    assert.ok(r.length >= 3);
    assert.deepEqual(Object.keys(r[0]).sort(), ["id", "keputusan", "photo_publication_consent", "signed_at", "title", "treatment_type", "versi"]);
  });
  await asUser(ADMIN, async () => assert.equal((await rows("select * from public.ringkasan_consent_pasien($1)", [P1])).length, 0));
  await asUser(DOK_B, async () => assert.equal((await rows("select * from public.ringkasan_consent_pasien($1)", [P1])).length, 0));
});

test("templat: bawaan terlihat oleh dokter/admin semua klinik, read-only; templat klinik terisolasi", async () => {
  await asUser(DOK, async () => {
    assert.equal((await rows("select id from public.consent_templates where clinic_id is null")).length, 6);
    await rejects(db.query("update public.consent_templates set title = 'Ubah' where id = $1 returning id", [TPL]).then((r) => { if (!r.rows.length) throw new Error("ditolak RLS"); }), /ditolak RLS/);
    await db.query("insert into public.consent_templates (clinic_id, title, treatment_category) values ($1, 'Scaling Klinik A', 'periodonti')", [A]);
    await rejects(db.query("insert into public.consent_templates (clinic_id, title) values ($1, 'Curang')", [B]), /row-level security/);
    await rejects(db.query("insert into public.consent_templates (clinic_id, title) values (null, 'Global palsu')"), /row-level security/);
  });
  await asUser(DOK_B, async () => assert.equal((await rows("select id from public.consent_templates where title = 'Scaling Klinik A'")).length, 0));
  await asUser(RESEP, async () => assert.equal((await rows("select id from public.consent_templates")).length, 0));
});

test("pasien dihapus (soft delete): consent v2 tetap tersimpan sebagai arsip", async () => {
  const P2 = "f1000000-0000-4000-8000-0000000000e3";
  await db.query("insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values ($1, 'RM-F2', 'Hapus Saya', $2)", [P2, A]);
  await asUser(DOK, () => simpan({ patient_id: P2 }));
  await db.query("delete from public.patients where id = $1", [P2]);
  assert.equal((await one("select count(*)::int c from public.informed_consents where patient_id = $1", [P2])).c, 1);
});

test("foto before–after: kolom fase/sudut tervalidasi", async () => {
  await asUser(DOK, async () => {
    await db.query(`insert into public.patient_media (patient_id, clinic_id, category, filename, file_url, clinical_phase, clinical_angle, taken_at, case_label)
      values ($1, $2, 'intraoral', 'a.jpg', 'x/a.jpg', 'before', 'frontal', now(), 'Veneer 11-21')`, [P1, A]);
    await rejects(db.query(`insert into public.patient_media (patient_id, clinic_id, category, filename, file_url, clinical_phase)
      values ($1, $2, 'intraoral', 'b.jpg', 'x/b.jpg', 'kemarin')`, [P1, A]), /clinical_phase_check/);
    await rejects(db.query(`insert into public.patient_media (patient_id, clinic_id, category, filename, file_url, clinical_angle)
      values ($1, $2, 'intraoral', 'c.jpg', 'x/c.jpg', 'atas')`, [P1, A]), /clinical_angle_check/);
  });
});
