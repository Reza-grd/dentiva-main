/**
 * Uji KV0 · Keuangan v2 (RPC report_profitability_summary) pada skema produksi ASLI (PGlite).
 *   npm run db:kv0
 *
 * Hitungan manual skenario Klinik A (periode 2026-11-01 s/d 2026-11-30):
 *  - Kunjungan 1 (2026-11-10, completed):
 *      Scaling (qty 1): jual 500.000, bahan 50.000, overhead 100.000 -> modal 150.000, margin 350.000
 *      Tambal  (qty 2): jual 800.000, bahan 120.000, overhead 80.000 -> modal 200.000, margin 600.000
 *  - Kunjungan 2 (2026-11-20, completed):
 *      Scaling (qty 1): jual 500.000, bahan 60.000, overhead 90.000 -> modal 150.000, margin 350.000
 *  - Kunjungan 3 (2026-10-15, di luar periode):
 *      Scaling (qty 1): jual 999.000 -> harus DIABAIKAN
 *  - Kunjungan 4 (2026-11-22, deleted_at terisi):
 *      Scaling (qty 1): jual 777.000 -> harus DIABAIKAN
 *  - Kunjungan 5 (2026-11-23, status = 'cancelled'):
 *      Scaling (qty 1): jual 666.000 -> harus DIABAIKAN
 *  - Kunjungan Klinik B (2026-11-15, completed):
 *      Implan  (qty 1): jual 10.000.000, bahan 2.000.000, overhead 500.000 -> terisolasi dari Klinik A
 *
 * Ekspektasi Klinik A (2026-11-01..2026-11-30):
 *  - Scaling: transaksi 2, qty 2, jual 1.000.000, bahan 110.000, overhead 190.000, modal 300.000, margin 700.000, margin% = 70.00
 *  - Tambal : transaksi 1, qty 2, jual   800.000, bahan 120.000, overhead  80.000, modal 200.000, margin 600.000, margin% = 75.00
 *  - Ringkasan: transaksi 3, qty 4, pendapatan 1.800.000, bahan 230.000, overhead 270.000, modal 500.000, margin 1.300.000
 *               margin% = round(1300000 / 1800000 * 100, 2) = 72.22
 */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { buildDb } from "./schema.mjs";
import { bantu } from "./bantu.mjs";

const A = "a0000000-0000-4000-8000-000000000001";
const B = "a0000000-0000-4000-8000-000000000002";
const ADMIN_A = "a0000000-0000-4000-8000-0000000000a1";
const DOK_A = "a0000000-0000-4000-8000-0000000000d1";
const RESEP_A = "a0000000-0000-4000-8000-0000000000c1";
const ADMIN_B = "a0000000-0000-4000-8000-0000000000b1";
const DOK_B = "a0000000-0000-4000-8000-0000000000d2";
const PA = "a0000000-0000-4000-8000-0000000000e1";
const PB = "a0000000-0000-4000-8000-0000000000e2";

let db;
const { asUser, one, rejects, siapkanKlinik } = bantu(() => db);
const n = (x) => Number(x);
let urut = 0;

async function buatKunjunganSnapshot({
  clinicId,
  patientId,
  dokterId,
  tanggal,
  status = "completed",
  deletedAt = null,
  items,
}) {
  const v = (
    await one(
      `insert into public.visits (patient_id, visit_number, tanggal_kunjungan, status, dokter_id, clinic_id)
       values ($1, $2, $3, 'scheduled', $4, $5) returning id`,
      [patientId, ++urut, tanggal, dokterId, clinicId]
    )
  ).id;

  for (const { treatmentId, qty = 1, hargaJual, bahan, overhead } of items) {
    const vt = (
      await one(
        `insert into public.visit_treatments (visit_id, treatment_id, quantity, harga_satuan, subtotal, clinic_id)
         values ($1, $2, $3, $4, $5, $6) returning id`,
        [v, treatmentId, qty, hargaJual / qty, hargaJual, clinicId]
      )
    ).id;
    await db.query("delete from public.treatment_cost_snapshot where visit_treatment_id = $1", [vt]);
    await db.query(
      `insert into public.treatment_cost_snapshot
        (visit_treatment_id, tier_saat_itu, bobot_saat_itu, overhead_per_unit_bobot, overhead_allocated, total_biaya_bahan, harga_jual_saat_itu)
       values ($1, 'sedang', 1, 1, $2, $3, $4)`,
      [vt, overhead, bahan, hargaJual]
    );
  }

  await db.query(
    `update public.visits set status = $1, deleted_at = $2 where id = $3`,
    [status, deletedAt, v]
  );
  return v;
}

