/**
 * Uji paket keamanan K1 (audit 29 Nov 2026) pada skema produksi ASLI (PGlite):
 *   - HIGH-1: antrean SATUSEHAT — admin/dokter hanya melihat status, payload disensor setelah sukses.
 *   - MED-5 : mencabut sesi staf juga memutus tautan WhatsApp → Eira.
 *   npm run db:keamanan-k1
 */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDb } from "./schema.mjs";

const MIG = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "migrations");
const K1 = readdirSync(MIG).filter((f) => /^\d+_k1_.*\.sql$/.test(f)).sort();

const A = "e1000000-0000-4000-8000-000000000001";
const B = "e1000000-0000-4000-8000-000000000002";
const ADMIN = "e1000000-0000-4000-8000-0000000000a1";
const DOK = "e1000000-0000-4000-8000-0000000000d1";
const RESEP = "e1000000-0000-4000-8000-0000000000c1";
const ADMIN_B = "e1000000-0000-4000-8000-0000000000b1";
const NIK = "3201234567890001";
const LAMA = "e1000000-0000-4000-8000-00000000f001"; // baris sukses sebelum migrasi
const GAGAL = "e1000000-0000-4000-8000-00000000f002";
const ANTRE = "e1000000-0000-4000-8000-00000000f003";
const OBS = "e1000000-0000-4000-8000-00000000f004";
const LOK = "e1000000-0000-4000-8000-00000000f005";

let db;
const asUser = async (uid, fn) => {
  await db.exec("reset role");
  const clinic = (await db.query("select clinic_id from public.users where id = $1", [uid])).rows[0]?.clinic_id;
  await db.query("select set_config('request.jwt.claims', $1, false), set_config('request.jwt.claim.sub', $2, false)",
    [JSON.stringify({ sub: uid, role: "authenticated", app_metadata: { clinic_id: clinic } }), uid]);
  await db.exec("set role authenticated");
  try { return await fn(); } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false)");
  }
};
const asAnon = async (fn) => {
  await db.exec("reset role");
  await db.exec("set role anon");
  try { return await fn(); } finally { await db.exec("reset role"); }
};
const rows = async (sql, p) => (await db.query(sql, p)).rows;
const one = async (sql, p) => (await rows(sql, p))[0];
const rejects = (p, re) => assert.rejects(p, (e) => re.test(e.message));
const pasienPayload = (extra = {}) => JSON.stringify({
  resourceType: "Patient", name: [{ text: "Budi Santoso" }], birthDate: "1990-01-01",
  identifier: [{ system: "https://fhir.kemkes.go.id/id/nik", value: NIK }], ...extra,
});

before(async () => {
  // Skema sampai tepat sebelum K1, isi baris lama, lalu jalankan migrasi K1 (menguji sensor sekali jalan).
  const terakhirSebelumK1 = K1[0].split("_")[0];
  db = await buildDb({ upTo: String(BigInt(terakhirSebelumK1) - 1n) });
  await db.exec(`
    insert into public.clinics (id, name, slug, status) values
      ('${A}', 'Klinik K1 A', 'k1-a', 'active'), ('${B}', 'Klinik K1 B', 'k1-b', 'active');
    insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data)
      select u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', u || '@test.local', '{}'
      from unnest(array['${ADMIN}', '${DOK}', '${RESEP}', '${ADMIN_B}']::uuid[]) u;
    insert into public.users (id, email, full_name, role, clinic_id, status) values
      ('${ADMIN}', 'a@k1.local', 'Admin A', 'admin', '${A}', 'active'),
      ('${DOK}', 'd@k1.local', 'Dokter A', 'dokter', '${A}', 'active'),
      ('${RESEP}', 'r@k1.local', 'Resepsionis A', 'resepsionis', '${A}', 'active'),
      ('${ADMIN_B}', 'b@k1.local', 'Admin B', 'admin', '${B}', 'active');
    insert into public.satusehat_outbox (id, clinic_id, resource_type, payload, status, last_error) values
      ('${LAMA}', '${A}', 'Patient', '${pasienPayload()}', 'success', null),
      ('${GAGAL}', '${A}', 'Patient', '${pasienPayload()}', 'failed_permanent', 'HTTP 400 NIK ${NIK} ditolak, hubungi budi@contoh.id');
  `);
  for (const f of K1) await db.exec(readFileSync(join(MIG, f), "utf8"));
  await db.exec(`
    insert into public.satusehat_outbox (id, clinic_id, resource_type, payload, status) values
      ('${ANTRE}', '${A}', 'Patient', '${pasienPayload()}', 'processing'),
      ('${OBS}', '${A}', 'Observation', '{"resourceType":"Observation","identifier":[{"system":"x","value":"visit-1-ohis"}],"subject":{"display":"Budi Santoso"}}', 'processing'),
      ('${LOK}', '${A}', 'Location', '{"locationId":"loc-1","name":"Ruang 1"}', 'processing');
  `);
});

