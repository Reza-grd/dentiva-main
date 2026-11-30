/**
 * Uji KV3 · Laba Rugi Klinik (P&L) & KPI Kesehatan Klinik pada skema produksi ASLI (PGlite).
 *   node --test supabase/tests/agent/kv3-laba-rugi-kpi.test.mjs
 *
 * Hitungan manual skenario utama Klinik A (bulan berjalan WIB):
 *   Pendapatan:
 *     - V1: lunas Rp 100.000.000 (snapshot bahan Rp 6.500.000, overhead_allocated Rp 4.000.000 diabaikan)
 *     - V2: tagihan pending Rp 5.000.000 (uang masuk 0, piutang 0-30 hari = Rp 5.000.000)
 *     → uang_masuk_idr = 100.000.000, total_tagihan_idr = 105.000.000, selisih = 5.000.000
 *   HPP:
 *     - Bahan (snapshot > 0): Rp 6.500.000 (basis_bahan = 'snapshot_tindakan')
 *       Expense 'Bahan & Alat Habis Pakai' Rp 9.000.000 → memo.pembelian_stok_bahan_idr = 9.000.000 (BUKAN OPEX)
 *     - Lab Gigi (expense 'Lab Gigi'): Rp 8.000.000 (BUKAN OPEX)
 *       Order lab tanpa expense_id Rp 1.500.000 → memo.order_lab_belum_dicatat_idr = 1.500.000
 *     → total_hpp_idr = 14.500.000
 *   Laba Kotor:
 *     → 100.000.000 − 14.500.000 = 85.500.000 (85,50%)
 *   SDM (payroll disetujui/dibayar):
 *     - Dokter (fee_saja 24% bruto atas 100 jt): jasa_medis_dokter_idr = 24.000.000
 *     - Tim (gaji pokok 12.000.000 + bonus manual 2.000.000): gaji_tim_idr = 12.000.000, bonus_penyesuaian_idr = 2.000.000
 *     → total_sdm_idr = 38.000.000 (basis_sdm = 'payroll_disetujui', is_estimasi = false)
 *     - Expense 'Gaji' (penggajian Rp 38.000.000 + manual Rp 2.000.000 = Rp 40.000.000) → memo.pengeluaran_gaji_idr = 40.000.000 (BUKAN OPEX)
 *   Operasional:
 *     - Sewa Tempat Rp 10.000.000 + Listrik & Air Rp 5.000.000 = Rp 15.000.000
 *     - overhead_costs Rp 20.000.000 & material_purchases Rp 7.000.000 → TIDAK masuk P&L
 *   Laba Bersih Owner:
 *     → 85.500.000 − 38.000.000 − 15.000.000 = 32.500.000 (margin bersih 32,50%)
 *   7 KPI (default ambang):
 *     1. collection_ratio       = 100 / 105 = 95,24% (target >= 98%, kuning 93-97,99%) → kuning
 *     2. rasio_bahan            = 6,5 / 100 =  6,50% (target <=  8%)                   → hijau
 *     3. rasio_lab              =   8 / 100 =  8,00% (target <= 10%)                   → hijau
 *     4. rasio_sdm              =  38 / 100 = 38,00% (target <= 45%)                   → hijau
 *     5. rasio_overhead         = 67,5/ 100 = 67,50% (target <= 65%, kuning 65,01-75%) → kuning
 *     6. case_acceptance        =   4 /   5 = 80,00% (2 draft diabaikan, target >=80%) → hijau
 *     7. komposisi_aging_lancar =   5 /   5 =100,00% (target >= 75%)                   → hijau
 */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { buildDb } from "./schema.mjs";
import { bantu } from "./bantu.mjs";

const A = "a3000000-0000-4000-8000-000000000001";
const B = "a3000000-0000-4000-8000-000000000002";
const ADMIN_A = "a3000000-0000-4000-8000-0000000000a1";
const ADMIN_B = "a3000000-0000-4000-8000-0000000000b1";
const DOK_A = "a3000000-0000-4000-8000-0000000000d1";
const DOK_B = "a3000000-0000-4000-8000-0000000000d2";
const RESEP_A = "a3000000-0000-4000-8000-0000000000c1";
const PA1 = "a3000000-0000-4000-8000-000000000101";
const PB1 = "a3000000-0000-4000-8000-000000000102";
const PROF_DOK_A = "a3000000-0000-4000-8000-000000000201";
const PROF_TIM_A = "a3000000-0000-4000-8000-000000000202";

