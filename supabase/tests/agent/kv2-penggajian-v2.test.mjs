/**
 * Uji KV2 · Penggajian v2 (Tahap 1: struktur, dokter PJ medis, tier, aturan bonus, atribusi recall;
 * Tahap 2: cash-basis, tier progresif, discount_policy, cicilan paket K3, bonus manajer/tim/recall)
 * terhadap skema produksi ASLI (PGlite).
 *   node --test supabase/tests/agent/kv2-penggajian-v2.test.mjs
 */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { buildDb } from "./schema.mjs";
import { bantu } from "./bantu.mjs";

const A = "e2000000-0000-4000-8000-000000000001";
const B = "e2000000-0000-4000-8000-000000000002";
const ADMIN_A = "e2000000-0000-4000-8000-0000000000a1";
const ADMIN_B = "e2000000-0000-4000-8000-0000000000b1";
const DOK1 = "e2000000-0000-4000-8000-0000000000d1";
const DOK2 = "e2000000-0000-4000-8000-0000000000d2";
const DOK_B = "e2000000-0000-4000-8000-0000000000d3";
const RESEP1 = "e2000000-0000-4000-8000-0000000000c1";
const RESEP2 = "e2000000-0000-4000-8000-0000000000c2";

const P1 = "e2000000-0000-4000-8000-000000000101";
const P2 = "e2000000-0000-4000-8000-000000000102";
const P3 = "e2000000-0000-4000-8000-000000000103";
const P4 = "e2000000-0000-4000-8000-000000000104";
const P5 = "e2000000-0000-4000-8000-000000000105";
const P6 = "e2000000-0000-4000-8000-000000000106";

const PROF_DOK1 = "e2000000-0000-4000-8000-000000000201";
const PROF_RESEP1 = "e2000000-0000-4000-8000-000000000202";
const PROF_DOK_B = "e2000000-0000-4000-8000-000000000203";

let db;
const { asUser, rows, one, rejects, siapkanKlinik } = bantu(() => db);
const hari = async (offset) => (await one(`select (public.recall_hari_ini() + ${offset})::text d`)).d;
let urut = 0;

