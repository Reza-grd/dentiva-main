/**
 * Uji KV1 · Keuangan v2 (payment_receipts, cashier_shifts, report_ar_aging)
 * pada skema produksi ASLI (PGlite).
 *   npm run db:kv1
 *
 * Mencakup semua skenario wajib:
 *  1. Uang tunai dengan kembalian (jumlah_bayar > total_bayar) hanya mencatat total_bayar.
 *  2. Diskon 100% (total_bayar = 0) tidak membuat baris receipt Rp 0.
 *  3. DP lalu pelunasan (partial -> paid) menghasilkan 2 penerimaan terpisah.
 *  4. Update non-nominal (wa_sent = true) pada baris paid menghasilkan delta = 0 (tidak ada baris baru).
 *  5. Pembatalan / koreksi penurunan nominal pada baris partial menghasilkan source = 'koreksi'
 *     dengan amount_idr < 0 + baris audit_logs risk_level = 'MEDIUM'.
 *  6. Backfill idempoten (WHERE NOT EXISTS) untuk payments lama 'paid' dan 'partial'.
 *  7. buka_kasir & tutup_kasir: expected_cash_idr (opening + cash receipts),
 *     expected_non_tunai_per_metode (5 metode non-tunai), selisih tanpa catatan ditolak,
 *     selisih dengan catatan sukses, terkunci setelah ditutup, koreksi hanya admin + audit HIGH,
 *     anti hitung ganda dengan alokasi termin K3.
 *  8. report_ar_aging: bucket 0-30, 31-60, 61-90, >90 dari payments (pending/partial) +
 *     termin cicilan K3 aktif jatuh tempo, collection ratio, admin tanpa PHI, resepsionis dapat daftar.
 *  9. RLS lintas klinik & peran (dokter/anon ditolak, klien tidak bisa tulis langsung).
 */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDb } from "./schema.mjs";
import { bantu } from "./bantu.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const KV1_SQL = readFileSync(
  join(HERE, "..", "..", "migrations", "20261221090000_kv1_kasir_piutang.sql"),
  "utf8"
);

const A = "a1000000-0000-4000-8000-000000000001";
const B = "a1000000-0000-4000-8000-000000000002";
const ADMIN_A = "a1000000-0000-4000-8000-0000000000a1";
const DOK_A = "a1000000-0000-4000-8000-0000000000d1";
const RESEP_A = "a1000000-0000-4000-8000-0000000000c1";
const ADMIN_B = "a1000000-0000-4000-8000-0000000000b1";
const RESEP_B = "a1000000-0000-4000-8000-0000000000c2";
const PA = "a1000000-0000-4000-8000-0000000000e1";
const PB = "a1000000-0000-4000-8000-0000000000e2";
// Klinik C (KC) hanya untuk uji "transaksi klinik lain tidak masuk" di tes tutup kasir, agar data itu tidak
// mencemari angka Klinik B pada tes report_ar_aging (tanggal shift = kemarin, ikut periode berjalan).
const KC = "a1000000-0000-4000-8000-0000000000f7";
const RESEP_KC = "a1000000-0000-4000-8000-0000000000f8";
const PKC = "a1000000-0000-4000-8000-0000000000f9";

let db;
const { asUser, rows, one, rejects, siapkanKlinik } = bantu(() => db);
const n = (x) => Number(x);
let invSeq = 0;

async function buatPayment({
  clinicId = A,
  patientId = PA,
  totalBayar,
  jumlahBayar,
  biayaTambahan = 0,
  metode = "cash",
  status = "paid",
  tanggal = "2026-11-15T04:00:00Z", // 2026-11-15 11:00 WIB
  createdAt = null,
  processedBy = RESEP_A,
}) {
  return one(
    `insert into public.payments
      (patient_id, invoice_number, tanggal_pembayaran, created_at, total_treatment, biaya_tambahan, diskon,
       total_bayar, jumlah_bayar, metode_pembayaran, status_pembayaran, processed_by, clinic_id)
     values ($1, $2, $3::timestamptz, $4::timestamptz, $5, $6, 0, $7, $8, $9, $10, $11, $12)
     returning *`,
    [
      patientId,
      `INV-KV1-${++invSeq}`,
      tanggal,
      createdAt || tanggal,
      totalBayar - biayaTambahan,
      biayaTambahan,
      totalBayar,
      jumlahBayar,
      metode,
      status,
      processedBy,
      clinicId,
    ]
  );
}

before(async () => {
  db = await buildDb();
  await siapkanKlinik(
    { [A]: "Klinik KV1 A", [B]: "Klinik KV1 B", [KC]: "Klinik KV1 C" },
    {
      [ADMIN_A]: ["admin", A, "Admin A"],
      [DOK_A]: ["dokter", A, "drg. A"],
      [RESEP_A]: ["resepsionis", A, "Kasir A"],
      [ADMIN_B]: ["admin", B, "Admin B"],
      [RESEP_B]: ["resepsionis", B, "Kasir B"],
      [RESEP_KC]: ["resepsionis", KC, "Kasir C"],
    }
  );
  await db.exec(`
    insert into public.patients (id, no_rm, nama_lengkap, no_wa, clinic_id) values
      ('${PA}', 'RM-KV1-A1', 'Siti Rahasia', '628111111111', '${A}'),
      ('${PB}', 'RM-KV1-B1', 'Budi Klinik B', '628222222222', '${B}'),
      ('${PKC}', 'RM-KV1-C1', 'Citra Klinik C', '628333333333', '${KC}')
  `);
});