let db, START_BULAN, HARI_INI, RUN_A;
const { asUser, one, rejects, siapkanKlinik } = bantu(() => db);
const n = (x) => Number(x);

before(async () => {
  db = await buildDb();
  await siapkanKlinik(
    { [A]: "Klinik KV3 A", [B]: "Klinik KV3 B" },
    {
      [ADMIN_A]: ["admin", A, "Admin KV3 A"],
      [ADMIN_B]: ["admin", B, "Admin KV3 B"],
      [DOK_A]: ["dokter", A, "drg. Sinta"],
      [DOK_B]: ["dokter", B, "drg. Klinik B"],
      [RESEP_A]: ["resepsionis", A, "Lina"],
    },
  );
  HARI_INI = (await one("select (now() at time zone 'Asia/Jakarta')::date::text d")).d;
  START_BULAN = (await one("select date_trunc('month', now() at time zone 'Asia/Jakarta')::date::text p")).p;

  await db.exec(`
    insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values
      ('${PA1}', 'RM-KV3-A1', 'Pasien Rahasia A', '${A}'),
      ('${PB1}', 'RM-KV3-B1', 'Pasien Rahasia B', '${B}');
  `);

  const tA = (await one(
    `insert into public.treatments (kode_treatment, nama_treatment, kategori, harga_dasar, clinic_id)
     values ('KV3-T1', 'Perawatan Estetika', 'Estetika', 100000000, $1) returning id`,
    [A],
  )).id;

  // Profil kompensasi Klinik A: Dokter 24% bruto (fee_saja), Tim gaji pokok Rp 12.000.000
  await asUser(ADMIN_A, async () => {
    await db.query(
      `insert into public.staff_compensation_profiles (id, clinic_id, user_id, full_name, staff_category, compensation_scheme,
         base_salary_idr, fixed_allowance_idr, modal_deduction_mode, default_fee_type, default_fee_value) values
         ($1, $3, $4, 'drg. Sinta', 'dokter', 'fee_saja', 0, 0, 'bruto', 'persen_net', 24),
         ($2, $3, $5, 'Lina', 'resepsionis', 'gaji_saja', 12000000, 0, 'bruto', 'persen_net', 0)`,
      [PROF_DOK_A, PROF_TIM_A, A, DOK_A, RESEP_A],
    );
  });

  // V1 Klinik A: lunas Rp 100.000.000 + snapshot bahan Rp 6.500.000 (overhead_allocated Rp 4.000.000 harus diabaikan)
  const v1 = (await one(
    `insert into public.visits (patient_id, visit_number, tanggal_kunjungan, status, dokter_id, clinic_id)
     values ($1, 1, $2, 'scheduled', $3, $4) returning id`,
    [PA1, HARI_INI, DOK_A, A],
  )).id;
  const vt1 = (await one(
    `insert into public.visit_treatments (visit_id, treatment_id, quantity, harga_satuan, subtotal, clinic_id)
     values ($1, $2, 1, 100000000, 100000000, $3) returning id`,
    [v1, tA, A],
  )).id;
  await db.query("delete from public.treatment_cost_snapshot where visit_treatment_id = $1", [vt1]);
  await db.query(
    `insert into public.treatment_cost_snapshot (visit_treatment_id, tier_saat_itu, bobot_saat_itu,
       overhead_per_unit_bobot, overhead_allocated, total_biaya_bahan, harga_jual_saat_itu)
     values ($1, 'berat', 3, 1000000, 4000000, 6500000, 100000000)`,
    [vt1],
  );
  await db.query("update public.visits set status = 'completed' where id = $1", [v1]);
  await db.query(
    `insert into public.payments (visit_id, patient_id, invoice_number, tanggal_pembayaran, total_treatment, biaya_tambahan, diskon,
       total_bayar, jumlah_bayar, metode_pembayaran, status_pembayaran, processed_by, clinic_id)
     values ($1, $2, 'INV-KV3-1', now(), 100000000, 0, 0, 100000000, 100000000, 'transfer', 'paid', $3, $4)`,
    [v1, PA1, RESEP_A, A],
  );

  // V2 Klinik A: tagihan pending Rp 5.000.000 (uang masuk 0, piutang 0-30 hari)
  const v2 = (await one(
    `insert into public.visits (patient_id, visit_number, tanggal_kunjungan, status, dokter_id, clinic_id)
     values ($1, 2, $2, 'completed', $3, $4) returning id`,
    [PA1, HARI_INI, DOK_A, A],
  )).id;
  await db.query(
    `insert into public.payments (visit_id, patient_id, invoice_number, tanggal_pembayaran, total_treatment, biaya_tambahan, diskon,
       total_bayar, jumlah_bayar, metode_pembayaran, status_pembayaran, processed_by, clinic_id)
     values ($1, $2, 'INV-KV3-2', now(), 5000000, 0, 0, 5000000, 0, 'cash', 'pending', $3, $4)`,
    [v2, PA1, RESEP_A, A],
  );

  // Pengeluaran Klinik A: bahan (memo), lab gigi (HPP), operasional (Sewa + Listrik)
  await db.query(
    `insert into public.expenses (clinic_id, tanggal_expense, kategori, deskripsi, jumlah, sumber) values
       ($1, $2, 'Bahan & Alat Habis Pakai', 'Beli komposit stok', 9000000, 'manual'),
       ($1, $2, 'Lab Gigi', 'Bayar lab crown', 8000000, 'lab_gigi'),
       ($1, $2, 'Sewa Tempat', 'Sewa ruko bulanan', 10000000, 'manual'),
       ($1, $2, 'Listrik & Air', 'Tagihan PLN & PDAM', 5000000, 'manual')`,
    [A, HARI_INI],
  );

  // Order lab belum dicatat ke expenses (Rp 1.500.000 → memo)
  await db.query(
    `insert into public.dental_lab_orders (clinic_id, patient_id, visit_id, prosthesis_type, tooth_numbers, lab_cost_idr)
     values ($1, $2, $3, 'crown', '{11}', 1500000)`,
    [A, PA1, v1],
  );

  // Overhead bulanan & material_purchases (TIDAK boleh masuk beban P&L)
  await db.query(
    `insert into public.overhead_costs (clinic_id, nama_biaya, kategori, jumlah_bulanan, aktif)
     values ($1, 'Overhead Simulasi', 'Operasional', 20000000, true)`,
    [A],
  );
  const bhn = (await one(
    `insert into public.master_bahan (clinic_id, kode_bahan, nama_bahan, satuan_dasar, stok_saat_ini, harga_rata2)
     values ($1, 'BHN-KV3', 'Komposit Uji', 'pcs', 10, 700000) returning id`,
    [A],
  )).id;
  await db.query(
    `insert into public.material_purchases (clinic_id, material_id, tanggal, jumlah_beli, jumlah_dasar, harga_satuan_beli)
     values ($1, $2, $3, 10, 10, 700000)`,
    [A, bhn, HARI_INI],
  );

  // Paket perawatan K3 untuk case_acceptance: 4 diterima (disetujui/berjalan/selesai), 1 batal, 2 draft (diabaikan) → 4/5 = 80%
  await asUser(DOK_A, async () => {
    for (const [idx, st] of [
      [1, "disetujui"],
      [2, "berjalan"],
      [3, "selesai"],
      [4, "disetujui"],
      [5, "batal"],
      [6, "draft"],
      [7, "draft"],
    ]) {
      await db.query(
        `insert into public.treatment_plan_cases (clinic_id, patient_id, doctor_id, title, category, status, total_estimated_idr)
         values ($1, $2, $3, $4, 'estetika', $5, 5000000)`,
        [A, PA1, DOK_A, `Paket Uji ${idx}`, st],
      );
    }
  });

  // Hitung draft payroll Klinik A (+ bonus manual Rp 2.000.000 untuk Lina → total draft Rp 38.000.000)
  await asUser(ADMIN_A, async () => {
    const r = (await one("select public.hitung_payroll_periode($1) r", [START_BULAN])).r;
    RUN_A = r.payroll_run_id;
    await db.query(
      "update public.payroll_items set manual_bonus_idr = 2000000 where payroll_run_id = $1 and staff_profile_id = $2",
      [RUN_A, PROF_TIM_A],
    );
  });

  // Siapkan Klinik B: tanpa snapshot bahan, tanpa payroll, hanya expense bahan (5 jt) & expense Gaji (12 jt) & kas 30 jt
  const vB = (await one(
    `insert into public.visits (patient_id, visit_number, tanggal_kunjungan, status, dokter_id, clinic_id)
     values ($1, 1, $2, 'completed', $3, $4) returning id`,
    [PB1, HARI_INI, DOK_B, B],
  )).id;
  await db.query(
    `insert into public.payments (visit_id, patient_id, invoice_number, tanggal_pembayaran, total_treatment, biaya_tambahan, diskon,
       total_bayar, jumlah_bayar, metode_pembayaran, status_pembayaran, clinic_id)
     values ($1, $2, 'INV-KV3-B1', now(), 30000000, 0, 0, 30000000, 30000000, 'cash', 'paid', $3)`,
    [vB, PB1, B],
  );
  await db.query(
    `insert into public.expenses (clinic_id, tanggal_expense, kategori, deskripsi, jumlah, sumber) values
       ($1, $2, 'Bahan & Alat Habis Pakai', 'Stok bahan klinik B', 5000000, 'manual'),
       ($1, $2, 'Gaji', 'Gaji manual klinik B', 12000000, 'manual'),
       ($1, $2, 'Sewa Tempat', 'Sewa klinik B', 4000000, 'manual')`,
    [B, HARI_INI],
  );
});

