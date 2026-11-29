/**
 * Uji K5 · Fase 4 (penggajian & fee staf) pada skema produksi ASLI (PGlite).
 *   npm run db:fase4
 *
 * Skenario (bulan berjalan, WIB):
 *  V1 lunas, diskon 10%: Scaling 500.000 (bahan 50.000, overhead 100.000) + Implan 10.000.000
 *     (bahan 2.000.000, overhead 500.000); order lab 1.000.000; asisten = perawat; kasir = resepsionis.
 *  V2 lunas: Ortodonti 2.000.000 (tanpa snapshot).
 *  V3 belum lunas (diabaikan), V4 lunas bulan lalu (diabaikan).
 *  Dokter  : gaji 5.000.000 + tunjangan 500.000; default 40% (bahan+lab); kategori Ortodonti 35%;
 *            Implan (spesifik) 50% bruto.
 *            Scaling: net 450.000 − 50.000 − lab 47.619,05 = 352.380,95 × 40% = 140.952
 *            Implan : 9.000.000 × 50% = 4.500.000 ; Orto: 2.000.000 × 35% = 700.000 → fee 5.340.952
 *  Perawat : fee_saja Rp15.000/tindakan × 2 = 30.000 (gaji pokok diabaikan)
 *  Resepsionis: gaji 3.000.000 + Rp5.000/pasien × 2 = 3.010.000
 *  Manajer : gaji_saja 4.000.000                → total 17.880.952
 */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { buildDb } from "./schema.mjs";
import { bantu } from "./bantu.mjs";

const A = "f4000000-0000-4000-8000-000000000001";
const B = "f4000000-0000-4000-8000-000000000002";
const DOK = "f4000000-0000-4000-8000-0000000000d1";
const RESEP = "f4000000-0000-4000-8000-0000000000c1";
const ADMIN = "f4000000-0000-4000-8000-0000000000a1";
const ADMIN_B = "f4000000-0000-4000-8000-0000000000b1";
const P1 = "f4000000-0000-4000-8000-0000000000e1";
const PDOK = "f4000000-0000-4000-8000-000000000101";
const PPER = "f4000000-0000-4000-8000-000000000102";
const PRES = "f4000000-0000-4000-8000-000000000103";
const PMAN = "f4000000-0000-4000-8000-000000000104";

let db, PERIODE, RUN;
const { asUser, rows, one, rejects, siapkanKlinik } = bantu(() => db);
const n = (x) => Number(x);
let urut = 0;

async function kunjunganLunas({ baris, diskon = 0, status = "paid", tanggal = "now()", asisten = null }) {
  const v = (await one(`insert into public.visits (patient_id, visit_number, tanggal_kunjungan, status, dokter_id, clinic_id, asisten_staff_id)
    values ($1, $2, current_date, 'scheduled', $3, $4, $5) returning id`, [P1, ++urut, DOK, A, asisten])).id;
  let total = 0;
  for (const [tid, harga, bahan, overhead] of baris) {
    const vt = (await one(`insert into public.visit_treatments (visit_id, treatment_id, quantity, harga_satuan, subtotal, clinic_id)
      values ($1, $2, 1, $3, $3, $4) returning id`, [v, tid, harga, A])).id;
    total += harga;
    await db.query("delete from public.treatment_cost_snapshot where visit_treatment_id = $1", [vt]);
    if (bahan != null) await db.query(`insert into public.treatment_cost_snapshot (visit_treatment_id, tier_saat_itu, bobot_saat_itu,
      overhead_per_unit_bobot, overhead_allocated, total_biaya_bahan, harga_jual_saat_itu) values ($1, 'sedang', 1, 1, $2, $3, $4)`, [vt, overhead, bahan, harga]);
  }
  await db.query("update public.visits set status = 'completed' where id = $1", [v]);
  const bayar = total - diskon;
  await db.query(`insert into public.payments (visit_id, patient_id, invoice_number, tanggal_pembayaran, total_treatment, biaya_tambahan, diskon,
      total_bayar, jumlah_bayar, metode_pembayaran, status_pembayaran, processed_by, clinic_id)
    values ($1, $2, $3, ${tanggal}, $4, 0, $5, $6, $7, 'cash', $8, $9, $10)`,
    [v, P1, `INV-F4-${urut}`, total, diskon, bayar, status === "paid" ? bayar : 0, status, RESEP, A]);
  return v;
}
const hitung = (uid = ADMIN) => asUser(uid, () => one("select public.hitung_payroll_periode($1) r", [PERIODE]).then((x) => x.r));
const slip = (profil) => one("select * from public.payroll_items where payroll_run_id = $1 and staff_profile_id = $2", [RUN, profil]);