test("tunai dengan kembalian hanya mencatat total_bayar; diskon 100% tidak mencatat Rp 0; update wa_sent tidak menambah baris", async () => {
  // 1. Bayar tunai 500.000 untuk tagihan 350.000 (kembalian 150.000) -> receipt harus 350.000
  const pKembalian = await buatPayment({
    totalBayar: 350000,
    jumlahBayar: 500000,
    metode: "cash",
    status: "paid",
    tanggal: "2026-11-10T03:00:00Z",
  });
  const r1 = await rows("select * from public.payment_receipts where payment_id = $1", [pKembalian.id]);
  assert.equal(r1.length, 1);
  assert.equal(n(r1[0].amount_idr), 350000);
  assert.equal(r1[0].source, "kasir");
  assert.equal(r1[0].metode_pembayaran, "cash");

  // 2. Update wa_sent = true pada baris paid (delta = 0) -> tetap 1 baris
  await db.query("update public.payments set wa_sent = true where id = $1", [pKembalian.id]);
  const r1AfterWa = await rows("select * from public.payment_receipts where payment_id = $1", [pKembalian.id]);
  assert.equal(r1AfterWa.length, 1, "update wa_sent tidak boleh menambah baris receipt");

  // 3. Diskon 100% (total_bayar = 0, jumlah_bayar = 0, paid) -> 0 baris receipt
  const pGratis = await buatPayment({
    totalBayar: 0,
    jumlahBayar: 0,
    metode: "cash",
    status: "paid",
    tanggal: "2026-11-10T04:00:00Z",
  });
  const rGratis = await rows("select * from public.payment_receipts where payment_id = $1", [pGratis.id]);
  assert.equal(rGratis.length, 0);
});

test("DP lalu pelunasan menghasilkan 2 penerimaan; pembatalan/koreksi partial membuat koreksi negatif + audit_logs MEDIUM", async () => {
  // DP 300.000 transfer, lalu pelunasan 700.000 qris
  const pDp = await buatPayment({
    totalBayar: 1000000,
    jumlahBayar: 300000,
    metode: "transfer",
    status: "partial",
    tanggal: "2026-11-11T03:00:00Z",
  });
  await db.query(
    `update public.payments
     set jumlah_bayar = 1000000, metode_pembayaran = 'qris', status_pembayaran = 'paid',
         tanggal_pembayaran = '2026-11-12T04:00:00Z'
     where id = $1`,
    [pDp.id]
  );
  const rDp = await rows(
    "select * from public.payment_receipts where payment_id = $1 order by created_at asc, id asc",
    [pDp.id]
  );
  assert.equal(rDp.length, 2);
  assert.equal(n(rDp[0].amount_idr), 300000);
  assert.equal(rDp[0].metode_pembayaran, "transfer");
  assert.equal(n(rDp[1].amount_idr), 700000);
  assert.equal(rDp[1].metode_pembayaran, "qris");

  // Koreksi penurunan nominal pada partial (500.000 -> 200.000 => delta -300.000)
  const pKor = await buatPayment({
    totalBayar: 1000000,
    jumlahBayar: 500000,
    metode: "debit",
    status: "partial",
    tanggal: "2026-11-12T05:00:00Z",
  });
  await db.query("update public.payments set jumlah_bayar = 200000 where id = $1", [pKor.id]);
  // Lalu dibatalkan (200.000 -> 0 => delta -200.000)
  await db.query("update public.payments set status_pembayaran = 'cancelled' where id = $1", [pKor.id]);

  const rKor = await rows(
    "select * from public.payment_receipts where payment_id = $1 order by created_at asc, id asc",
    [pKor.id]
  );
  assert.equal(rKor.length, 3);
  assert.equal(rKor[0].source, "kasir");
  assert.equal(n(rKor[0].amount_idr), 500000);
  assert.equal(rKor[1].source, "koreksi");
  assert.equal(n(rKor[1].amount_idr), -300000);
  assert.equal(rKor[2].source, "koreksi");
  assert.equal(n(rKor[2].amount_idr), -200000);

  // Total neto penerimaan untuk pKor = 500.000 - 300.000 - 200.000 = 0
  const sumKor = await one("select sum(amount_idr) s from public.payment_receipts where payment_id = $1", [pKor.id]);
  assert.equal(n(sumKor.s), 0);

  // Pastikan 2 audit_logs dengan risk_level = 'MEDIUM' tercipta
  const logs = await rows(
    `select action, risk_level, new_value from public.audit_logs
     where clinic_id = $1 and action in ('PAYMENT_AMOUNT_CORRECTION', 'PAYMENT_CANCELLED_CORRECTION')
     order by "timestamp" asc`,
    [A]
  );
  assert.equal(logs.length, 2);
  assert.equal(logs[0].action, "PAYMENT_AMOUNT_CORRECTION");
  assert.equal(logs[0].risk_level, "MEDIUM");
  assert.equal(n(logs[0].new_value.delta_idr), -300000);
  assert.equal(logs[1].action, "PAYMENT_CANCELLED_CORRECTION");
  assert.equal(logs[1].risk_level, "MEDIUM");
  assert.equal(n(logs[1].new_value.delta_idr), -200000);
});