before(async () => {
  db = await buildDb();
  await siapkanKlinik(
    { [A]: "Klinik KV0 A", [B]: "Klinik KV0 B" },
    {
      [ADMIN_A]: ["admin", A, "Admin A"],
      [DOK_A]: ["dokter", A, "drg. A"],
      [RESEP_A]: ["resepsionis", A, "Kasir A"],
      [ADMIN_B]: ["admin", B, "Admin B"],
      [DOK_B]: ["dokter", B, "drg. B"],
    }
  );

  await db.exec(`
    insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values
      ('${PA}', 'RM-KV0-A1', 'Pasien Rahasia Klinik A', '${A}'),
      ('${PB}', 'RM-KV0-B1', 'Pasien Rahasia Klinik B', '${B}')
  `);

  const tScaling = (
    await one(
      `insert into public.treatments (kode_treatment, nama_treatment, kategori, harga_dasar, clinic_id)
       values ('KV0-SC', 'Scaling', 'Periodonti', 500000, $1) returning id`,
      [A]
    )
  ).id;
  const tTambal = (
    await one(
      `insert into public.treatments (kode_treatment, nama_treatment, kategori, harga_dasar, clinic_id)
       values ('KV0-TB', 'Tambal Komposit', 'Konservasi', 400000, $1) returning id`,
      [A]
    )
  ).id;
  const tImplanB = (
    await one(
      `insert into public.treatments (kode_treatment, nama_treatment, kategori, harga_dasar, clinic_id)
       values ('KV0-IM', 'Implan Gigi', 'Bedah', 10000000, $1) returning id`,
      [B]
    )
  ).id;

  // Data valid Klinik A dalam periode 2026-11
  await buatKunjunganSnapshot({
    clinicId: A,
    patientId: PA,
    dokterId: DOK_A,
    tanggal: "2026-11-10",
    items: [
      { treatmentId: tScaling, qty: 1, hargaJual: 500000, bahan: 50000, overhead: 100000 },
      { treatmentId: tTambal, qty: 2, hargaJual: 800000, bahan: 120000, overhead: 80000 },
    ],
  });
  await buatKunjunganSnapshot({
    clinicId: A,
    patientId: PA,
    dokterId: DOK_A,
    tanggal: "2026-11-20",
    items: [{ treatmentId: tScaling, qty: 1, hargaJual: 500000, bahan: 60000, overhead: 90000 }],
  });

  // Data tidak masuk hitungan Klinik A (di luar periode, soft-deleted, cancelled)
  await buatKunjunganSnapshot({
    clinicId: A,
    patientId: PA,
    dokterId: DOK_A,
    tanggal: "2026-10-15",
    items: [{ treatmentId: tScaling, qty: 1, hargaJual: 999000, bahan: 10000, overhead: 10000 }],
  });
  await buatKunjunganSnapshot({
    clinicId: A,
    patientId: PA,
    dokterId: DOK_A,
    tanggal: "2026-11-22",
    deletedAt: "2026-11-22T10:00:00Z",
    items: [{ treatmentId: tScaling, qty: 1, hargaJual: 777000, bahan: 10000, overhead: 10000 }],
  });
  await buatKunjunganSnapshot({
    clinicId: A,
    patientId: PA,
    dokterId: DOK_A,
    tanggal: "2026-11-23",
    status: "cancelled",
    items: [{ treatmentId: tScaling, qty: 1, hargaJual: 666000, bahan: 10000, overhead: 10000 }],
  });

  // Data Klinik B
  await buatKunjunganSnapshot({
    clinicId: B,
    patientId: PB,
    dokterId: DOK_B,
    tanggal: "2026-11-15",
    items: [{ treatmentId: tImplanB, qty: 1, hargaJual: 10000000, bahan: 2000000, overhead: 500000 }],
  });
});

