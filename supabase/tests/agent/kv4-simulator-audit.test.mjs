/**
 * Uji KV4 · Keuangan v2 (Audit Acak 5 Rekam Medis: clinical_audits, pilih_audit_acak,
 * simpan_hasil_audit_klinis, ringkasan_audit_klinis_admin) pada skema produksi ASLI (PGlite).
 *   node --test supabase/tests/agent/kv4-simulator-audit.test.mjs
 *
 * Hitungan manual skor & agregat (Klinik A):
 *   - 5 kunjungan acak terpilih pada bulan berjalan (prioritas non-self-audit: 6 kunjungan DOK_A2
 *     vs 3 kunjungan DOK_A1 [PJ Medis] -> seluruh 5 sampel wajib berasal dari DOK_A2!).
 *   - 2 audit diselesaikan oleh DOK_A1:
 *     * Audit 1: 4/4 true -> skor = round(4/4 * 100) = 100
 *     * Audit 2: 3/4 true (consent = false) -> skor = round(3/4 * 100) = 75
 *     * Audit 3–5: tetap 'draft' (tidak masuk rata-rata selesai)
 *   - Ringkasan Admin bulan berjalan:
 *     * jumlah_sampel = 5, jumlah_selesai = 2
 *     * rata_rata_skor = (100 + 75) / 2 = 87.50
 *     * kepatuhan_diagnosis_pct   = 2/2 = 100.00
 *     * kepatuhan_consent_pct     = 1/2 =  50.00
 *     * kepatuhan_rencana_pct     = 2/2 = 100.00
 *     * kepatuhan_dokumentasi_pct = 2/2 = 100.00
 *   - Klinik B (solo/sedikit dokter lain): 2 kunjungan DOK_B2 + 4 kunjungan DOK_B1 (PJ Medis)
 *     -> terpilih 2 milik DOK_B2 + 3 milik DOK_B1 = 5 sampel.
 */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { buildDb } from "./schema.mjs";
import { bantu } from "./bantu.mjs";

const A = "a4000000-0000-4000-8000-000000000001";
const B = "a4000000-0000-4000-8000-000000000002";
const ADMIN_A = "a4000000-0000-4000-8000-0000000000a1";
const ADMIN_B = "a4000000-0000-4000-8000-0000000000b1";
const DOK_A1 = "a4000000-0000-4000-8000-0000000000d1"; // PJ Medis Klinik A
const DOK_A2 = "a4000000-0000-4000-8000-0000000000d2"; // Dokter biasa Klinik A
const RESEP_A = "a4000000-0000-4000-8000-0000000000c1";
const DOK_B1 = "a4000000-0000-4000-8000-0000000000d3"; // PJ Medis Klinik B
const DOK_B2 = "a4000000-0000-4000-8000-0000000000d4"; // Dokter biasa Klinik B
const PA1 = "a4000000-0000-4000-8000-000000000101";
const PB1 = "a4000000-0000-4000-8000-000000000102";

let db, HARI_INI, BULAN_INI;
const { asUser, rows, one, rejects, siapkanKlinik } = bantu(() => db);
const n = (x) => Number(x);
let seq = 0;