test("backfill idempoten: database lama dengan payments paid & partial hanya ter-backfill satu kali", async () => {
  // Bangun DB sebelum KV1, masukkan payments lama, lalu jalankan migrasi KV1 dua kali
  const dbOld = await buildDb({ upTo: "20261220090000" });
  const h = bantu(() => dbOld);
  await h.siapkanKlinik({ [A]: "Klinik Backfill" }, { [RESEP_A]: ["resepsionis", A, "Kasir BF"] });
  await dbOld.exec(`insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values ('${PA}', 'RM-BF-1', 'Pasien BF', '${A}')`);

  await dbOld.query(
    `insert into public.payments (patient_id, invoice_number, tanggal_pembayaran, total_treatment, total_bayar, jumlah_bayar, metode_pembayaran, status_pembayaran, processed_by, clinic_id)
     values
       ($1, 'INV-OLD-1', '2026-11-01T03:00:00Z', 400000, 400000, 500000, 'cash', 'paid', $2, $3),
       ($1, 'INV-OLD-2', '2026-11-02T03:00:00Z', 600000, 600000, 250000, 'insurance', 'partial', null, $3),
       ($1, 'INV-OLD-3', '2026-11-03T03:00:00Z', 300000, 300000, 0, 'cash', 'pending', $2, $3)`,
    [PA, RESEP_A, A]
  );

  // Jalankan KV1 pertama kali
  await dbOld.exec(KV1_SQL);
  const after1 = await h.rows("select amount_idr, metode_pembayaran, received_by from public.payment_receipts order by amount_idr desc");
  assert.equal(after1.length, 2);
  assert.equal(n(after1[0].amount_idr), 400000); // bukan 500.000
  assert.equal(after1[0].metode_pembayaran, "cash");
  assert.equal(n(after1[1].amount_idr), 250000);
  assert.equal(after1[1].metode_pembayaran, "insurance");
  assert.equal(after1[1].received_by, null);

  // Jalankan KV1 kedua kali (idempoten) -> jumlah baris tetap 2
  await dbOld.exec(KV1_SQL);
  const after2 = await h.rows("select * from public.payment_receipts");
  assert.equal(after2.length, 2, "backfill harus idempoten");
});

test("buka_kasir & tutup_kasir: expected cash + 5 metode non-tunai, anti hitung ganda K3, selisih wajib catatan, koreksi hanya admin", async () => {
  // Tanggal shift uji: 2026-11-20 (WIB)
  // Modal awal: 200.000
  // Gunakan tanggal kemarin (WIB) agar cocok dengan aturan batas buka_kasir (hari ini / kemarin WIB).
  const { tgl_kemarin: tglShift } = await one(
    "select ((now() at time zone 'Asia/Jakarta')::date - 1)::text as tgl_kemarin"
  );

  // Tanggal terlalu lama harus ditolak
  await rejects(
    asUser(RESEP_A, () => one("select public.buka_kasir(100000, '2026-01-01'::date)")),
    /hari ini atau kemarin/
  );

  // Transaksi pada tglShift:
  //   - cash: 300.000 (termasuk biaya_tambahan 100.000 yang dialokasikan ke termin K3 -> tidak boleh dihitung 2x!)
  //   - transfer: 400.000
  //   - qris: 150.000
  //   - debit: 250.000
  //   - credit: 500.000
  //   - insurance: 600.000
  // Ekspektasi:
  //   expected_cash_idr = 200.000 + 300.000 = 500.000
  //   expected_non_tunai_per_metode = { transfer: 400000, qris: 150000, debit: 250000, credit: 500000, insurance: 600000 }
  const shift = await asUser(RESEP_A, () =>
    one("select public.buka_kasir(200000, $1::date, 'Shift pagi') r", [tglShift]).then((x) => x.r)
  );
  assert.equal(shift.status, "buka");
  assert.equal(n(shift.opening_cash_idr), 200000);

  // Tidak boleh buka shift kedua di hari sama saat masih buka
  await rejects(
    asUser(RESEP_A, () => one("select public.buka_kasir(100000, $1::date)", [tglShift])),
    /Sudah ada shift kasir yang terbuka/
  );

  // Buat paket K3 + termin dan alokasikan sebagian biaya_tambahan dari pembayaran cash hari itu
  const pCash = await buatPayment({
    totalBayar: 300000,
    jumlahBayar: 300000,
    biayaTambahan: 100000,
    metode: "cash",
    status: "paid",
    tanggal: `${tglShift}T03:00:00Z`, // 10:00 WIB
  });
  const kase = await asUser(DOK_A, () =>
    one(
      `insert into public.treatment_plan_cases (clinic_id, patient_id, doctor_id, title, status, total_estimated_idr, payment_scheme)
       values ($1, $2, $3, 'Paket Behel Uji', 'disetujui', 1000000, 'cicilan') returning id`,
      [A, PA, DOK_A]
    )
  );
  const inst = await asUser(DOK_A, () =>
    one(
      `insert into public.treatment_plan_installments (clinic_id, case_id, installment_no, label, amount_due_idr, due_date)
       values ($1, $2, 1, 'DP Behel', 100000, $3::date) returning id`,
      [A, kase.id, tglShift]
    )
  );
  await asUser(RESEP_A, () =>
    one("select public.bayar_cicilan_rencana($1, $2, 100000)", [inst.id, pCash.id])
  );

  // 5 metode non-tunai pada tanggal yang sama
  await buatPayment({ totalBayar: 400000, jumlahBayar: 400000, metode: "transfer", tanggal: `${tglShift}T04:00:00Z` });
  await buatPayment({ totalBayar: 150000, jumlahBayar: 150000, metode: "qris", tanggal: `${tglShift}T05:00:00Z` });
  await buatPayment({ totalBayar: 250000, jumlahBayar: 250000, metode: "debit", tanggal: `${tglShift}T06:00:00Z` });
  await buatPayment({ totalBayar: 500000, jumlahBayar: 500000, metode: "credit", tanggal: `${tglShift}T07:00:00Z` });
  await buatPayment({ totalBayar: 600000, jumlahBayar: 600000, metode: "insurance", tanggal: `${tglShift}T08:00:00Z` });

  // Transaksi klinik lain (C) pada tanggal yang sama tidak boleh masuk ke Klinik A
  await buatPayment({
    clinicId: KC,
    patientId: PKC,
    totalBayar: 999000,
    jumlahBayar: 999000,
    metode: "cash",
    tanggal: `${tglShift}T04:00:00Z`,
    processedBy: RESEP_KC,
  });

  // Tutup kasir dengan selisih (480.000 vs 500.000) TANPA catatan -> ditolak
  await rejects(
    asUser(RESEP_A, () => one("select public.tutup_kasir(480000, null, $1)", [shift.id])),
    /Catatan wajib diisi/
  );

  // Tutup kasir dengan catatan -> sukses
  const closed = await asUser(RESEP_A, () =>
    one("select public.tutup_kasir(480000, 'Kurang Rp20.000 uang receh', $1) r", [shift.id]).then((x) => x.r)
  );
  assert.equal(closed.status, "ditutup");
  assert.equal(n(closed.cash_receipts_idr), 300000, "alokasi termin K3 tidak boleh dihitung ganda");
  assert.equal(n(closed.expected_cash_idr), 500000);
  assert.equal(n(closed.actual_cash_idr), 480000);
  assert.equal(n(closed.variance_idr), -20000);
  assert.equal(n(closed.expected_non_tunai_per_metode.transfer), 400000);
  assert.equal(n(closed.expected_non_tunai_per_metode.qris), 150000);
  assert.equal(n(closed.expected_non_tunai_per_metode.debit), 250000);
  assert.equal(n(closed.expected_non_tunai_per_metode.credit), 500000);
  assert.equal(n(closed.expected_non_tunai_per_metode.insurance), 600000);

  // Shift sudah ditutup tidak bisa ditutup ulang
  await rejects(
    asUser(RESEP_A, () => one("select public.tutup_kasir(500000, 'Coba lagi', $1)", [shift.id])),
    /sudah ditutup/
  );

  // Resepsionis tidak boleh koreksi shift tertutup
  await rejects(
    asUser(RESEP_A, () => one("select public.koreksi_shift_kasir($1, 500000, 'Ketemu receh')", [shift.id])),
    /Hanya admin/
  );

  // Admin boleh koreksi shift tertutup + tercatat di audit_logs HIGH
  const corrected = await asUser(ADMIN_A, () =>
    one("select public.koreksi_shift_kasir($1, 500000, 'Uang receh ditemukan di amplop') r", [shift.id]).then((x) => x.r)
  );
  assert.equal(n(corrected.actual_cash_idr), 500000);
  assert.equal(n(corrected.variance_idr), 0);
  const korLog = await one(
    "select risk_level from public.audit_logs where clinic_id = $1 and action = 'CASHIER_SHIFT_CORRECTED'",
    [A]
  );
  assert.equal(korLog.risk_level, "HIGH");
});