test("akses & validasi: hanya admin, isolasi klinik, bebas PHI & istilah teknis", async () => {
  await assert.rejects(db.exec("set role anon; select public.report_pnl();"));
  await db.exec("reset role");
  for (const uid of [DOK_A, RESEP_A]) {
    await rejects(asUser(uid, () => one("select public.report_pnl()")), /Hanya admin/);
    await rejects(asUser(uid, () => one("select public.report_kpi()")), /Hanya admin/);
    await rejects(asUser(uid, () => one("select public.simpan_ambang_kpi()")), /Hanya admin/);
  }
  await asUser(ADMIN_A, async () => {
    await rejects(one("select public.report_pnl('2026-12-31', '2026-12-01')"), /Tanggal mulai/);
    await rejects(one("select public.report_kpi('2026-12-31', '2026-12-01')"), /Tanggal mulai/);
    await rejects(one("select public.simpan_ambang_kpi(105, 8, 10, 45, 65, 80, 75)"), /0 sampai 100/);
  });
});

test("SSOT SDM Kondisi C (estimasi draft): sebelum payroll disetujui & expense Gaji = 0", async () => {
  const pnl = (await asUser(ADMIN_A, () => one("select public.report_pnl($1, $2) r", [START_BULAN, HARI_INI]))).r;
  assert.equal(pnl.sdm.basis_sdm, "estimasi_payroll_draft");
  assert.equal(pnl.sdm.is_estimasi, true);
  assert.equal(n(pnl.sdm.jasa_medis_dokter_idr), 24000000);
  assert.equal(n(pnl.sdm.gaji_tim_idr), 12000000);
  assert.equal(n(pnl.sdm.bonus_penyesuaian_idr), 2000000);
  assert.equal(n(pnl.sdm.total_sdm_idr), 38000000);
  assert.ok(pnl.catatan_basis.some((c) => /perkiraan dari draf penggajian/i.test(c)));
});