// ── HIGH-1 ──────────────────────────────────────────────────────────────────
test("migrasi menyensor baris sukses lama: NIK/nama hilang, penanda _disensor", async () => {
  const r = await one(`select payload from public.satusehat_outbox where id = '${LAMA}'`);
  assert.equal(r.payload._disensor, true);
  assert.equal(r.payload.resourceType, "Patient");
  assert.ok(!JSON.stringify(r.payload).includes(NIK));
  assert.ok(!JSON.stringify(r.payload).includes("Budi"));
});

test("pesan galat lama disamarkan (NIK & email)", async () => {
  const r = await one(`select last_error from public.satusehat_outbox where id = '${GAGAL}'`);
  assert.ok(!r.last_error.includes(NIK));
  assert.ok(!r.last_error.includes("budi@contoh.id"));
  assert.match(r.last_error, /\[NIK\].*\[email\]/);
});

test("admin & dokter klinik sendiri melihat kolom status, bukan payload/pasien", async () => {
  for (const uid of [ADMIN, DOK]) {
    await asUser(uid, async () => {
      const r = await rows("select id, resource_type, status, attempt_count, last_error, related_visit_id, trigger_source, created_at from public.satusehat_outbox");
      assert.equal(r.length, 5);
      await rejects(db.query("select payload from public.satusehat_outbox"), /permission denied/);
      await rejects(db.query("select related_patient_id from public.satusehat_outbox"), /permission denied/);
      await rejects(db.query("select triggered_by from public.satusehat_outbox"), /permission denied/);
      await rejects(db.query("select * from public.satusehat_outbox"), /permission denied/);
    });
  }
});

test("resepsionis, klinik lain, dan anon tidak melihat antrean", async () => {
  await asUser(RESEP, async () => assert.equal((await rows("select id from public.satusehat_outbox")).length, 0));
  await asUser(ADMIN_B, async () => assert.equal((await rows("select id from public.satusehat_outbox")).length, 0));
  await asAnon(() => rejects(db.query("select id from public.satusehat_outbox"), /permission denied/));
});

test("'Coba lagi' hanya untuk baris gagal dan hanya ke pending", async () => {
  await asUser(ADMIN, async () => {
    // Tidak boleh menandai sukses / mengubah baris yang sedang antre.
    await rejects(db.query(`update public.satusehat_outbox set status = 'success' where id = '${GAGAL}'`), /row-level security/);
    const antre = await db.query(`update public.satusehat_outbox set status = 'pending' where id = '${ANTRE}' returning id`);
    assert.equal(antre.rows.length, 0);
    // Kolom lain tidak bisa diubah; tidak ada insert/delete dari klien.
    await rejects(db.query(`update public.satusehat_outbox set payload = '{}' where id = '${GAGAL}'`), /permission denied/);
    await rejects(db.query(`update public.satusehat_outbox set last_error = null where id = '${GAGAL}'`), /permission denied/);
    await rejects(db.query(`insert into public.satusehat_outbox (clinic_id, resource_type, payload) values ('${A}', 'Patient', '{}')`), /permission denied/);
    await rejects(db.query(`delete from public.satusehat_outbox where id = '${GAGAL}'`), /permission denied/);
    // Jalur yang dipakai satusehatService.retryOutboxItem.
    const ok = await one(`update public.satusehat_outbox set status = 'pending', attempt_count = 0, next_retry_at = now(), updated_at = now()
                          where id = '${GAGAL}' returning id, status`);
    assert.equal(ok.status, "pending");
  });
  await asUser(ADMIN_B, async () => {
    const r = await db.query(`update public.satusehat_outbox set status = 'pending' where id = '${GAGAL}' returning id`);
    assert.equal(r.rows.length, 0);
  });
});