test("report_ar_aging: bucket 0-30, 31-60, 61-90, >90 (payments + cicilan K3), collection ratio, anti-PHI admin", async () => {
  // Gunakan Klinik B agar angka bersih dan mudah dihitung manual!
  // Tanggal as_of = 2026-12-31
  // Piutang Klinik B:
  //  1) Tagihan pending 2026-12-20 (umur 11 hari -> 0-30): total 500.000, bayar 0 -> sisa 500.000
  //  2) Tagihan partial 2026-11-15 (umur 46 hari -> 31-60): total 1.000.000, bayar 400.000 -> sisa 600.000
  //  3) Tagihan pending 2026-10-15 (umur 77 hari -> 61-90): total 800.000, bayar 0 -> sisa 800.000
  //  4) Termin cicilan K3 jatuh tempo 2026-09-01 (umur 121 hari -> >90): due 1.200.000, paid 0 -> sisa 1.200.000
  //  5) Tagihan lunas Desember 2026-12-10: total 1.500.000, bayar 1.500.000 -> sisa 0
  //
  // Ekspektasi pada 2026-12-31:
  //  - total_piutang_tagihan_idr = 500.000 + 600.000 + 800.000 = 1.900.000
  //  - total_piutang_cicilan_idr = 1.200.000
  //  - total_piutang_idr         = 3.100.000 (4 item)
  //  - buckets: 0-30 = 500.000 (1), 31-60 = 600.000 (1), 61-90 = 800.000 (1), >90 = 1.200.000 (1)
  //  - Collection ratio Des 2026: tagihan Des = 500.000 + 1.500.000 = 2.000.000;
  //    uang masuk Des = 1.500.000 -> ratio = 75.00%
  await buatPayment({
    clinicId: B,
    patientId: PB,
    totalBayar: 500000,
    jumlahBayar: 0,
    status: "pending",
    tanggal: "2026-12-20T04:00:00Z",
    processedBy: RESEP_B,
  });
  await buatPayment({
    clinicId: B,
    patientId: PB,
    totalBayar: 1000000,
    jumlahBayar: 400000,
    status: "partial",
    tanggal: "2026-11-15T04:00:00Z",
    processedBy: RESEP_B,
  });
  await buatPayment({
    clinicId: B,
    patientId: PB,
    totalBayar: 800000,
    jumlahBayar: 0,
    status: "pending",
    tanggal: "2026-10-15T04:00:00Z",
    processedBy: RESEP_B,
  });
  await buatPayment({
    clinicId: B,
    patientId: PB,
    totalBayar: 1500000,
    jumlahBayar: 1500000,
    status: "paid",
    tanggal: "2026-12-10T04:00:00Z",
    processedBy: RESEP_B,
  });

  // Paket K3 & termin jatuh tempo >90 hari di Klinik B
  const caseB = await one(
    `insert into public.treatment_plan_cases (clinic_id, patient_id, title, status, total_estimated_idr, payment_scheme)
     values ($1, $2, 'Paket Implan B', 'berjalan', 2400000, 'cicilan') returning id`,
    [B, PB]
  );
  await db.query(
    `insert into public.treatment_plan_installments (clinic_id, case_id, installment_no, label, amount_due_idr, due_date)
     values ($1, $2, 1, 'Termin 1', 1200000, '2026-09-01')`,
    [B, caseB.id]
  );

  // 1. Admin Klinik B: dapat agregat akurat, daftar_piutang kosong (tanpa PHI)
  const arAdmin = await asUser(ADMIN_B, () =>
    one("select public.report_ar_aging('2026-12-31'::date) r").then((x) => x.r)
  );
  assert.equal(arAdmin.as_of, "2026-12-31");
  assert.equal(n(arAdmin.ringkasan.total_piutang_tagihan_idr), 1900000);
  assert.equal(n(arAdmin.ringkasan.total_piutang_cicilan_idr), 1200000);
  assert.equal(n(arAdmin.ringkasan.total_piutang_idr), 3100000);
  assert.equal(arAdmin.ringkasan.jumlah_item, 4);
  assert.equal(n(arAdmin.ringkasan.total_tagihan_periode_idr), 2000000);
  assert.equal(n(arAdmin.ringkasan.total_uang_masuk_periode_idr), 1500000);
  assert.equal(n(arAdmin.ringkasan.collection_ratio_persen), 75);

  assert.equal(n(arAdmin.buckets["0-30"].total_idr), 500000);
  assert.equal(n(arAdmin.buckets["31-60"].total_idr), 600000);
  assert.equal(n(arAdmin.buckets["61-90"].total_idr), 800000);
  assert.equal(n(arAdmin.buckets[">90"].total_idr), 1200000);

  assert.equal(arAdmin.daftar_piutang.length, 0, "admin tidak boleh menerima daftar pasien / PHI");
  assert.equal(JSON.stringify(arAdmin).includes("Budi Klinik B"), false);
  assert.equal(JSON.stringify(arAdmin).includes("RM-KV1-B1"), false);

  // 2. Resepsionis Klinik B: menerima daftar_piutang 4 item untuk penagihan
  const arResep = await asUser(RESEP_B, () =>
    one("select public.report_ar_aging('2026-12-31'::date) r").then((x) => x.r)
  );
  assert.equal(arResep.daftar_piutang.length, 4);
  assert.equal(arResep.daftar_piutang[0].bucket, ">90");
  assert.equal(arResep.daftar_piutang[0].nama_pasien, "Budi Klinik B");
});