test("SSOT Bahan (pengeluaran_stok) & SDM (pengeluaran_gaji) di Klinik B + piutang nol = 100% hijau", async () => {
  const pnlB = (await asUser(ADMIN_B, () => one("select public.report_pnl($1, $2) r", [START_BULAN, HARI_INI]))).r;
  // Uang masuk 30 jt − bahan 5 jt = laba kotor 25 jt − SDM 12 jt − sewa 4 jt = laba bersih 9 jt
  assert.equal(n(pnlB.pendapatan.uang_masuk_idr), 30000000);
  assert.equal(pnlB.hpp.basis_bahan, "pengeluaran_stok");
  assert.equal(n(pnlB.hpp.bahan_idr), 5000000);
  assert.equal(n(pnlB.memo.pembelian_stok_bahan_idr), 0);
  assert.equal(pnlB.sdm.basis_sdm, "pengeluaran_gaji");
  assert.equal(pnlB.sdm.is_estimasi, false);
  assert.equal(n(pnlB.sdm.total_sdm_idr), 12000000);
  assert.equal(n(pnlB.operasional.total_operasional_idr), 4000000);
  assert.equal(n(pnlB.laba_bersih_owner_idr), 9000000);

  const kpiB = (await asUser(ADMIN_B, () => one("select public.report_kpi($1, $2) r", [START_BULAN, HARI_INI]))).r;
  const aging = kpiB.indikator.find((x) => x.kode === "komposisi_aging_lancar");
  assert.equal(n(aging.nilai_persen), 100);
  assert.equal(aging.status_lampu, "hijau");
});