test("admin sukses membaca agregasi profitabilitas akurat tanpa PHI", async () => {
  const res = await asUser(ADMIN_A, () =>
    one("select public.report_profitability_summary('2026-11-01'::date, '2026-11-30'::date) r").then((x) => x.r)
  );

  assert.equal(res.periode.start_date, "2026-11-01");
  assert.equal(res.periode.end_date, "2026-11-30");

  // Verifikasi ringkasan
  assert.equal(res.ringkasan.total_transaksi, 3);
  assert.equal(res.ringkasan.total_kuantitas, 4);
  assert.equal(n(res.ringkasan.total_pendapatan_idr), 1800000);
  assert.equal(n(res.ringkasan.total_bahan_idr), 230000);
  assert.equal(n(res.ringkasan.total_overhead_idr), 270000);
  assert.equal(n(res.ringkasan.total_modal_idr), 500000);
  assert.equal(n(res.ringkasan.total_margin_idr), 1300000);
  assert.equal(n(res.ringkasan.margin_persen), 72.22);

  // Verifikasi urutan per_tindakan (margin terbesar dulu)
  assert.equal(res.per_tindakan.length, 2);
  const [pertama, kedua] = res.per_tindakan;
  assert.equal(pertama.nama_treatment, "Scaling");
  assert.equal(pertama.kategori, "Periodonti");
  assert.equal(pertama.jumlah_transaksi, 2);
  assert.equal(pertama.total_kuantitas, 2);
  assert.equal(n(pertama.total_harga_jual_idr), 1000000);
  assert.equal(n(pertama.total_bahan_idr), 110000);
  assert.equal(n(pertama.total_overhead_idr), 190000);
  assert.equal(n(pertama.total_modal_idr), 300000);
  assert.equal(n(pertama.total_margin_idr), 700000);
  assert.equal(n(pertama.margin_persen), 70);

  assert.equal(kedua.nama_treatment, "Tambal Komposit");
  assert.equal(kedua.jumlah_transaksi, 1);
  assert.equal(kedua.total_kuantitas, 2);
  assert.equal(n(kedua.total_harga_jual_idr), 800000);
  assert.equal(n(kedua.total_modal_idr), 200000);
  assert.equal(n(kedua.total_margin_idr), 600000);
  assert.equal(n(kedua.margin_persen), 75);

  // Pastikan tidak ada kebocoran PHI dalam JSON hasil
  const jsonTeks = JSON.stringify(res);
  assert.equal(jsonTeks.includes("Pasien Rahasia"), false);
  assert.equal(jsonTeks.includes("RM-KV0"), false);
});

test("isolasi lintas klinik: admin Klinik B hanya melihat data Klinik B", async () => {
  const resB = await asUser(ADMIN_B, () =>
    one("select public.report_profitability_summary('2026-11-01'::date, '2026-11-30'::date) r").then((x) => x.r)
  );
  assert.equal(resB.ringkasan.total_transaksi, 1);
  assert.equal(n(resB.ringkasan.total_pendapatan_idr), 10000000);
  assert.equal(n(resB.ringkasan.total_modal_idr), 2500000);
  assert.equal(n(resB.ringkasan.total_margin_idr), 7500000);
  assert.equal(n(resB.ringkasan.margin_persen), 75);
  assert.equal(resB.per_tindakan.length, 1);
  assert.equal(resB.per_tindakan[0].nama_treatment, "Implan Gigi");
});

test("dokter, resepsionis, dan anon ditolak; rentang tanggal terbalik ditolak", async () => {
  await rejects(
    asUser(DOK_A, () => one("select public.report_profitability_summary('2026-11-01'::date, '2026-11-30'::date)")),
    /Hanya admin/
  );
  await rejects(
    asUser(RESEP_A, () => one("select public.report_profitability_summary('2026-11-01'::date, '2026-11-30'::date)")),
    /Hanya admin/
  );
  await rejects(
    (async () => {
      await db.exec("set role anon");
      try {
        await one("select public.report_profitability_summary('2026-11-01'::date, '2026-11-30'::date)");
      } finally {
        await db.exec("reset role");
      }
    })(),
    /permission denied/i
  );
  await rejects(
    asUser(ADMIN_A, () => one("select public.report_profitability_summary('2026-11-30'::date, '2026-11-01'::date)")),
    /Tanggal mulai/
  );
});