test("RLS lintas klinik & penolakan peran/tulis langsung", async () => {
  // Dokter tidak boleh baca payment_receipts, cashier_shifts, atau panggil RPC KV1
  const prDok = await asUser(DOK_A, () => rows("select id from public.payment_receipts"));
  assert.equal(prDok.length, 0);
  const csDok = await asUser(DOK_A, () => rows("select id from public.cashier_shifts"));
  assert.equal(csDok.length, 0);
  await rejects(asUser(DOK_A, () => one("select public.buka_kasir(0)")), /Hanya admin atau resepsionis/);
  await rejects(asUser(DOK_A, () => one("select public.report_ar_aging('2026-12-31'::date)")), /Hanya admin atau resepsionis/);

  // Admin Klinik A hanya melihat payment_receipts dan cashier_shifts milik Klinik A
  const prA = await asUser(ADMIN_A, () => rows("select distinct clinic_id from public.payment_receipts"));
  assert.deepEqual(prA.map((r) => r.clinic_id), [A]);
  const csA = await asUser(ADMIN_A, () => rows("select distinct clinic_id from public.cashier_shifts"));
  assert.deepEqual(csA.map((r) => r.clinic_id), [A]);

  // Klien (admin/resepsionis) tidak boleh INSERT langsung ke payment_receipts atau cashier_shifts
  await rejects(
    asUser(ADMIN_A, () =>
      db.query(
        `insert into public.cashier_shifts (clinic_id, shift_date, opening_cash_idr) values ($1, '2026-11-25', 0)`,
        [A]
      )
    ),
    /permission denied/i
  );

  // Anon ditolak pada RPC
  await rejects(
    (async () => {
      await db.exec("set role anon");
      try {
        await one("select public.report_ar_aging('2026-12-31'::date)");
      } finally {
        await db.exec("reset role");
      }
    })(),
    /permission denied/i
  );
});

test("F4 · hapus tagihan berpenerimaan ditolak dengan pesan Indonesia; hapus klinik sintetis tetap berhasil", async () => {
  const C = "a1000000-0000-4000-8000-000000000003";
  await db.query("insert into public.clinics (id, name, slug) values ($1, 'Klinik Sintetis Hapus', 'klinik-sintetis-hapus')", [C]);

  const payC = await buatPayment({
    clinicId: C,
    patientId: null,
    totalBayar: 400000,
    jumlahBayar: 200000,
    metode: "cash",
    status: "partial",
    tanggal: "2026-11-26T04:00:00Z",
    processedBy: null,
  });

  // 1. Hapus satu tagihan yang sudah punya penerimaan -> DITOLAK dengan pesan Indonesia
  await rejects(
    db.query("delete from public.payments where id = $1", [payC.id]),
    /Tagihan sudah menerima pembayaran; batalkan \(status cancelled\) agar tercatat sebagai koreksi\./
  );

  // 2. Cleanup klinik sintetis tetap berhasil (receipts -> payments -> clinics)
  await db.query("delete from public.payment_receipts where clinic_id = $1", [C]);
  await db.query("delete from public.payments where clinic_id = $1", [C]);
  await db.query("delete from public.clinics where id = $1", [C]);
  const sisaKlinik = await rows("select id from public.clinics where id = $1", [C]);
  const sisaReceipt = await rows("select id from public.payment_receipts where clinic_id = $1", [C]);
  assert.equal(sisaKlinik.length, 0);
  assert.equal(sisaReceipt.length, 0);
});