async function buatKunjungan(clinicId, patientId, dokterId, { status = "completed", deleted = false } = {}) {
  return (await one(
    `insert into public.visits (patient_id, visit_number, tanggal_kunjungan, status, dokter_id, clinic_id, deleted_at)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [patientId, ++seq, HARI_INI, status, dokterId, clinicId, deleted ? new Date().toISOString() : null],
  )).id;
}

before(async () => {
  db = await buildDb();
  await siapkanKlinik(
    { [A]: "Klinik KV4 A", [B]: "Klinik KV4 B" },
    {
      [ADMIN_A]: ["admin", A, "Admin KV4 A"],
      [ADMIN_B]: ["admin", B, "Admin KV4 B"],
      [DOK_A1]: ["dokter", A, "drg. PJ Medis A"],
      [DOK_A2]: ["dokter", A, "drg. Anggota A"],
      [RESEP_A]: ["resepsionis", A, "Kasir A"],
      [DOK_B1]: ["dokter", B, "drg. PJ Medis B"],
      [DOK_B2]: ["dokter", B, "drg. Anggota B"],
    },
  );
  HARI_INI = (await one("select (now() at time zone 'Asia/Jakarta')::date::text d")).d;
  BULAN_INI = (await one("select date_trunc('month', now() at time zone 'Asia/Jakarta')::date::text p")).p;

  await db.exec(`
    insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values
      ('${PA1}', 'RM-KV4-RAHASIA-A', 'Pasien Rahasia Audit A', '${A}'),
      ('${PB1}', 'RM-KV4-RAHASIA-B', 'Pasien Rahasia Audit B', '${B}');
  `);

  // Tetapkan dokter PJ Medis di Klinik A & Klinik B
  await asUser(ADMIN_A, () => one("select public.set_penanggung_jawab_medis($1)", [DOK_A1]));
  await asUser(ADMIN_B, () => one("select public.set_penanggung_jawab_medis($1)", [DOK_B1]));

  // Klinik A: 6 kunjungan completed milik DOK_A2 + 3 kunjungan completed milik DOK_A1 (PJ)
  // + 1 kunjungan cancelled & 1 kunjungan deleted (wajib diabaikan)
  for (let i = 0; i < 6; i++) await buatKunjungan(A, PA1, DOK_A2);
  for (let i = 0; i < 3; i++) await buatKunjungan(A, PA1, DOK_A1);
  await buatKunjungan(A, PA1, DOK_A2, { status: "cancelled" });
  await buatKunjungan(A, PA1, DOK_A2, { deleted: true });

  // Klinik B: hanya 2 kunjungan DOK_B2 + 4 kunjungan DOK_B1 (PJ) -> 2 milik DOK_B2 + 3 milik DOK_B1 = 5
  for (let i = 0; i < 2; i++) await buatKunjungan(B, PB1, DOK_B2);
  for (let i = 0; i < 4; i++) await buatKunjungan(B, PB1, DOK_B1);
});

test("akses & penolakan peran: hanya dokter PJ Medis boleh pilih/simpan; anon/admin/dokter biasa/resepsionis ditolak", async () => {
  await assert.rejects(db.exec("set role anon; select public.pilih_audit_acak();"));
  await db.exec("reset role");
  await assert.rejects(db.exec("set role anon; select public.ringkasan_audit_klinis_admin();"));
  await db.exec("reset role");

  for (const uid of [ADMIN_A, DOK_A2, RESEP_A]) {
    await rejects(asUser(uid, () => one("select public.pilih_audit_acak()")), /dokter penanggung jawab medis/i);
  }
  for (const uid of [DOK_A2, RESEP_A]) {
    await rejects(asUser(uid, () => one("select public.ringkasan_audit_klinis_admin()")), /admin atau dokter penanggung jawab medis/i);
  }

  // Periode masa depan ditolak
  await rejects(
    asUser(DOK_A1, () => one("select public.pilih_audit_acak('2099-01-01'::date)")),
    /masa depan/i,
  );
});

test("pilih_audit_acak: 5 sampel, prioritas bukan kunjungan dokter PJ sendiri, dan idempoten per bulan", async () => {
  // Klinik A: 6 kandidat DOK_A2 tersedia -> seluruh 5 sampel wajib dari DOK_A2 (0 milik DOK_A1)
  const r1 = (await asUser(DOK_A1, () => one("select public.pilih_audit_acak($1) r", [BULAN_INI]))).r;
  assert.equal(r1.sudah_ada, false);
  assert.equal(r1.jumlah_dipilih, 5);
  assert.equal(r1.items.length, 5);
  for (const it of r1.items) {
    assert.equal(it.dokter_id, DOK_A2, "harus memprioritaskan kunjungan dokter lain, bukan dokter PJ sendiri");
    assert.equal(it.status, "draft");
  }

  // Panggilan kedua pada bulan sama -> idempoten (visit_id identik)
  const r2 = (await asUser(DOK_A1, () => one("select public.pilih_audit_acak($1) r", [BULAN_INI]))).r;
  assert.equal(r2.sudah_ada, true);
  assert.deepEqual(
    r2.items.map((x) => x.visit_id),
    r1.items.map((x) => x.visit_id),
  );

  // Klinik B: hanya 2 kunjungan DOK_B2 + 4 DOK_B1 -> 2 dari DOK_B2 + 3 dari DOK_B1 = 5
  const rB = (await asUser(DOK_B1, () => one("select public.pilih_audit_acak($1) r", [BULAN_INI]))).r;
  assert.equal(rB.jumlah_dipilih, 5);
  const countB2 = rB.items.filter((x) => x.dokter_id === DOK_B2).length;
  const countB1 = rB.items.filter((x) => x.dokter_id === DOK_B1).length;
  assert.equal(countB2, 2);
  assert.equal(countB1, 3);
});

test("RLS ketat clinical_audits: admin, dokter non-PJ, resepsionis, dan klinik lain melihat 0 baris", async () => {
  assert.equal((await asUser(DOK_A1, () => rows("select id from public.clinical_audits"))).length, 5);
  assert.equal((await asUser(ADMIN_A, () => rows("select id from public.clinical_audits"))).length, 0);
  assert.equal((await asUser(DOK_A2, () => rows("select id from public.clinical_audits"))).length, 0);
  assert.equal((await asUser(RESEP_A, () => rows("select id from public.clinical_audits"))).length, 0);

  // Isolasi tenant: DOK_B1 hanya melihat 5 baris milik Klinik B (tidak melihat Klinik A)
  const rowsB = await asUser(DOK_B1, () => rows("select clinic_id from public.clinical_audits"));
  assert.equal(rowsB.length, 5);
  assert.ok(rowsB.every((r) => r.clinic_id === B));
});

test("simpan_hasil_audit_klinis & ringkasan_audit_klinis_admin: skor manual akurat, validasi checklist, bebas PHI untuk admin", async () => {
  const daftar = await asUser(DOK_A1, () =>
    rows("select id from public.clinical_audits where period_month = $1 order by created_at asc", [BULAN_INI]),
  );
  const [a1, a2] = daftar.map((x) => x.id);

  // Menandai selesai saat masih ada poin null -> ditolak
  await rejects(
    asUser(DOK_A1, () =>
      one("select public.simpan_hasil_audit_klinis($1, $2::jsonb, 'Belum lengkap', true)", [
        a1,
        JSON.stringify({
          diagnosis_sesuai_tindakan: true,
          consent_tindakan_berisiko: null,
          rencana_disetujui_pasien: true,
          dokumentasi_lengkap: true,
        }),
      ]),
    ),
    /4 poin checklist wajib diisi/i,
  );

  // Audit 1: 4/4 true -> skor 100
  const s1 = (await asUser(DOK_A1, () =>
    one("select public.simpan_hasil_audit_klinis($1, $2::jsonb, 'Catatan klinis rahasia Pasien A1', true) r", [
      a1,
      JSON.stringify({
        diagnosis_sesuai_tindakan: true,
        consent_tindakan_berisiko: true,
        rencana_disetujui_pasien: true,
        dokumentasi_lengkap: true,
      }),
    ]),
  )).r;
  assert.equal(s1.skor, 100);
  assert.equal(s1.status, "selesai");

  // Audit 2: 3/4 true (consent = false) -> skor 75
  const s2 = (await asUser(DOK_A1, () =>
    one("select public.simpan_hasil_audit_klinis($1, $2::jsonb, 'Perlu lengkapi consent tertulis', true) r", [
      a2,
      JSON.stringify({
        diagnosis_sesuai_tindakan: true,
        consent_tindakan_berisiko: false,
        rencana_disetujui_pasien: true,
        dokumentasi_lengkap: true,
      }),
    ]),
  )).r;
  assert.equal(s2.skor, 75);
  assert.equal(s2.status, "selesai");

  // DOK_B1 (klinik lain) ditolak menyimpan audit milik Klinik A
  await rejects(
    asUser(DOK_B1, () =>
      one("select public.simpan_hasil_audit_klinis($1, $2::jsonb, 'Coba lintas klinik', false)", [
        a1,
        JSON.stringify({
          diagnosis_sesuai_tindakan: false,
          consent_tindakan_berisiko: false,
          rencana_disetujui_pasien: false,
          dokumentasi_lengkap: false,
        }),
      ]),
    ),
    /tidak ditemukan/i,
  );

  // Admin Klinik A memanggil ringkasan_audit_klinis_admin(6):
  //   jumlah_sampel = 5, jumlah_selesai = 2, rata_rata_skor = (100+75)/2 = 87.50
  //   kepatuhan: diagnosis 100%, consent 50%, rencana 100%, dokumentasi 100%
  const ring = (await asUser(ADMIN_A, () => one("select public.ringkasan_audit_klinis_admin(6) r"))).r;
  assert.equal(ring.bulanan.length, 1);
  const b0 = ring.bulanan[0];
  assert.equal(b0.period_month, BULAN_INI);
  assert.equal(b0.jumlah_sampel, 5);
  assert.equal(b0.jumlah_selesai, 2);
  assert.equal(n(b0.rata_rata_skor), 87.5);
  assert.equal(n(b0.kepatuhan_diagnosis_pct), 100);
  assert.equal(n(b0.kepatuhan_consent_pct), 50);
  assert.equal(n(b0.kepatuhan_rencana_pct), 100);
  assert.equal(n(b0.kepatuhan_dokumentasi_pct), 100);

  // Pastikan 100% bebas PHI & bebas catatan klinis
  const txt = JSON.stringify(ring);
  assert.ok(!txt.includes("Pasien Rahasia"));
  assert.ok(!txt.includes("RM-KV4"));
  assert.ok(!txt.includes("Catatan klinis rahasia"));
  assert.ok(!txt.includes("visit_id"));
  assert.ok(!txt.includes("patient_id"));

  // Admin Klinik B melihat agregat Klinik B sendiri (5 sampel, 0 selesai)
  const ringB = (await asUser(ADMIN_B, () => one("select public.ringkasan_audit_klinis_admin(6) r"))).r;
  assert.equal(ringB.bulanan.length, 1);
  assert.equal(ringB.bulanan[0].jumlah_sampel, 5);
  assert.equal(ringB.bulanan[0].jumlah_selesai, 0);
  assert.equal(ringB.bulanan[0].rata_rata_skor, null);

  // Cek audit_logs tercatat tanpa PHI
  const logs = await rows(
    "select action, new_value from public.audit_logs where clinic_id = $1 and action in ('CLINICAL_AUDIT_GENERATED', 'CLINICAL_AUDIT_COMPLETED')",
    [A],
  );
  assert.equal(logs.length, 3);
  assert.ok(!JSON.stringify(logs).includes("Catatan klinis rahasia"));
});