test("payload antrean tetap utuh untuk sistem; disensor otomatis saat sukses", async () => {
  await db.exec("set role service_role");
  try {
    const antre = await one(`select payload from public.satusehat_outbox where id = '${ANTRE}'`);
    assert.ok(JSON.stringify(antre.payload).includes(NIK), "payload antre dibutuhkan prosesor");
    await db.exec(`update public.satusehat_outbox set status = 'success', satusehat_resource_id = 'P1' where id in ('${ANTRE}', '${OBS}', '${LOK}')`);
    const p = await one(`select payload from public.satusehat_outbox where id = '${ANTRE}'`);
    assert.ok(!JSON.stringify(p.payload).includes(NIK));
    assert.ok(!JSON.stringify(p.payload).includes("Budi"));
    // Kunci teknis yang dipakai prosesor/dedupe dipertahankan.
    const o = await one(`select payload from public.satusehat_outbox where id = '${OBS}'`);
    assert.equal(o.payload.identifier[0].value, "visit-1-ohis");
    assert.ok(!JSON.stringify(o.payload).includes("Budi"));
    const l = await one(`select payload from public.satusehat_outbox where id = '${LOK}'`);
    assert.equal(l.payload.locationId, "loc-1");
    assert.equal(l.payload.name, undefined);
    // Percobaan ulang menulis payload baru (status processing) → utuh lagi sampai sukses berikutnya.
    await db.exec(`update public.satusehat_outbox set status = 'processing', payload = '${pasienPayload()}' where id = '${ANTRE}'`);
    assert.ok(JSON.stringify((await one(`select payload from public.satusehat_outbox where id = '${ANTRE}'`)).payload).includes(NIK));
    // Baris yang lahir langsung sukses juga disensor.
    await db.exec(`insert into public.satusehat_outbox (clinic_id, resource_type, payload, status) values ('${A}', 'Patient', '${pasienPayload()}', 'success')`);
    const baru = await one(`select payload from public.satusehat_outbox where status = 'success' and resource_type = 'Patient' order by created_at desc limit 1`);
    assert.ok(!JSON.stringify(baru.payload).includes(NIK));
  } finally {
    await db.exec("reset role");
  }
});

// ── MED-5 ───────────────────────────────────────────────────────────────────
test("staf_cabut_sesi memutus sesi login, tautan WA, dan sesi Eira", async () => {
  await db.exec(`
    insert into auth.sessions (user_id) values ('${DOK}'), ('${DOK}'), ('${ADMIN}');
    insert into public.wa_tautan_akun (user_id, clinic_id, sender_hash, nomor_tersamar) values
      ('${DOK}', '${A}', 'hash-dok', '0812****01'), ('${ADMIN}', '${A}', 'hash-adm', '0812****02');
    insert into public.wa_sesi_eira (sender_hash, user_id) values ('hash-dok', '${DOK}'), ('hash-adm', '${ADMIN}');
  `);
  const n = await one(`select public.staf_cabut_sesi('${DOK}') n`);
  assert.equal(n.n, 2);
  assert.equal((await one(`select count(*)::int c from public.wa_tautan_akun where user_id = '${DOK}'`)).c, 0);
  assert.equal((await one(`select count(*)::int c from public.wa_sesi_eira where user_id = '${DOK}'`)).c, 0);
  // Pengguna lain tidak tersentuh.
  assert.equal((await one(`select count(*)::int c from public.wa_tautan_akun where user_id = '${ADMIN}'`)).c, 1);
  assert.equal((await one(`select count(*)::int c from auth.sessions where user_id = '${ADMIN}'`)).c, 1);
  await asUser(ADMIN, () => rejects(db.query(`select public.staf_cabut_sesi('${DOK}')`), /permission denied/));
});

test("tautan WA milik sendiri hanya terlihat bila MFA terpenuhi", async () => {
  await asUser(ADMIN, async () => assert.equal((await rows("select id from public.wa_tautan_akun")).length, 1));
  await db.exec(`insert into auth.mfa_factors (user_id, status) values ('${ADMIN}', 'verified')`);
  await asUser(ADMIN, async () => {
    assert.equal((await rows("select id from public.wa_tautan_akun")).length, 0, "sesi aal1 dengan MFA aktif ditolak");
    const r = await db.query("delete from public.wa_tautan_akun returning id");
    assert.equal(r.rows.length, 0);
  });
});