test("F1 · umur piutang memakai tanggal terbit tagihan (created_at), tidak tereset saat cicilan ditambah", async () => {
  // Klinik baru F1 agar perhitungan bucket terisolasi bersih
  const F1C = "f1000000-0000-4000-8000-000000000011";
  const F1A = "f1000000-0000-4000-8000-0000000000a1";
  const F1P = "f1000000-0000-4000-8000-0000000000e1";
  await siapkanKlinik(
    { [F1C]: "Klinik F1 Aging" },
    { [F1A]: ["admin", F1C, "Admin F1"] }
  );
  await db.query(
    "insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values ($1, 'RM-F1', 'Pasien F1', $2)",
    [F1P, F1C]
  );

  // Tagihan dibuat 40 hari lalu (2026-11-21 WIB vs as_of 2026-12-31 -> umur 40 hari -> bucket 31-60)
  const pOld = await buatPayment({
    clinicId: F1C,
    patientId: F1P,
    totalBayar: 1000000,
    jumlahBayar: 300000,
    metode: "cash",
    status: "partial",
    tanggal: "2026-11-21T04:00:00Z",
    createdAt: "2026-11-21T04:00:00Z",
    processedBy: F1A,
  });

  // Hari ini (2026-12-31) ditambah pembayaran Rp200.000 (menjadi 500.000, masih partial)
  // dan tanggal_pembayaran ditimpa seperti yang dilakukan save_visit_payment.
  await db.query(
    `update public.payments
     set jumlah_bayar = 500000, tanggal_pembayaran = '2026-12-31T05:00:00Z'::timestamptz, status_pembayaran = 'partial'
     where id = $1`,
    [pOld.id]
  );

  const ar = await asUser(F1A, () =>
    one("select public.report_ar_aging('2026-12-31'::date) r").then((x) => x.r)
  );
  assert.equal(n(ar.ringkasan.total_piutang_idr), 500000);
  assert.equal(n(ar.buckets["0-30"].total_idr), 0, "tagihan lama tidak boleh pindah ke 0-30 saat dicicil ulang");
  assert.equal(n(ar.buckets["31-60"].total_idr), 500000, "tagihan berumur 40 hari wajib tetap di bucket 31-60");
  assert.equal(ar.buckets["31-60"].jumlah, 1);
});

test("F2 · tagihan pending berisi termin Rp1.500.000 tidak dihitung ganda di report_ar_aging", async () => {
  const F2C = "f2000000-0000-4000-8000-000000000012";
  const F2R = "f2000000-0000-4000-8000-0000000000b2";
  const F2D = "f2000000-0000-4000-8000-0000000000d2";
  const F2P = "f2000000-0000-4000-8000-0000000000e2";
  await siapkanKlinik(
    { [F2C]: "Klinik F2 Klaim" },
    {
      [F2R]: ["resepsionis", F2C, "Kasir F2"],
      [F2D]: ["dokter", F2C, "Dokter F2"],
    }
  );
  await db.query(
    "insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values ($1, 'RM-F2', 'Pasien F2', $2)",
    [F2P, F2C]
  );

  // 1. Buat rencana perawatan + termin Rp1.500.000 yang jatuh tempo
  const kase = await asUser(F2D, () =>
    one(
      `insert into public.treatment_plan_cases (clinic_id, patient_id, doctor_id, title, status, total_estimated_idr, payment_scheme)
       values ($1, $2, $3, 'Paket Ortho F2', 'berjalan', 3000000, 'cicilan') returning id`,
      [F2C, F2P, F2D]
    )
  );
  const inst = await asUser(F2D, () =>
    one(
      `insert into public.treatment_plan_installments (clinic_id, case_id, installment_no, label, amount_due_idr, due_date)
       values ($1, $2, 1, 'Termin 1', 1500000, '2026-12-10') returning id`,
      [F2C, kase.id]
    )
  );

  // Sebelum ditagihkan di kasir: piutang = 1.500.000 (cicilan)
  const arAwal = await asUser(F2R, () =>
    one("select public.report_ar_aging('2026-12-20'::date) r").then((x) => x.r)
  );
  assert.equal(n(arAwal.ringkasan.total_piutang_idr), 1500000);
  assert.equal(n(arAwal.ringkasan.total_piutang_cicilan_idr), 1500000);
  assert.equal(n(arAwal.ringkasan.total_piutang_tagihan_idr), 0);

  // 2. Kasir membuat tagihan pending Rp1.500.000 berisi termin tsb + memanggil klaim_termin_tagihan
  const payPending = await buatPayment({
    clinicId: F2C,
    patientId: F2P,
    totalBayar: 1500000,
    jumlahBayar: 0,
    biayaTambahan: 1500000,
    metode: "cash",
    status: "pending",
    tanggal: "2026-12-15T04:00:00Z",
    createdAt: "2026-12-15T04:00:00Z",
    processedBy: F2R,
  });

  // Dokter tidak boleh memanggil klaim_termin_tagihan
  await rejects(
    asUser(F2D, () => one("select public.klaim_termin_tagihan($1, $2, 1500000)", [payPending.id, inst.id])),
    /Hanya resepsionis/
  );

  const claimRes = await asUser(F2R, () =>
    one("select public.klaim_termin_tagihan($1, $2, 1500000) r", [payPending.id, inst.id]).then((x) => x.r)
  );
  assert.equal(claimRes.status, "aktif");
  assert.equal(n(claimRes.amount_idr), 1500000);

  // Validasi: klaim melebihi sisa termin ditolak; tagihan pasien lain ditolak
  await rejects(
    asUser(F2R, () => one("select public.klaim_termin_tagihan($1, $2, 1600000)", [payPending.id, inst.id])),
    /melebihi/
  );
  const F2Q = "f2000000-0000-4000-8000-0000000000e9";
  await db.query(
    "insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values ($1, 'RM-F2B', 'Pasien F2 Lain', $2)",
    [F2Q, F2C]
  );
  const payLain = await buatPayment({
    clinicId: F2C, patientId: F2Q, totalBayar: 500000, jumlahBayar: 0, status: "pending",
    tanggal: "2026-12-15T05:00:00Z", processedBy: F2R,
  });
  await rejects(
    asUser(F2R, () => one("select public.klaim_termin_tagihan($1, $2, 100000)", [payLain.id, inst.id])),
    /bukan milik pasien/
  );
  await db.query("update public.payments set status_pembayaran = 'cancelled' where id = $1", [payLain.id]);

  // Total piutang TIDAK boleh menjadi Rp3.000.000, tetap Rp1.500.000!
  const arSetelahKlaim = await asUser(F2R, () =>
    one("select public.report_ar_aging('2026-12-20'::date) r").then((x) => x.r)
  );
  assert.equal(n(arSetelahKlaim.ringkasan.total_piutang_idr), 1500000, "tidak boleh dihitung ganda menjadi 3.000.000");
  assert.equal(n(arSetelahKlaim.ringkasan.total_piutang_tagihan_idr), 1500000);
  assert.equal(n(arSetelahKlaim.ringkasan.total_piutang_cicilan_idr), 0);

  // 3. Jika tagihan pending dibatalkan -> klaim otomatis terhapus & piutang kembali Rp1.500.000 di cicilan
  await db.query("update public.payments set status_pembayaran = 'cancelled' where id = $1", [payPending.id]);
  const sisaKlaim = await rows("select id from public.payment_installment_claims where payment_id = $1", [payPending.id]);
  assert.equal(sisaKlaim.length, 0);
  const arBatal = await asUser(F2R, () =>
    one("select public.report_ar_aging('2026-12-20'::date) r").then((x) => x.r)
  );
  assert.equal(n(arBatal.ringkasan.total_piutang_idr), 1500000);
  assert.equal(n(arBatal.ringkasan.total_piutang_cicilan_idr), 1500000);
  assert.equal(n(arBatal.ringkasan.total_piutang_tagihan_idr), 0);
});