before(async () => {
  db = await buildDb();
  await siapkanKlinik({ [A]: "Klinik F4 A", [B]: "Klinik F4 B" }, {
    [DOK]: ["dokter", A, "drg. Wulan"], [RESEP]: ["resepsionis", A, "Tari"], [ADMIN]: ["admin", A], [ADMIN_B]: ["admin", B],
  });
  PERIODE = (await one("select date_trunc('month', now() at time zone 'Asia/Jakarta')::date::text p")).p;
  await db.exec(`insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values ('${P1}', 'RM-F4-1', 'Pasien Rahasia', '${A}')`);
  const t = {};
  for (const [k, nama, kat] of [["SC", "Scaling", "Periodonti"], ["IM", "Implan Gigi", "Bedah"], ["OR", "Pemasangan Behel", "Ortodonti"]])
    t[k] = (await one(`insert into public.treatments (kode_treatment, nama_treatment, kategori, harga_dasar, clinic_id)
      values ($1, $2, $3, 0, $4) returning id`, [`F4-${k}`, nama, kat, A])).id;

  await asUser(ADMIN, async () => {
    await db.query(`insert into public.staff_compensation_profiles (id, clinic_id, user_id, full_name, staff_category, compensation_scheme,
        base_salary_idr, fixed_allowance_idr, modal_deduction_mode, default_fee_type, default_fee_value) values
      ($1, $5, $6, 'drg. Wulan', 'dokter', 'fee_plus_gaji', 5000000, 500000, 'bahan_dan_lab', 'persen_net', 40),
      ($2, $5, null, 'Perawat Dina', 'perawat', 'fee_saja', 1000000, 0, 'bahan_dan_lab', 'nominal_per_tindakan', 15000),
      ($3, $5, $7, 'Tari', 'resepsionis', 'fee_plus_gaji', 3000000, 0, 'bruto', 'nominal_per_pasien', 5000),
      ($4, $5, null, 'Manajer Budi', 'manajer', 'gaji_saja', 4000000, 0, 'bruto', 'persen_net', 0)`,
      [PDOK, PPER, PRES, PMAN, A, DOK, RESEP]);
    await db.query(`insert into public.staff_treatment_fee_rules (clinic_id, staff_profile_id, treatment_id, treatment_category, fee_type, fee_value, modal_deduction_mode)
      values ($1, $2, null, 'ortodonti', 'persen_net', 35, null), ($1, $2, $3, null, 'persen_net', 50, 'bruto')`, [A, PDOK, t.IM]);
  });

  const v1 = await kunjunganLunas({ baris: [[t.SC, 500000, 50000, 100000], [t.IM, 10000000, 2000000, 500000]], diskon: 1050000, asisten: PPER });
  await db.query(`insert into public.dental_lab_orders (clinic_id, patient_id, visit_id, prosthesis_type, tooth_numbers, lab_cost_idr)
    values ($1, $2, $3, 'implant_abutment', '{36}', 1000000)`, [A, P1, v1]);
  await kunjunganLunas({ baris: [[t.OR, 2000000, null, null]] });
  await kunjunganLunas({ baris: [[t.OR, 7000000, null, null]], status: "pending" });
  await kunjunganLunas({ baris: [[t.OR, 9000000, null, null]], tanggal: "date_trunc('month', now()) - interval '5 days'" });
});

