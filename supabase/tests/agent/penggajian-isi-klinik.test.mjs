/**
 * Manajer menambah profil kompensasi & override fee TANPA mengirim clinic_id (persis seperti aplikasi).
 *   node --test supabase/tests/agent/penggajian-isi-klinik.test.mjs
 */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { buildDb } from "./schema.mjs";
import { bantu } from "./bantu.mjs";

const A = "e7000000-0000-4000-8000-000000000001";
const B = "e7000000-0000-4000-8000-000000000002";
const ADMIN_A = "e7000000-0000-4000-8000-0000000000a1";
const RESEP_A = "e7000000-0000-4000-8000-0000000000c1";
const T_A = "e7000000-0000-4000-8000-000000000301";
const T_B = "e7000000-0000-4000-8000-000000000302";
let db;
const { asUser, one, rejects, siapkanKlinik } = bantu(() => db);
const PROFIL = `insert into public.staff_compensation_profiles (full_name, staff_category, compensation_scheme)
  values ($1, 'perawat', 'gaji_saja') returning id, clinic_id`;
const ATURAN = `insert into public.staff_treatment_fee_rules (staff_profile_id, treatment_id, fee_type, fee_value)
  values ($1, $2, 'persen_net', 50) returning clinic_id`;

before(async () => {
  db = await buildDb();
  await siapkanKlinik(
    { [A]: "Klinik Isi A", [B]: "Klinik Isi B" },
    { [ADMIN_A]: ["admin", A, "Admin A"], [RESEP_A]: ["resepsionis", A, "Resepsionis A"] },
  );
  await db.query(
    `insert into public.treatments (id, clinic_id, kode_treatment, nama_treatment, harga_dasar)
     values ($1, $3, 'ISI-A', 'Tindakan A', 1000), ($2, $4, 'ISI-B', 'Tindakan B', 1000)`,
    [T_A, T_B, A, B],
  );
});

test("profil & aturan fee otomatis masuk klinik manajer", async () => {
  await asUser(ADMIN_A, async () => {
    const p = await one(PROFIL, ["UJI Perawat"]);
    assert.equal(p.clinic_id, A);
    assert.equal((await one(ATURAN, [p.id, T_A])).clinic_id, A);
    await rejects(() => db.query(ATURAN, [p.id, T_B]), /row-level security|lintas klinik/i);
  });
});

test("resepsionis tetap tidak bisa menambah profil", async () => {
  await asUser(RESEP_A, async () => {
    await rejects(() => db.query(PROFIL, ["Tidak boleh"]), /row-level security/i);
  });
});