test("F3 · shift kedua di hari yang sama hanya menghitung penerimaan dalam jendela shift (tidak menghitung ulang shift pagi)", async () => {
  const F3C = "a1000000-0000-4000-8000-000000000013";
  const F3R = "a1000000-0000-4000-8000-0000000000b3";
  const F3P = "a1000000-0000-4000-8000-0000000000e3";
  await siapkanKlinik(
    { [F3C]: "Klinik F3 Multi Shift" },
    { [F3R]: ["resepsionis", F3C, "Kasir F3"] }
  );
  await db.query(
    "insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values ($1, 'RM-F3', 'Pasien F3', $2)",
    [F3P, F3C]
  );

  // Gunakan hari ini (WIB) agar window_end = now() berjalan alami untuk dua shift berurutan
  const { hari_ini: hariIni, t_pagi: tPagi } = await one(
    `select
       (now() at time zone 'Asia/Jakarta')::date::text as hari_ini,
       (now() - interval '2 seconds')::text as t_pagi`
  );

  // Shift pagi: modal 100.000 + tunai masuk 200.000 -> expected 300.000
  const shiftPagi = await asUser(F3R, () =>
    one("select public.buka_kasir(100000, $1::date, 'Shift pagi') r", [hariIni]).then((x) => x.r)
  );
  await buatPayment({
    clinicId: F3C,
    patientId: F3P,
    totalBayar: 200000,
    jumlahBayar: 200000,
    metode: "cash",
    status: "paid",
    tanggal: tPagi,
    createdAt: tPagi,
    processedBy: F3R,
  });
  const tutupPagi = await asUser(F3R, () =>
    one("select public.tutup_kasir(300000, null, $1) r", [shiftPagi.id]).then((x) => x.r)
  );
  assert.equal(n(tutupPagi.cash_receipts_idr), 200000);
  assert.equal(n(tutupPagi.expected_cash_idr), 300000);
  assert.ok(tutupPagi.window_start, "window_start wajib tersimpan");
  assert.ok(tutupPagi.window_end, "window_end wajib tersimpan");

  // Shift sore di hari yang sama: modal 150.000 + tunai masuk 300.000 (tercatat setelah tutupPagi.closed_at)
  const shiftSore = await asUser(F3R, () =>
    one("select public.buka_kasir(150000, $1::date, 'Shift sore') r", [hariIni]).then((x) => x.r)
  );
  // Pastikan timestamp penerimaan shift sore berada setelah closed_at shift pagi dan <= now() saat tutup shift sore
  await new Promise((r) => setTimeout(r, 30));
  const { t_sore: tSore } = await one("select now()::text as t_sore");
  await buatPayment({
    clinicId: F3C,
    patientId: F3P,
    totalBayar: 300000,
    jumlahBayar: 300000,
    metode: "cash",
    status: "paid",
    tanggal: tSore,
    createdAt: tSore,
    processedBy: F3R,
  });
  await new Promise((r) => setTimeout(r, 30));
  const tutupSore = await asUser(F3R, () =>
    one("select public.tutup_kasir(450000, null, $1) r", [shiftSore.id]).then((x) => x.r)
  );
  assert.equal(n(tutupSore.cash_receipts_idr), 300000, "shift sore hanya menghitung Rp300.000, bukan Rp500.000");
  assert.equal(n(tutupSore.expected_cash_idr), 450000, "expected sore = modal 150.000 + tunai 300.000 = 450.000");
  assert.equal(n(tutupSore.variance_idr), 0);
  assert.equal(tutupSore.window_start, tutupPagi.closed_at, "window_start shift sore harus sama dengan closed_at shift pagi");
});