test("SSOT Penuh Klinik A: payroll dibayar + expense Gaji manual + bahan snapshot + lab + anti hitung ganda", async () => {
  // Finalisasi & bayar payroll Klinik A (otomatis catat expense 'Gaji' sumber 'penggajian' Rp 38 jt)
  // + tambah expense 'Gaji' sumber 'manual' Rp 2 jt → keduanya HARUS dikeluarkan dari OPEX & masuk memo Rp 40 jt!
  await asUser(ADMIN_A, () => one("select public.finalisasi_payroll($1, true)", [RUN_A]));
  await db.query(
    `insert into public.expenses (clinic_id, tanggal_expense, kategori, deskripsi, jumlah, sumber)
     values ($1, $2, 'Gaji', 'THR tambahan manual', 2000000, 'manual')`,
    [A, HARI_INI],
  );

  const pnl = (await asUser(ADMIN_A, () => one("select public.report_pnl($1, $2) r", [START_BULAN, HARI_INI]))).r;
  assert.equal(n(pnl.pendapatan.uang_masuk_idr), 100000000);
  assert.equal(n(pnl.pendapatan.total_tagihan_idr), 105000000);
  assert.equal(n(pnl.pendapatan.selisih_tagihan_vs_kas_idr), 5000000);

  assert.equal(pnl.hpp.basis_bahan, "snapshot_tindakan");
  assert.equal(n(pnl.hpp.bahan_idr), 6500000);
  assert.equal(n(pnl.hpp.lab_gigi_idr), 8000000);
  assert.equal(n(pnl.hpp.total_hpp_idr), 14500000);
  assert.equal(n(pnl.laba_kotor_idr), 85500000);
  assert.equal(n(pnl.laba_kotor_persen), 85.5);

  assert.equal(pnl.sdm.basis_sdm, "payroll_disetujui");
  assert.equal(pnl.sdm.is_estimasi, false);
  assert.equal(n(pnl.sdm.jasa_medis_dokter_idr), 24000000);
  assert.equal(n(pnl.sdm.gaji_tim_idr), 12000000);
  assert.equal(n(pnl.sdm.bonus_penyesuaian_idr), 2000000);
  assert.equal(n(pnl.sdm.total_sdm_idr), 38000000);

  assert.equal(n(pnl.operasional.total_operasional_idr), 15000000);
  assert.deepEqual(
    pnl.operasional.per_kategori.map((k) => [k.kategori, n(k.jumlah_idr)]),
    [
      ["Sewa Tempat", 10000000],
      ["Listrik & Air", 5000000],
    ],
  );

  assert.equal(n(pnl.laba_bersih_owner_idr), 32500000);
  assert.equal(n(pnl.margin_bersih_persen), 32.5);

  assert.equal(n(pnl.memo.pembelian_stok_bahan_idr), 9000000);
  assert.equal(n(pnl.memo.pengeluaran_gaji_idr), 40000000);
  assert.equal(n(pnl.memo.order_lab_belum_dicatat_idr), 1500000);

  // Pastikan bebas PHI dan bebas istilah teknis pada catatan_basis
  const jsonText = JSON.stringify(pnl);
  assert.ok(!jsonText.includes("Pasien Rahasia"));
  assert.ok(!jsonText.includes("RM-KV3"));
  const catatanText = pnl.catatan_basis.join(" ");
  assert.ok(!/(payment_receipts|treatment_cost_snapshot|payroll_runs|\bOPEX\b|\bCOGS\b|cash-basis|accrual|\bSQL\b)/i.test(catatanText), catatanText);
});