async function buatKunjungan(patientId, tanggal, { status = "completed", dokterId = DOK1, clinicId = A } = {}) {
  return (await one(
    `insert into public.visits (patient_id, visit_number, tanggal_kunjungan, status, dokter_id, clinic_id)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [patientId, ++urut, tanggal, status, dokterId, clinicId],
  )).id;
}

before(async () => {
  db = await buildDb();
  await siapkanKlinik(
    { [A]: "Klinik KV2 A", [B]: "Klinik KV2 B" },
    {
      [ADMIN_A]: ["admin", A, "Admin A"],
      [ADMIN_B]: ["admin", B, "Admin B"],
      [DOK1]: ["dokter", A, "drg. Rina"],
      [DOK2]: ["dokter", A, "drg. Bima"],
      [DOK_B]: ["dokter", B, "drg. Klinik B"],
      [RESEP1]: ["resepsionis", A, "Sari"],
      [RESEP2]: ["resepsionis", A, "Nadia"],
    },
  );
  await db.exec(`
    insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values
      ('${P1}', 'RM-KV2-1', 'Pasien Recall Jadwal', '${A}'),
      ('${P2}', 'RM-KV2-2', 'Pasien Recall Bot', '${A}'),
      ('${P3}', 'RM-KV2-3', 'Pasien Recall Dokter', '${A}'),
      ('${P4}', 'RM-KV2-4', 'Pasien Recall Contact', '${A}'),
      ('${P5}', 'RM-KV2-5', 'Pasien Contact Admin', '${A}'),
      ('${P6}', 'RM-KV2-6', 'Pasien Contact Lama', '${A}');
  `);
  await asUser(ADMIN_A, async () => {
    await db.query(
      `insert into public.staff_compensation_profiles (id, clinic_id, user_id, full_name, staff_category, compensation_scheme, default_fee_type, default_fee_value)
       values
         ($1, $3, $4, 'drg. Rina', 'dokter', 'fee_plus_gaji', 'persen_net', 40),
         ($2, $3, $5, 'Sari', 'resepsionis', 'fee_plus_gaji', 'nominal_per_recall', 10000)`,
      [PROF_DOK1, PROF_RESEP1, A, DOK1, RESEP1],
    );
  });
  await asUser(ADMIN_B, async () => {
    await db.query(
      `insert into public.staff_compensation_profiles (id, clinic_id, user_id, full_name, staff_category, compensation_scheme, default_fee_type, default_fee_value)
       values ($1, $2, $3, 'drg. Klinik B', 'dokter', 'fee_saja', 'persen_net', 40)`,
      [PROF_DOK_B, B, DOK_B],
    );
  });
});

test("Tahap 1 · is_medical_director: hanya admin menetapkan dokter klinik sendiri, maks 1 per klinik, audit log", async () => {
  await rejects(asUser(DOK1, () => one("select public.set_penanggung_jawab_medis($1)", [DOK1])), /Hanya admin/);
  await rejects(asUser(RESEP1, () => one("select public.set_penanggung_jawab_medis($1)", [DOK1])), /Hanya admin/);
  await rejects(asUser(ADMIN_A, () => one("select public.set_penanggung_jawab_medis($1)", [RESEP1])), /peran dokter/);
  await rejects(asUser(ADMIN_A, () => one("select public.set_penanggung_jawab_medis($1)", [DOK_B])), /tidak ditemukan/);

  const r1 = (await asUser(ADMIN_A, () => one("select public.set_penanggung_jawab_medis($1) r", [DOK1]))).r;
  assert.equal(r1.medical_director_id, DOK1);
  assert.equal((await one("select is_medical_director from public.users where id = $1", [DOK1])).is_medical_director, true);

  // Klinik B boleh punya dokter PJ sendiri
  const rB = (await asUser(ADMIN_B, () => one("select public.set_penanggung_jawab_medis($1) r", [DOK_B]))).r;
  assert.equal(rB.medical_director_id, DOK_B);

  // Constraint DB menolak 2 medical director dalam klinik sama atau non-dokter
  await rejects(db.query("update public.users set is_medical_director = true where id = $1", [DOK2]), /unique|duplicate/i);
  await rejects(db.query("update public.users set is_medical_director = true where id = $1", [RESEP1]), /check|users_medical_director_hanya_dokter/i);

  // Ganti dokter PJ A ke DOK2 via RPC otomatis mencopot DOK1 + mencatat audit log
  const r2 = (await asUser(ADMIN_A, () => one("select public.set_penanggung_jawab_medis($1) r", [DOK2]))).r;
  assert.equal(r2.previous_user_id, DOK1);
  assert.equal(r2.medical_director_id, DOK2);
  assert.equal((await one("select is_medical_director from public.users where id = $1", [DOK1])).is_medical_director, false);
  assert.equal((await one("select is_medical_director from public.users where id = $1", [DOK2])).is_medical_director, true);

  const logs = await one("select count(*)::int c from public.audit_logs where clinic_id = $1 and action = 'SET_MEDICAL_DIRECTOR'", [A]);
  assert.equal(logs.c, 2);
});

test("Tahap 1 · profil kompensasi baru, staff_fee_tiers, clinic_bonus_rules: RLS & isolasi tenant", async () => {
  const sp = await one("select fee_basis, discount_policy, nominal_per_recall_idr from public.staff_compensation_profiles where id = $1", [PROF_DOK1]);
  assert.equal(sp.fee_basis, "cash_collected");
  assert.equal(sp.discount_policy, "shared_net");
  assert.equal(Number(sp.nominal_per_recall_idr), 0);

  await asUser(ADMIN_A, async () => {
    await db.query(
      `insert into public.staff_fee_tiers (clinic_id, staff_profile_id, min_basis_idr, max_basis_idr, fee_percent, tier_order) values
        ($1, $2, 0, 45000000, 25, 1),
        ($1, $2, 45000000, null, 35, 2)`,
      [A, PROF_DOK1],
    );
    await db.query(
      `insert into public.clinic_bonus_rules (clinic_id, staff_profile_id, rule_type, target_idr, bonus_value, require_payment) values
        ($1, null, 'recall_arrival_flat', 0, 10000, true),
        ($1, $2, 'revenue_target_pct', 80000000, 2, true)`,
      [A, PROF_DOK1],
    );
    // Persentase > 100 ditolak
    await rejects(
      db.query(
        `insert into public.clinic_bonus_rules (clinic_id, rule_type, target_idr, bonus_value) values ($1, 'profit_share_pct', 0, 120)`,
        [A],
      ),
      /cbr_persen_wajar|check/i,
    );
    // Relasi lintas klinik ditolak oleh zz_audit_tenant_relations
    await rejects(
      db.query(
        `insert into public.staff_fee_tiers (clinic_id, staff_profile_id, min_basis_idr, fee_percent, tier_order) values ($1, $2, 0, 20, 1)`,
        [A, PROF_DOK_B],
      ),
      /lintas klinik|tenant|clinic/i,
    );
  });

  // Dokter boleh baca tier sendiri, tidak boleh baca/tulis aturan bonus
  await asUser(DOK1, async () => {
    assert.equal((await rows("select id from public.staff_fee_tiers")).length, 2);
    assert.equal((await rows("select id from public.clinic_bonus_rules")).length, 0);
    await rejects(
      db.query(`insert into public.staff_fee_tiers (clinic_id, staff_profile_id, min_basis_idr, fee_percent, tier_order) values ($1, $2, 0, 10, 3)`, [A, PROF_DOK1]),
      /row-level security/i,
    );
  });

  // Klinik B tidak melihat tier maupun aturan bonus klinik A
  await asUser(ADMIN_B, async () => {
    assert.equal((await rows("select id from public.staff_fee_tiers")).length, 0);
    assert.equal((await rows("select id from public.clinic_bonus_rules")).length, 0);
  });
});

test("Tahap 1 · atribusi recall: prioritas 1 recall_jadwal (resepsionis), kebal WA bot/cron, anti klaim ganda", async () => {
  const vAsal = await buatKunjungan(P1, await hari(-10));
  const rj = await asUser(DOK1, () =>
    one("select * from public.recall_simpan_keputusan($1, 'perlu', 10, false, 'Kontrol tambalan')", [vAsal]),
  );

  // Resepsionis menindaklanjuti → ditangani_oleh terisi
  const upd = await asUser(RESEP1, () =>
    one("select * from public.recall_ubah_status($1, 'diingatkan', 'Dihubungi via WA')", [rj.id]),
  );
  assert.equal(upd.ditangani_oleh, RESEP1);
  assert.ok(upd.ditangani_at);

  // WA bot menjawab & cron recall_harian berjalan → ditangani_oleh TIDAK di-reset
  await one("select public.recall_wa_jawab($1, 'bisa')", [rj.id]);
  await one("select public.recall_harian()");
  const pascaBot = await one("select status_diubah_oleh, ditangani_oleh from public.recall_jadwal where id = $1", [rj.id]);
  assert.equal(pascaBot.status_diubah_oleh, null);
  assert.equal(pascaBot.ditangani_oleh, RESEP1, "ditangani_oleh tidak boleh di-reset oleh WA bot");

  // Pasien datang & kunjungan selesai → otomatis beratribusi ke RESEP1
  const vDatang = await buatKunjungan(P1, await hari(0), { status: "scheduled" });
  await db.query("update public.visits set status = 'completed' where id = $1", [vDatang]);
  const vRow = await one("select recall_handled_by, recall_jadwal_id, recall_contact_id from public.visits where id = $1", [vDatang]);
  assert.equal(vRow.recall_handled_by, RESEP1);
  assert.equal(vRow.recall_jadwal_id, rj.id);
  assert.equal(vRow.recall_contact_id, null);

  // Kunjungan lain tidak dapat mengklaim recall_jadwal yang sama (sudah selesai & unique index)
  const vLain = await buatKunjungan(P1, await hari(1), { status: "completed" });
  const vLainRow = await one("select recall_handled_by, recall_jadwal_id from public.visits where id = $1", [vLain]);
  assert.equal(vLainRow.recall_handled_by, null);
  assert.equal(vLainRow.recall_jadwal_id, null);
  await rejects(
    db.query("update public.visits set recall_jadwal_id = $1 where id = $2", [rj.id, vLain]),
    /unique|duplicate/i,
  );
});

test("Tahap 1 · atribusi recall: bot WA saja & dokter/admin tidak mendapat atribusi", async () => {
  // Kasus bot WA saja (tanpa resepsionis)
  const vBotAsal = await buatKunjungan(P2, await hari(-10));
  const rBot = await asUser(DOK1, () =>
    one("select * from public.recall_simpan_keputusan($1, 'perlu', 10, false, 'Kontrol')", [vBotAsal]),
  );
  await one("select public.recall_wa_jawab($1, 'bisa')", [rBot.id]);
  const vBotDatang = await buatKunjungan(P2, await hari(0), { status: "completed" });
  assert.equal((await one("select recall_handled_by from public.visits where id = $1", [vBotDatang])).recall_handled_by, null);

  // Kasus dokter mengubah status (bukan resepsionis)
  const vDokAsal = await buatKunjungan(P3, await hari(-10));
  const rDok = await asUser(DOK1, () =>
    one("select * from public.recall_simpan_keputusan($1, 'perlu', 10, false, 'Kontrol')", [vDokAsal]),
  );
  await asUser(DOK1, () => one("select * from public.recall_ubah_status($1, 'diingatkan', 'Dokter WA')", [rDok.id]));
  assert.equal((await one("select ditangani_oleh from public.recall_jadwal where id = $1", [rDok.id])).ditangani_oleh, null);
  const vDokDatang = await buatKunjungan(P3, await hari(0), { status: "completed" });
  assert.equal((await one("select recall_handled_by from public.visits where id = $1", [vDokDatang])).recall_handled_by, null);
});

test("Tahap 1 · atribusi recall: prioritas 2 recall_contacts (30 hari, hanya resepsionis, anti klaim ganda)", async () => {
  // Resepsionis menghubungi pasien lama P4
  const rcId = (await asUser(RESEP2, () => one("select public.recall_mark_contacted($1, 'wa') id", [P4]))).id;
  const v4 = await buatKunjungan(P4, await hari(0), { status: "completed" });
  const r4 = await one("select recall_handled_by, recall_jadwal_id, recall_contact_id from public.visits where id = $1", [v4]);
  assert.equal(r4.recall_handled_by, RESEP2);
  assert.equal(r4.recall_jadwal_id, null);
  assert.equal(r4.recall_contact_id, rcId);

  // Kunjungan kedua tidak mengklaim recall_contact yang sama
  const v4b = await buatKunjungan(P4, await hari(1), { status: "completed" });
  assert.equal((await one("select recall_handled_by from public.visits where id = $1", [v4b])).recall_handled_by, null);

  // Kontak oleh admin (bukan resepsionis) tidak mendapat atribusi
  await asUser(ADMIN_A, () => one("select public.recall_mark_contacted($1, 'telepon') id", [P5]));
  const v5 = await buatKunjungan(P5, await hari(0), { status: "completed" });
  assert.equal((await one("select recall_handled_by from public.visits where id = $1", [v5])).recall_handled_by, null);

  // Kontak lebih dari 30 hari lalu tidak mendapat atribusi
  const rcLama = (await asUser(RESEP1, () => one("select public.recall_mark_contacted($1, 'wa') id", [P6]))).id;
  await db.query("update public.recall_contacts set created_at = now() - interval '45 days' where id = $1", [rcLama]);
  const v6 = await buatKunjungan(P6, await hari(0), { status: "completed" });
  assert.equal((await one("select recall_handled_by from public.visits where id = $1", [v6])).recall_handled_by, null);
});

// =============================================================================
// TAHAP 2 · Cash-Basis, Diskon, Production, Cicilan Paket K3, Tier Progresif, & Bonus
// =============================================================================
const C = "e3000000-0000-4000-8000-000000000003";
const ADMIN_C = "e3000000-0000-4000-8000-0000000000a1";
const DOK_C1 = "e3000000-0000-4000-8000-0000000000d1"; // Dokter PJ Medis & cash-basis
const DOK_C2 = "e3000000-0000-4000-8000-0000000000d2"; // Dokter production / tier progresif
const RESEP_C = "e3000000-0000-4000-8000-0000000000c1";
const PROF_C_DOK1 = "e3000000-0000-4000-8000-000000000201";
const PROF_C_DOK2 = "e3000000-0000-4000-8000-000000000202";
const PROF_C_RESEP = "e3000000-0000-4000-8000-000000000203";
const PROF_C_PER = "e3000000-0000-4000-8000-000000000204";
const PC1 = "e3000000-0000-4000-8000-000000000101";
const PC2 = "e3000000-0000-4000-8000-000000000102";

const n = (x) => Number(x);
let PERIODE_C;
let T_C = {};

async function buatKunjunganC({ patientId = PC1, dokterId = DOK_C1, baris = [], diskon = 0, jumlahBayar = 0, statusBayar = "pending", biayaTambahan = 0 }) {
  const tgl = (await one("select (now() at time zone 'Asia/Jakarta')::date::text d")).d;
  const v = (await one(
    `insert into public.visits (patient_id, visit_number, tanggal_kunjungan, status, dokter_id, clinic_id)
     values ($1, $2, $3, 'scheduled', $4, $5) returning id`,
    [patientId, ++urut, tgl, dokterId, C],
  )).id;
  let totalTind = 0;
  for (const [tid, harga, bahan = null, overhead = null] of baris) {
    const vt = (await one(
      `insert into public.visit_treatments (visit_id, treatment_id, quantity, harga_satuan, subtotal, clinic_id)
       values ($1, $2, 1, $3, $3, $4) returning id`,
      [v, tid, harga, C],
    )).id;
    totalTind += harga;
    await db.query("delete from public.treatment_cost_snapshot where visit_treatment_id = $1", [vt]);
    if (bahan != null) {
      await db.query(
        `insert into public.treatment_cost_snapshot (visit_treatment_id, tier_saat_itu, bobot_saat_itu,
          overhead_per_unit_bobot, overhead_allocated, total_biaya_bahan, harga_jual_saat_itu)
         values ($1, 'sedang', 1, 1, $2, $3, $4)`,
        [vt, overhead ?? 0, bahan, harga],
      );
    }
  }
  await db.query("update public.visits set status = 'completed' where id = $1", [v]);
  const totalBayar = totalTind + biayaTambahan - diskon;
  const pay = (await one(
    `insert into public.payments (visit_id, patient_id, invoice_number, tanggal_pembayaran, total_treatment, biaya_tambahan, diskon,
       total_bayar, jumlah_bayar, metode_pembayaran, status_pembayaran, processed_by, clinic_id)
     values ($1, $2, $3, now(), $4, $5, $6, $7, $8, 'cash', $9, $10, $11) returning id`,
    [v, patientId, `INV-KV2-${urut}`, totalTind, biayaTambahan, diskon, totalBayar, jumlahBayar, statusBayar, RESEP_C, C],
  )).id;
  return { visitId: v, paymentId: pay };
}

test("Tahap 2 · cash-basis proporsional (DP Behel, Crown 50% + lab, pelunasan) & kebijakan diskon", async () => {
  await siapkanKlinik(
    { [C]: "Klinik KV2 Cash" },
    {
      [ADMIN_C]: ["admin", C, "Admin C"],
      [DOK_C1]: ["dokter", C, "drg. Cash"],
      [DOK_C2]: ["dokter", C, "drg. Tier"],
      [RESEP_C]: ["resepsionis", C, "Rani"],
    },
  );
  PERIODE_C = (await one("select date_trunc('month', now() at time zone 'Asia/Jakarta')::date::text p")).p;
  await db.exec(`
    insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values
      ('${PC1}', 'RM-C-1', 'Pasien Cash 1', '${C}'),
      ('${PC2}', 'RM-C-2', 'Pasien Cash 2', '${C}');
  `);
  for (const [k, nama, kat] of [
    ["BEHEL", "Behel Metal", "Ortodonti"],
    ["CROWN", "Crown Porselen", "Prostodonti"],
    ["SCAL", "Scaling", "Periodonti"],
    ["IMPLAN", "Implan", "Bedah"],
  ]) {
    T_C[k] = (await one(
      `insert into public.treatments (kode_treatment, nama_treatment, kategori, harga_dasar, clinic_id)
       values ($1, $2, $3, 0, $4) returning id`,
      [`KV2-${k}`, nama, kat, C],
    )).id;
  }

  await asUser(ADMIN_C, async () => {
    await db.query("select public.set_penanggung_jawab_medis($1)", [DOK_C1]);
    await db.query(
      `insert into public.staff_compensation_profiles (id, clinic_id, user_id, full_name, staff_category, compensation_scheme,
         base_salary_idr, modal_deduction_mode, default_fee_type, default_fee_value, fee_basis, discount_policy) values
         ($1, $5, $6, 'drg. Cash', 'dokter', 'fee_saja', 0, 'bahan_dan_lab', 'persen_net', 40, 'cash_collected', 'shared_net'),
         ($2, $5, $7, 'drg. Tier', 'dokter', 'fee_saja', 0, 'bruto', 'persen_net', 40, 'production', 'shared_net'),
         ($3, $5, $8, 'Rani', 'resepsionis', 'gaji_saja', 3000000, 'bruto', 'persen_net', 0, 'cash_collected', 'shared_net'),
         ($4, $5, null, 'Perawat Ayu', 'perawat', 'gaji_saja', 3000000, 'bruto', 'persen_net', 0, 'cash_collected', 'shared_net')`,
      [PROF_C_DOK1, PROF_C_DOK2, PROF_C_RESEP, PROF_C_PER, C, DOK_C1, DOK_C2, RESEP_C],
    );
  });

  // 1) Behel Rp 6.000.000, DP Rp 1.500.000 (25%), 40% bruto → fee = 40% × 1.500.000 = 600.000
  await buatKunjunganC({ baris: [[T_C.BEHEL, 6000000]], jumlahBayar: 1500000, statusBayar: "partial" });

  // 2) Crown Rp 2.500.000 (lab Rp 800.000), dibayar 50% (Rp 1.250.000), 40% bahan_dan_lab
  //    net = 1.250.000, lab = 400.000, basis = 850.000 → fee = 40% × 850.000 = 340.000
  const crown = await buatKunjunganC({ baris: [[T_C.CROWN, 2500000]], jumlahBayar: 1250000, statusBayar: "partial" });
  await db.query(
    `insert into public.dental_lab_orders (clinic_id, patient_id, visit_id, prosthesis_type, tooth_numbers, lab_cost_idr)
     values ($1, $2, $3, 'crown', '{11}', 800000)`,
    [C, PC1, crown.visitId],
  );

  // 3) Scaling Rp 300.000 diskon 10% (Rp 30.000), lunas Rp 270.000
  //    shared_net: 40% × 270.000 = 108.000
  //    clinic_absorbs: 40% × 300.000 = 120.000
  await buatKunjunganC({ baris: [[T_C.SCAL, 300000]], diskon: 30000, jumlahBayar: 270000, statusBayar: "paid" });

  // 4) Kunjungan pending Rp 1.000.000 untuk DOK_C2 (mode production) → tetap dapat 40% × 1.000.000 = 400.000
  await buatKunjunganC({ dokterId: DOK_C2, baris: [[T_C.SCAL, 1000000]], jumlahBayar: 0, statusBayar: "pending" });

  // Hitung dengan shared_net: DOK_C1 = 600.000 + 340.000 + 108.000 = 1.048.000; DOK_C2 = 400.000
  const run1 = (await asUser(ADMIN_C, () => one("select public.hitung_payroll_periode($1) r", [PERIODE_C]))).r;
  const slipDok1 = await one("select total_fee_idr from public.payroll_items where payroll_run_id = $1 and staff_profile_id = $2", [run1.payroll_run_id, PROF_C_DOK1]);
  const slipDok2 = await one("select total_fee_idr from public.payroll_items where payroll_run_id = $1 and staff_profile_id = $2", [run1.payroll_run_id, PROF_C_DOK2]);
  assert.equal(n(slipDok1.total_fee_idr), 1048000);
  assert.equal(n(slipDok2.total_fee_idr), 400000);

  // Ubah discount_policy DOK_C1 ke clinic_absorbs → Scaling jadi 120.000 (+12.000) → total = 1.060.000
  await asUser(ADMIN_C, () => db.query("update public.staff_compensation_profiles set discount_policy = 'clinic_absorbs' where id = $1", [PROF_C_DOK1]));
  const run2 = (await asUser(ADMIN_C, () => one("select public.hitung_payroll_periode($1) r", [PERIODE_C]))).r;
  const slipDok1Absorb = await one("select total_fee_idr from public.payroll_items where payroll_run_id = $1 and staff_profile_id = $2", [run2.payroll_run_id, PROF_C_DOK1]);
  assert.equal(n(slipDok1Absorb.total_fee_idr), 1060000);

  // Pelunasan sisa Crown Rp 1.250.000 (sekarang 100% lunas): Crown fee jadi 40% × (2.500.000 − 800.000) = 680.000 (+340.000)
  // Total DOK_C1 = 600.000 + 680.000 + 120.000 = 1.400.000 (anti hitung ganda 2 payment_receipts)
  await db.query("update public.payments set jumlah_bayar = 2500000, status_pembayaran = 'paid' where id = $1", [crown.paymentId]);
  await asUser(ADMIN_C, () => one("select public.hitung_payroll_periode($1)", [PERIODE_C]));
  const slipDok1Lunas = await one("select total_fee_idr from public.payroll_items where payroll_run_id = $1 and staff_profile_id = $2", [run2.payroll_run_id, PROF_C_DOK1]);
  assert.equal(n(slipDok1Lunas.total_fee_idr), 1400000);
});

test("Tahap 2 · cicilan paket K3 (potong lab paket proporsional, anti hitung ganda)", async () => {
  // Paket Rp 10.000.000 untuk DOK_C1, ada order lab tahap paket Rp 2.000.000
  const paket = await asUser(DOK_C1, async () => {
    const c = (await one(
      `insert into public.treatment_plan_cases (clinic_id, patient_id, doctor_id, title, category, status, total_estimated_idr, discount_idr, payment_scheme)
       values ($1, $2, $3, 'Paket Implant Full', 'implan', 'berjalan', 10000000, 0, 'cicilan') returning id`,
      [C, PC1, DOK_C1],
    )).id;
    const st = (await one(
      `insert into public.treatment_plan_stages (clinic_id, case_id, stage_order, title, estimated_cost_idr)
       values ($1, $2, 1, 'Tahap Crown Lab', 10000000) returning id`,
      [C, c],
    )).id;
    const inst = (await one(
      `insert into public.treatment_plan_installments (clinic_id, case_id, stage_id, installment_no, label, amount_due_idr)
       values ($1, $2, $3, 1, 'DP Termin 1', 2500000) returning id`,
      [C, c, st],
    )).id;
    return { caseId: c, stageId: st, instId: inst };
  });

  await db.query(
    `insert into public.dental_lab_orders (clinic_id, patient_id, treatment_plan_stage_id, prosthesis_type, tooth_numbers, lab_cost_idr)
     values ($1, $2, $3, 'implant_abutment', '{46}', 2000000)`,
    [C, PC1, paket.stageId],
  );

  // Pembayaran kasir untuk cicilan (total_treatment = 0, biaya_tambahan = 2.500.000) + alokasi K3
  const bayarPaket = await buatKunjunganC({ baris: [], biayaTambahan: 2500000, jumlahBayar: 2500000, statusBayar: "paid" });
  await asUser(RESEP_C, () =>
    one("select public.bayar_cicilan_rencana($1, $2, 2500000)", [paket.instId, bayarPaket.paymentId]),
  );

  // Basis paket = 2.500.000 − (2.000.000 × 2.500.000 / 10.000.000) = 2.500.000 − 500.000 = 2.000.000
  // Fee paket (40%) = 800.000 → Total DOK_C1 sebelumnya 1.400.000 + 800.000 = 2.200.000
  const run = (await asUser(ADMIN_C, () => one("select public.hitung_payroll_periode($1) r", [PERIODE_C]))).r;
  const slipDok1 = await one("select id, total_fee_idr from public.payroll_items where payroll_run_id = $1 and staff_profile_id = $2", [run.payroll_run_id, PROF_C_DOK1]);
  assert.equal(n(slipDok1.total_fee_idr), 2200000);

  const detPaket = await rows("select detail_kind, biaya_lab_idr, basis_fee_idr, fee_amount_idr from public.payroll_fee_details where payroll_item_id = $1 and detail_kind = 'paket_cicilan'", [slipDok1.id]);
  assert.equal(detPaket.length, 1);
  assert.equal(n(detPaket[0].biaya_lab_idr), 500000);
  assert.equal(n(detPaket[0].basis_fee_idr), 2000000);
  assert.equal(n(detPaket[0].fee_amount_idr), 800000);
});

test("Tahap 2 · tier progresif (25%/35% di 45 jt + override 50%) dan aturan bonus (manajer, tim, recall)", async () => {
  // Siapkan tier progresif untuk DOK_C2 (ubah ke cash_collected agar kas klinik juga tembus 90 jt):
  // Tier 1: 0–45 jt = 25%, Tier 2: >45 jt = 35%; override Implan = 50% bruto (tidak ikut tier).
  await asUser(ADMIN_C, async () => {
    await db.query("update public.staff_compensation_profiles set fee_basis = 'cash_collected', default_fee_value = 0 where id = $1", [PROF_C_DOK2]);
    await db.query(
      `insert into public.staff_fee_tiers (clinic_id, staff_profile_id, min_basis_idr, max_basis_idr, fee_percent, tier_order) values
         ($1, $2, 0, 45000000, 25, 1),
         ($1, $2, 45000000, null, 35, 2)`,
      [C, PROF_C_DOK2],
    );
    await db.query(
      `insert into public.staff_treatment_fee_rules (clinic_id, staff_profile_id, treatment_id, fee_type, fee_value, modal_deduction_mode)
       values ($1, $2, $3, 'persen_net', 50, 'bruto')`,
      [C, PROF_C_DOK2, T_C.IMPLAN],
    );
  });

  // Total kas klinik C sejauh ini: 1.500.000 + 2.500.000 + 270.000 + 2.500.000 = 6.770.000.
  // Tambah kas dari DOK_C2:
  //   - Scaling (ikut tier) Rp 60.000.000 lunas
  //   - Implan (override 50%) Rp 10.000.000 lunas
  //   - Tambahan Scaling DOK_C1 Rp 13.230.000 lunas agar total kas klinik PERSIS = 90.000.000!
  await buatKunjunganC({ dokterId: DOK_C2, baris: [[T_C.SCAL, 60000000]], jumlahBayar: 60000000, statusBayar: "paid" });
  await buatKunjunganC({ dokterId: DOK_C2, baris: [[T_C.IMPLAN, 10000000]], jumlahBayar: 10000000, statusBayar: "paid" });

  // Siapkan 2 pasien recall datang yang ditangani RESEP_C:
  //   - PC1: bayar Rp 13.230.000 (membuat total kas klinik = 90.000.000, dan memenuhi require_payment = true)
  //   - PC2: belum bayar (jumlahBayar = 0, pending) → tidak dihitung saat require_payment = true
  await asUser(RESEP_C, () => one("select public.recall_mark_contacted($1, 'wa')", [PC1]));
  await buatKunjunganC({ patientId: PC1, dokterId: DOK_C1, baris: [[T_C.SCAL, 13230000]], jumlahBayar: 13230000, statusBayar: "paid" });

  await asUser(RESEP_C, () => one("select public.recall_mark_contacted($1, 'wa')", [PC2]));
  await buatKunjunganC({ patientId: PC2, dokterId: DOK_C1, baris: [[T_C.SCAL, 200000]], jumlahBayar: 0, statusBayar: "pending" });

  // Pasang aturan bonus klinik:
  //   1) revenue_target_pct: target 80 jt, 2% untuk dokter PJ medis (DOK_C1) → 2% × 90 jt = 1.800.000
  //   2) profit_share_pct: target 70 jt, 10% kelebihan (20 jt → pool 2.000.000) dibagi rata ke ['perawat','resepsionis'] (2 org) → 1.000.000/org
  //   3) team_target_flat: target 80 jt, flat 250.000 untuk ['perawat'] → Perawat Ayu +250.000
  //   4) recall_arrival_flat: 10.000/pasien datang, require_payment = true → Rani +10.000 (1 dari 2 pasien bayar)
  let recallRuleId;
  await asUser(ADMIN_C, async () => {
    await db.query(
      `insert into public.clinic_bonus_rules (clinic_id, staff_profile_id, rule_type, target_idr, bonus_value, eligible_categories, split_method, require_payment, notes) values
         ($1, null, 'revenue_target_pct', 80000000, 2, null, 'equal', true, 'Bonus PJ Medis 2%'),
         ($1, null, 'profit_share_pct', 70000000, 10, array['perawat','resepsionis'], 'equal', true, 'Bonus Tim 10% di atas 70 jt'),
         ($1, null, 'team_target_flat', 80000000, 250000, array['perawat'], 'equal', true, 'Bonus Flat Perawat')`,
      [C],
    );
    recallRuleId = (await one(
      `insert into public.clinic_bonus_rules (clinic_id, staff_profile_id, rule_type, target_idr, bonus_value, require_payment, notes)
       values ($1, null, 'recall_arrival_flat', 0, 10000, true, 'Bonus Recall Datang') returning id`,
      [C],
    )).id;
  });

  const run = (await asUser(ADMIN_C, () => one("select public.hitung_payroll_periode($1) r", [PERIODE_C]))).r;

  // Verifikasi DOK_C2 (tier progresif + override):
  //   Tier 1: 45 jt × 25% = 11.250.000
  //   Tier 2: 15 jt × 35% = 5.250.000
  //   Override Implan: 10 jt × 50% = 5.000.000
  //   Total fee DOK_C2 = 21.500.000
  const slipDok2 = await one("select total_fee_idr, auto_bonus_idr from public.payroll_items where payroll_run_id = $1 and staff_profile_id = $2", [run.payroll_run_id, PROF_C_DOK2]);
  assert.equal(n(slipDok2.total_fee_idr), 21500000);
  assert.equal(n(slipDok2.auto_bonus_idr), 0);

  // Verifikasi bonus PJ Medis (DOK_C1): 1.800.000
  const slipDok1 = await one("select auto_bonus_idr from public.payroll_items where payroll_run_id = $1 and staff_profile_id = $2", [run.payroll_run_id, PROF_C_DOK1]);
  assert.equal(n(slipDok1.auto_bonus_idr), 1800000);

  // Verifikasi bonus Perawat Ayu: 1.000.000 (tim) + 250.000 (flat) = 1.250.000
  const slipPer = await one("select auto_bonus_idr, net_payout_idr from public.payroll_items where payroll_run_id = $1 and staff_profile_id = $2", [run.payroll_run_id, PROF_C_PER]);
  assert.equal(n(slipPer.auto_bonus_idr), 1250000);
  assert.equal(n(slipPer.net_payout_idr), 4250000);

  // Verifikasi bonus Resepsionis Rani: 1.000.000 (tim) + 10.000 (1 recall berbayar) = 1.010.000
  const slipRes = await one("select auto_bonus_idr from public.payroll_items where payroll_run_id = $1 and staff_profile_id = $2", [run.payroll_run_id, PROF_C_RESEP]);
  assert.equal(n(slipRes.auto_bonus_idr), 1010000);

  // Verifikasi estimasi_fee_saya untuk DOK_C2 & RESEP_C
  const estDok2 = (await asUser(DOK_C2, () => one("select public.estimasi_fee_saya($1) e", [PERIODE_C]))).e;
  assert.equal(n(estDok2.estimated_fee_idr), 21500000);
  assert.equal(estDok2.fee_basis, "cash_collected");

  const estRes = (await asUser(RESEP_C, () => one("select public.estimasi_fee_saya($1) e", [PERIODE_C]))).e;
  assert.equal(n(estRes.estimated_bonus_idr), 1010000);

  // Ubah require_payment = false pada aturan recall → kedua pasien recall dihitung (20.000) → Rani = 1.020.000
  await asUser(ADMIN_C, () => db.query("update public.clinic_bonus_rules set require_payment = false where id = $1", [recallRuleId]));
  await asUser(ADMIN_C, () => one("select public.hitung_payroll_periode($1)", [PERIODE_C]));
  const slipRes2 = await one("select auto_bonus_idr from public.payroll_items where payroll_run_id = $1 and staff_profile_id = $2", [run.payroll_run_id, PROF_C_RESEP]);
  assert.equal(n(slipRes2.auto_bonus_idr), 1020000);

  // Pastikan payroll_fee_details tetap bebas kolom PHI untuk admin
  await asUser(ADMIN_C, async () => {
    const det = await rows("select * from public.payroll_fee_details limit 1");
    assert.ok(det.length > 0);
    for (const k of Object.keys(det[0])) {
      assert.ok(!/patient|nama_lengkap|nik|diagnos/i.test(k), `Kolom PHI terdeteksi: ${k}`);
    }
  });

  // Validasi anti-overlap staff_fee_tiers: menyisipkan braket yang beririsan (40-60 jt) ditolak
  await rejects(
    asUser(ADMIN_C, () =>
      db.query(
        `insert into public.staff_fee_tiers (clinic_id, staff_profile_id, min_basis_idr, max_basis_idr, fee_percent, tier_order)
         values ($1, $2, 40000000, 60000000, 30, 99)`,
        [C, PROF_C_DOK2]
      )
    ),
    /bertumpuk/
  );
});

test("T3 · koreksi_lintas_periode: bulan 1 lunas & dihitung payroll, bulan 2 dibatalkan sebagian -> 1 baris di bulan 2 tanpa PHI", async () => {
  const T3C = "e3000000-0000-4000-8000-000000000113";
  const T3A = "e3000000-0000-4000-8000-0000000001a1";
  const T3D = "e3000000-0000-4000-8000-0000000001d1";
  const T3R = "e3000000-0000-4000-8000-0000000001c1";
  const T3P = "e3000000-0000-4000-8000-0000000001e1";
  await siapkanKlinik(
    { [T3C]: "Klinik T3 Lintas Periode" },
    {
      [T3A]: ["admin", T3C, "Admin T3"],
      [T3D]: ["dokter", T3C, "drg. Lintas"],
      [T3R]: ["resepsionis", T3C, "Kasir T3"],
    }
  );
  await db.query(
    "insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values ($1, 'RM-T3-PHI', 'Pasien Rahasia T3', $2)",
    [T3P, T3C]
  );
  const tr = await one(
    `insert into public.treatments (kode_treatment, nama_treatment, kategori, harga_dasar, clinic_id)
     values ('T3-SC', 'Scaling T3', 'Periodonti', 500000, $1) returning id`,
    [T3C]
  );
  await asUser(T3A, () =>
    db.query(
      `insert into public.staff_compensation_profiles
        (clinic_id, user_id, full_name, staff_category, compensation_scheme, base_salary_idr, modal_deduction_mode, default_fee_type, default_fee_value, fee_basis)
       values ($1, $2, 'drg. Lintas', 'dokter', 'fee_saja', 0, 'bruto', 'persen_net', 40, 'cash_collected')`,
      [T3C, T3D]
    )
  );

  // Bulan 1 = bulan lalu, Bulan 2 = bulan berjalan (WIB)
  const { bln1, bln2, tgl_bln1: tglBln1 } = await one(`
    select
      (date_trunc('month', now() at time zone 'Asia/Jakarta') - interval '1 month')::date::text as bln1,
      date_trunc('month', now() at time zone 'Asia/Jakarta')::date::text as bln2,
      (date_trunc('month', now() at time zone 'Asia/Jakarta') - interval '15 days')::date::text as tgl_bln1
  `);

  // Kunjungan & tagihan lunas di Bulan 1 (Rp1.000.000)
  const v1 = (await one(
    `insert into public.visits (patient_id, visit_number, tanggal_kunjungan, status, dokter_id, clinic_id)
     values ($1, 1, $2::date, 'scheduled', $3, $4) returning id`,
    [T3P, tglBln1, T3D, T3C]
  )).id;
  await db.query(
    `insert into public.visit_treatments (visit_id, treatment_id, quantity, harga_satuan, subtotal, clinic_id)
     values ($1, $2, 1, 1000000, 1000000, $3)`,
    [v1, tr.id, T3C]
  );
  await db.query("update public.visits set status = 'completed' where id = $1", [v1]);
  const pay1 = await one(
    `insert into public.payments
      (visit_id, patient_id, invoice_number, tanggal_pembayaran, total_treatment, biaya_tambahan, diskon,
       total_bayar, jumlah_bayar, metode_pembayaran, status_pembayaran, processed_by, clinic_id)
     values ($1, $2, 'INV-T3-1', ($3::date + time '10:00') at time zone 'Asia/Jakarta', 1000000, 0, 0,
             1000000, 1000000, 'cash', 'paid', $4, $5) returning id`,
    [v1, T3P, tglBln1, T3R, T3C]
  );

  // Hitung payroll Bulan 1 (fee drg. Lintas = 400.000; belum ada koreksi lintas periode)
  const run1 = (await asUser(T3A, () => one("select public.hitung_payroll_periode($1::date) r", [bln1]))).r;
  assert.equal(n(run1.total_fee_idr), 400000);
  assert.deepEqual(run1.koreksi_lintas_periode, []);

  // Bulan 2: terjadi koreksi penurunan pembayaran sebagian sebesar -Rp300.000 (mis. refund parsial)
  await db.query(
    `insert into public.payment_receipts (clinic_id, payment_id, amount_idr, metode_pembayaran, source, received_at, notes)
     values ($1, $2, -300000, 'cash', 'koreksi', now(), 'Refund parsial bulan 2')`,
    [T3C, pay1.id]
  );

  // Hitung payroll Bulan 2 -> koreksi_lintas_periode berisi tepat 1 baris tanpa PHI
  const run2 = (await asUser(T3A, () => one("select public.hitung_payroll_periode($1::date) r", [bln2]))).r;
  assert.equal(run2.koreksi_lintas_periode.length, 1, "harus ada tepat 1 baris koreksi lintas periode di bulan 2");
  const baris = run2.koreksi_lintas_periode[0];
  assert.equal(baris.payment_id, pay1.id);
  assert.equal(n(baris.delta_idr), -300000);
  assert.deepEqual(baris.staf_terkait, ["drg. Lintas"]);
  assert.ok(baris.tanggal, "tanggal koreksi wajib ada");
  const serialized = JSON.stringify(run2.koreksi_lintas_periode);
  assert.equal(serialized.includes("Pasien Rahasia T3"), false, "tidak boleh memuat nama pasien");
  assert.equal(serialized.includes("RM-T3-PHI"), false, "tidak boleh memuat No. RM");
});