test("T1 · received_at penerimaan memakai waktu nyata now(), bukan tanggal_pembayaran mundur 2 hari", async () => {
  const T1C = "d1000000-0000-4000-8000-000000000111";
  const T1R = "d1000000-0000-4000-8000-0000000001b1";
  const T1P = "d1000000-0000-4000-8000-0000000001e1";
  await siapkanKlinik({ [T1C]: "Klinik T1 Realtime" }, { [T1R]: ["resepsionis", T1C, "Kasir T1"] });
  await db.query("insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values ($1, 'RM-T1', 'Pasien T1', $2)", [T1P, T1C]);

  const { hari_ini: hariIni } = await one("select (now() at time zone 'Asia/Jakarta')::date::text as hari_ini");

  // Buat tagihan partial awal sebelum shift 1 ditutup
  const payT1 = await buatPayment({
    clinicId: T1C,
    patientId: T1P,
    totalBayar: 300000,
    jumlahBayar: 100000,
    metode: "cash",
    status: "partial",
    tanggal: new Date(Date.now() - 3000).toISOString(),
    processedBy: T1R,
  });

  // Shift 1 dibuka dan ditutup pada jam X (cash 100.000)
  const s1 = await asUser(T1R, () => one("select public.buka_kasir(0, $1::date, 'Shift 1') r", [hariIni]).then((x) => x.r));
  const tutup1 = await asUser(T1R, () => one("select public.tutup_kasir(100000, null, $1) r", [s1.id]).then((x) => x.r));
  const jamX = new Date(tutup1.closed_at).getTime();

  // Tunggu sebentar, lalu perbarui tagihan dengan tanggal_pembayaran mundur 2 hari dan uang bertambah Rp100.000
  await new Promise((r) => setTimeout(r, 40));
  await db.query(
    `update public.payments
     set jumlah_bayar = 200000,
         tanggal_pembayaran = now() - interval '2 days',
         status_pembayaran = 'partial'
     where id = $1`,
    [payT1.id]
  );

  // Pastikan receipt tambahan punya received_at >= jam X (waktu nyata, tidak mundur 2 hari)
  const recBaru = await one(
    "select amount_idr, received_at from public.payment_receipts where payment_id = $1 order by created_at desc limit 1",
    [payT1.id]
  );
  assert.equal(n(recBaru.amount_idr), 100000);
  assert.ok(new Date(recBaru.received_at).getTime() >= jamX, "received_at baru wajib >= jam X (waktu nyata)");

  // Buka & tutup shift 2 -> Rp100.000 harus terhitung di shift 2!
  const s2 = await asUser(T1R, () => one("select public.buka_kasir(50000, $1::date, 'Shift 2') r", [hariIni]).then((x) => x.r));
  await new Promise((r) => setTimeout(r, 30));
  const tutup2 = await asUser(T1R, () => one("select public.tutup_kasir(150000, null, $1) r", [s2.id]).then((x) => x.r));
  assert.equal(n(tutup2.cash_receipts_idr), 100000, "penerimaan Rp100.000 wajib terhitung di shift berikutnya");
  assert.equal(n(tutup2.expected_cash_idr), 150000);
});

test("T2 · klaim termin tetap bertahan saat tagihan paid tanpa alokasi K3, dan terhapus setelah alokasi K3", async () => {
  const T2C = "d2000000-0000-4000-8000-000000000112";
  const T2R = "d2000000-0000-4000-8000-0000000001b2";
  const T2D = "d2000000-0000-4000-8000-0000000001d2";
  const T2P = "d2000000-0000-4000-8000-0000000001e2";
  await siapkanKlinik(
    { [T2C]: "Klinik T2 Klaim Paid" },
    { [T2R]: ["resepsionis", T2C, "Kasir T2"], [T2D]: ["dokter", T2C, "Dokter T2"] }
  );
  await db.query("insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values ($1, 'RM-T2', 'Pasien T2', $2)", [T2P, T2C]);

  const kase = await asUser(T2D, () =>
    one(
      `insert into public.treatment_plan_cases (clinic_id, patient_id, doctor_id, title, status, total_estimated_idr, payment_scheme)
       values ($1, $2, $3, 'Paket T2', 'berjalan', 3000000, 'cicilan') returning id`,
      [T2C, T2P, T2D]
    )
  );
  const inst = await asUser(T2D, () =>
    one(
      `insert into public.treatment_plan_installments (clinic_id, case_id, installment_no, label, amount_due_idr, due_date)
       values ($1, $2, 1, 'Termin 1 T2', 1500000, '2026-12-10') returning id`,
      [T2C, kase.id]
    )
  );

  // 1. Tagihan pending berisi termin Rp1.500.000 + klaim aktif
  const payT2 = await buatPayment({
    clinicId: T2C,
    patientId: T2P,
    totalBayar: 1500000,
    jumlahBayar: 0,
    biayaTambahan: 1500000,
    metode: "cash",
    status: "pending",
    tanggal: "2026-12-15T04:00:00Z",
    createdAt: "2026-12-15T04:00:00Z",
    processedBy: T2R,
  });
  await asUser(T2R, () => one("select public.klaim_termin_tagihan($1, $2, 1500000)", [payT2.id, inst.id]));

  // 2. Tagihan berubah menjadi paid TANPA alokasi K3 (simulasi alokasi tertunda/gagal)
  await db.query("update public.payments set jumlah_bayar = 1500000, status_pembayaran = 'paid' where id = $1", [payT2.id]);

  // Klaim wajib tetap ada dan termin TIDAK boleh muncul kembali di piutang
  const klaimSaatPaid = await rows("select id from public.payment_installment_claims where payment_id = $1", [payT2.id]);
  assert.equal(klaimSaatPaid.length, 1, "klaim tidak boleh terhapus saat paid sebelum alokasi K3");
  const arPaidBelumAlokasi = await asUser(T2R, () =>
    one("select public.report_ar_aging('2026-12-20'::date) r").then((x) => x.r)
  );
  assert.equal(n(arPaidBelumAlokasi.ringkasan.total_piutang_idr), 0, "termin yang sudah dibayar di tagihan paid tidak boleh muncul di piutang");

  // 3. Setelah alokasi K3 (bayar_cicilan_rencana) sukses -> klaim otomatis terhapus & termin lunas
  await asUser(T2R, () => one("select public.bayar_cicilan_rencana($1, $2, 1500000)", [inst.id, payT2.id]));
  const klaimPascaAlokasi = await rows("select id from public.payment_installment_claims where payment_id = $1", [payT2.id]);
  assert.equal(klaimPascaAlokasi.length, 0, "klaim wajib otomatis terhapus setelah alokasi K3");
  const instFinal = await one("select status, amount_paid_idr from public.treatment_plan_installments where id = $1", [inst.id]);
  assert.equal(instFinal.status, "lunas");
  assert.equal(n(instFinal.amount_paid_idr), 1500000);
});