test("hitung: skema gaji/fee, potong modal, diskon proporsional, override, hanya pembayaran lunas periode ini", async () => {
  const r = await hitung();
  RUN = r.payroll_run_id;
  assert.equal(r.status, "draft");
  assert.equal(r.jumlah_staf, 4);
  const dok = await slip(PDOK);
  assert.equal(n(dok.total_fee_idr), 5340952);
  assert.equal(n(dok.base_salary_idr) + n(dok.fixed_allowance_idr), 5500000);
  assert.equal(n(dok.net_payout_idr), 10840952);
  assert.equal(dok.patient_count, 2);
  assert.equal(dok.treatment_count, 3);
  assert.equal(n(dok.gross_revenue_idr), 11450000);
  const per = await slip(PPER);
  assert.equal(n(per.base_salary_idr), 0, "fee_saja mengabaikan gaji pokok");
  assert.equal(n(per.net_payout_idr), 30000);
  assert.equal(n((await slip(PRES)).net_payout_idr), 3010000);
  const man = await slip(PMAN);
  assert.equal(n(man.total_fee_idr), 0);
  assert.equal(n(man.net_payout_idr), 4000000);
  assert.equal(n(r.grand_total_idr), 17880952);

  const det = await rows(`select d.* from public.payroll_fee_details d where d.payroll_item_id = $1 order by d.fee_amount_idr`, [dok.id]);
  const sc = det.find((d) => d.treatment_name === "Scaling");
  assert.equal(n(sc.harga_jual_net_idr), 450000);
  assert.equal(n(sc.biaya_lab_idr), 47619.05);
  assert.equal(n(sc.basis_fee_idr), 352380.95);
  assert.equal(sc.modal_mode_applied, "bahan_dan_lab");
  const im = det.find((d) => d.treatment_name === "Implan Gigi");
  assert.equal(im.modal_mode_applied, "bruto");
  assert.equal(n(im.fee_rate_applied), 50);
  assert.equal(n(det.find((d) => d.treatment_name === "Pemasangan Behel").fee_rate_applied), 35);
});

test("rincian & RPC tanpa data pasien; admin tetap tidak bisa membaca kunjungan/pasien", async () => {
  await asUser(ADMIN, async () => {
    const d = await rows("select * from public.payroll_fee_details limit 1");
    assert.ok(d.length);
    for (const k of Object.keys(d[0])) assert.ok(!/patient|nama_lengkap|nik|diagnos/i.test(k), k);
    assert.ok(!JSON.stringify(await rows("select * from public.payroll_fee_details")).includes("Pasien Rahasia"));
    assert.equal((await rows("select id from public.visits")).length, 0);
    assert.equal((await rows("select id from public.patients")).length, 0);
  });
});

test("bonus/potongan manual: total periode ikut berubah, dipertahankan saat hitung ulang, potongan berlebih ditolak", async () => {
  await asUser(ADMIN, async () => {
    await db.query("update public.payroll_items set manual_bonus_idr = 250000, notes = 'Bonus target' where payroll_run_id = $1 and staff_profile_id = $2", [RUN, PPER]);
    await rejects(db.query("update public.payroll_items set manual_deduction_idr = 99999999 where payroll_run_id = $1 and staff_profile_id = $2", [RUN, PPER]), /Potongan melebihi/);
    await rejects(db.query("update public.payroll_items set total_fee_idr = 1 where payroll_run_id = $1", [RUN]), /permission denied/);
    assert.equal(n((await one("select grand_total_idr from public.payroll_runs where id = $1", [RUN])).grand_total_idr), 18130952);
  });
  await hitung();
  const per = await slip(PPER);
  assert.equal(n(per.manual_bonus_idr), 250000);
  assert.equal(per.notes, "Bonus target");
  assert.equal(n(per.net_payout_idr), 280000);
});

