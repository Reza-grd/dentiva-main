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