test("7 KPI kesehatan klinik & simpan_ambang_kpi mengubah warna lampu + audit log", async () => {
  const kpi1 = (await asUser(ADMIN_A, () => one("select public.report_kpi($1, $2) r", [START_BULAN, HARI_INI]))).r;
  const byKode = Object.fromEntries(kpi1.indikator.map((x) => [x.kode, x]));

  assert.equal(n(byKode.collection_ratio.nilai_persen), 95.24);
  assert.equal(byKode.collection_ratio.status_lampu, "kuning");
  assert.equal(n(byKode.rasio_bahan.nilai_persen), 6.5);
  assert.equal(byKode.rasio_bahan.status_lampu, "hijau");
  assert.equal(n(byKode.rasio_lab.nilai_persen), 8);
  assert.equal(byKode.rasio_lab.status_lampu, "hijau");
  assert.equal(n(byKode.rasio_sdm.nilai_persen), 38);
  assert.equal(byKode.rasio_sdm.status_lampu, "hijau");
  assert.equal(n(byKode.rasio_overhead.nilai_persen), 67.5);
  assert.equal(byKode.rasio_overhead.status_lampu, "kuning");
  assert.equal(n(byKode.case_acceptance.nilai_persen), 80);
  assert.equal(byKode.case_acceptance.status_lampu, "hijau");
  assert.equal(n(byKode.komposisi_aging_lancar.nilai_persen), 100);
  assert.equal(byKode.komposisi_aging_lancar.status_lampu, "hijau");

  // Sesuaikan ambang KPI: collection_ratio_min = 90%, overhead_max = 70% → keduanya menjadi hijau
  await asUser(ADMIN_A, () =>
    one("select public.simpan_ambang_kpi(90, 8, 10, 45, 70, 80, 75)"),
  );
  const kpi2 = (await asUser(ADMIN_A, () => one("select public.report_kpi($1, $2) r", [START_BULAN, HARI_INI]))).r;
  const byKode2 = Object.fromEntries(kpi2.indikator.map((x) => [x.kode, x]));
  assert.equal(byKode2.collection_ratio.status_lampu, "hijau");
  assert.equal(byKode2.rasio_overhead.status_lampu, "hijau");

  // Isolasi ambang: Klinik B tetap memakai default (98% & 65%)
  const kpiB = (await asUser(ADMIN_B, () => one("select public.report_kpi($1, $2) r", [START_BULAN, HARI_INI]))).r;
  assert.equal(n(kpiB.ambang.collection_ratio_min_pct), 98);
  assert.equal(n(kpiB.ambang.overhead_ratio_max_pct), 65);

  const log = await one("select count(*)::int c from public.audit_logs where clinic_id = $1 and action = 'KPI_THRESHOLDS_UPDATED'", [A]);
  assert.equal(log.c, 1);
});

test("regresi SEDANG-1: beban jauh melebihi uang masuk (>10.000%) tidak memicu overflow numerik", async () => {
  // Klinik C: uang masuk hanya Rp 100.000, beban sewa Rp 20.000.000 → margin -19.900%, overhead 20.000%
  const C = "a3000000-0000-4000-8000-000000000003";
  const ADMIN_C = "a3000000-0000-4000-8000-0000000000c9";
  const DOK_C = "a3000000-0000-4000-8000-0000000000d9";
  const PC1 = "a3000000-0000-4000-8000-000000000109";
  await siapkanKlinik({ [C]: "Klinik KV3 C" }, { [ADMIN_C]: ["admin", C, "Admin C"], [DOK_C]: ["dokter", C, "drg. C"] });
  await db.query("insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values ($1, 'RM-KV3-C1', 'Pasien C', $2)", [PC1, C]);
  const vC = (await one(
    "insert into public.visits (patient_id, visit_number, tanggal_kunjungan, status, dokter_id, clinic_id) values ($1, 1, $2, 'completed', $3, $4) returning id",
    [PC1, HARI_INI, DOK_C, C],
  )).id;
  await db.query(
    `insert into public.payments (visit_id, patient_id, invoice_number, tanggal_pembayaran, total_treatment, biaya_tambahan, diskon,
       total_bayar, jumlah_bayar, metode_pembayaran, status_pembayaran, clinic_id)
     values ($1, $2, 'INV-KV3-C1', now(), 100000, 0, 0, 100000, 100000, 'cash', 'paid', $3)`,
    [vC, PC1, C],
  );
  await db.query(
    "insert into public.expenses (clinic_id, tanggal_expense, kategori, deskripsi, jumlah, sumber) values ($1, $2, 'Sewa Tempat', 'Sewa awal bulan', 20000000, 'manual')",
    [C, HARI_INI],
  );

  const pnlC = (await asUser(ADMIN_C, () => one("select public.report_pnl($1, $2) r", [START_BULAN, HARI_INI]))).r;
  assert.equal(n(pnlC.margin_bersih_persen), -19900);

  const kpiC = (await asUser(ADMIN_C, () => one("select public.report_kpi($1, $2) r", [START_BULAN, HARI_INI]))).r;
  const over = kpiC.indikator.find((x) => x.kode === "rasio_overhead");
  assert.equal(n(over.nilai_persen), 20000);
  assert.equal(over.status_lampu, "merah");
});