test("target omzet minimum: fee nol bila belum tercapai", async () => {
  await asUser(ADMIN, () => db.query("update public.staff_compensation_profiles set min_revenue_threshold_idr = 50000000 where id = $1", [PDOK]));
  await hitung();
  const dok = await slip(PDOK);
  assert.equal(dok.threshold_reached, false);
  assert.equal(n(dok.total_fee_idr), 0);
  await asUser(ADMIN, () => db.query("update public.staff_compensation_profiles set min_revenue_threshold_idr = 0 where id = $1", [PDOK]));
  await hitung();
  assert.equal(n((await slip(PDOK)).total_fee_idr), 5340952);
});

test("akses: hanya admin menghitung; staf melihat profil & estimasi sendiri; slip baru terlihat setelah disetujui", async () => {
  for (const uid of [DOK, RESEP]) await rejects(hitung(uid), /Hanya admin/);
  await asUser(DOK, async () => {
    assert.deepEqual((await rows("select id from public.staff_compensation_profiles")).map((x) => x.id), [PDOK]);
    assert.equal((await rows("select id from public.payroll_items")).length, 0, "draft belum terlihat");
    const e = (await one("select public.estimasi_fee_saya() e")).e;
    assert.equal(n(e.estimated_fee_idr), 5340952);
    const asisten = await rows("select * from public.daftar_asisten_pendamping()");
    assert.deepEqual(asisten.map((x) => x.full_name), ["Perawat Dina"]);
    assert.deepEqual(Object.keys(asisten[0]).sort(), ["full_name", "id", "staff_category"]);
    await rejects(db.query("update public.staff_compensation_profiles set base_salary_idr = 1 where id = $1 returning id", [PDOK])
      .then((r) => { if (!r.rows.length) throw new Error("ditolak RLS"); }), /ditolak RLS/);
  });
  await asUser(ADMIN_B, async () => {
    assert.equal((await rows("select id from public.staff_compensation_profiles")).length, 0);
    assert.equal((await rows("select id from public.payroll_items")).length, 0);
    await rejects(db.query("select public.finalisasi_payroll($1)", [RUN]), /tidak ditemukan/);
  });
});

test("finalisasi: terkunci, audit, staf melihat slip sendiri saja; catat ke pengeluaran 'Gaji' sekali", async () => {
  await asUser(ADMIN, async () => {
    const f = (await one("select public.finalisasi_payroll($1, false) r", [RUN])).r;
    assert.equal(f.status, "disetujui");
    await rejects(db.query("update public.payroll_items set manual_bonus_idr = 1 where payroll_run_id = $1", [RUN]), /sudah disetujui/);
  });
  await rejects(hitung(), /sudah disetujui/);
  await asUser(DOK, async () => {
    const s = await rows("select staff_profile_id, net_payout_idr from public.payroll_items");
    assert.deepEqual(s.map((x) => x.staff_profile_id), [PDOK]);
    assert.ok((await rows("select id from public.payroll_fee_details")).length >= 3);
    assert.equal((await rows("select id from public.payroll_runs")).length, 1);
  });
  await asUser(RESEP, async () => assert.deepEqual((await rows("select staff_profile_id from public.payroll_items")).map((x) => x.staff_profile_id), [PRES]));
  await asUser(ADMIN, async () => {
    const f = (await one("select public.finalisasi_payroll($1, true) r", [RUN])).r;
    assert.equal(f.status, "dibayar");
    const e = await one("select kategori, jumlah, sumber from public.expenses where id = $1", [f.expense_id]);
    assert.equal(e.kategori, "Gaji");
    assert.equal(e.sumber, "penggajian");
    assert.equal(n(e.jumlah), 18130952);
    await rejects(db.query("select public.finalisasi_payroll($1, true)", [RUN]), /sudah dibayar/);
    await rejects(db.query("delete from public.payroll_runs where id = $1 returning id", [RUN]).then((r) => { if (!r.rows.length) throw new Error("ditolak"); }), /ditolak|tidak dapat dihapus|permission denied/);
  });
  const log = await one("select count(*)::int c from public.audit_logs where clinic_id = $1 and action in ('PAYROLL_FINALIZED', 'PAYROLL_PAID')", [A]);
  assert.equal(log.c, 2);
});
