/**
 * Smoke test migration Dentiva Console tanpa Docker (Postgres WASM via PGlite).
 *
 *   npm run db:smoke
 *
 * 1. Membangun baseline sintetis yang meniru skema lama + policy bocor migration 41
 *    (legacy-baseline.sql — BUKAN salinan produksi; cukup untuk objek yang disentuh Console).
 * 2. Menjalankan semua file supabase/migrations/*.sql berurutan.
 * 3. Memeriksa isolasi tenant, status klinik/user, skema platform, audit, provisioning, billing.
 *
 * Tes pgTAP (supabase/tests/database) tetap wajib dijalankan di staging dengan baseline asli.
 */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..", "..");
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (cond, msg, extra) => {
  if (cond) { pass++; console.log("  ✓", msg); }
  else { fail++; console.log("  ✗", msg, extra !== undefined ? JSON.stringify(extra) : ""); }
};
const q = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];
const expectError = async (sql, re, msg) => {
  try { await db.exec(sql); ok(false, msg, "no error"); }
  catch (e) { ok(re.test(e.message) || re.test(e.code ?? ""), msg, e.message); }
};

const A = "d0000000-0000-0000-0000-000000000000"; // legacy default clinic
const B = "bbbbbbbb-0000-4000-8000-000000000002";
const uA = "a0000000-0000-4000-8000-00000000000a";
const uB = "b0000000-0000-4000-8000-00000000000b";
const uS = "c0000000-0000-4000-8000-00000000000c";
const S = "cccccccc-0000-4000-8000-000000000003";

async function loginAs(userId) {
  await db.exec("reset role");
  const u = await one("select raw_app_meta_data from auth.users where id = $1", [userId]);
  const claims = JSON.stringify({ sub: userId, role: "authenticated", app_metadata: u?.raw_app_meta_data ?? {} });
  await q("select set_config('request.jwt.claims', $1, false), set_config('request.jwt.claim.sub', $2, false)", [claims, userId]);
  await db.exec("set role authenticated");
}
async function logout() {
  await db.exec("reset role");
  await q("select set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false)");
}

console.log("1. Baseline sintetis (skema lama + policy bocor migration 41)");
await db.exec(readFileSync(join(HERE, "legacy-baseline.sql"), "utf8"));

// Data lama di klinik default + klinik B (dibuat manual sebelum Console)
await db.exec(`
  insert into public.clinics (id, name, slug) values ('${B}', 'Klinik B', 'klinik-b'), ('${S}', 'Klinik S', 'klinik-s');
  insert into auth.users (id, email, raw_app_meta_data) values
    ('${uA}', 'a@x.test', '{"clinic_id":"${A}"}'),
    ('${uB}', 'b@x.test', '{"clinic_id":"${B}"}'),
    ('${uS}', 's@x.test', '{"clinic_id":"${S}"}');
  insert into public.users (id, email, full_name, role, clinic_id) values
    ('${uA}', 'a@x.test', 'Admin A', 'admin', '${A}'),
    ('${uB}', 'b@x.test', 'Admin B', 'admin', '${B}'),
    ('${uS}', 's@x.test', 'Admin S', 'admin', '${S}');
  insert into public.patients (no_rm, nama_lengkap, clinic_id) values
    ('A-1', 'Pasien A1', '${A}'), ('A-2', 'Pasien A2', '${A}'), ('B-1', 'Pasien B1', '${B}'), ('S-1', 'Pasien S1', '${S}');
  insert into public.visits (id, patient_id, clinic_id) select gen_random_uuid(), id, clinic_id from public.patients;
  insert into public.treatments (kode_treatment, nama) values ('TRT-001', 'Tambal');
  insert into public.master_bahan (kode_bahan) values ('BHN-001');
  insert into public.visit_treatments (visit_id, treatment_id)
    select v.id, t.id from public.visits v, public.treatments t where v.clinic_id = '${A}' limit 1;
  insert into public.clinic_settings (key, value, clinic_id) values ('clinic_name', 'Klinik A', '${A}');
  insert into public.informed_consents (patient_id) select id from public.patients where no_rm = 'B-1';
`);

await loginAs(uA);
const leak = await one("select count(*)::int as n from public.patients");
ok(leak.n === 4, `SEBELUM migration: admin A melihat ${leak.n} pasien (bocor lintas klinik, sesuai temuan)`);
await logout();

// Bug produksi: process_audit_log() tidak mengisi audit_logs.clinic_id (NOT NULL)
await db.exec(`alter table public.patients enable trigger trg_audit_patients;
               alter table public.visits enable trigger trg_audit_visits;
               alter table public.users enable trigger trg_audit_users;
               alter table public.payments enable trigger trg_audit_payments;`);
await db.exec("set role anon");
const viewLeak = (await one("select count(*)::int as n from public.v_patient_summary")).n;
await db.exec("reset role");
ok(viewLeak === 4, `SEBELUM migration: anon (tanpa login) membaca ${viewLeak} pasien lewat v_patient_summary`);
await loginAs(uA);
await expectError(`insert into public.patients (no_rm, nama_lengkap, clinic_id) values ('A-BUG', 'x', '${A}')`,
  /null value in column "clinic_id"|not-null|23502/, "SEBELUM migration: tambah pasien GAGAL (bug audit produksi direproduksi)");
await logout();

console.log("\n2. Menjalankan 7 migration Console");
const dir = join(REPO, "supabase/migrations");
// Baseline produksi (jika sudah dibuat) dilewati: skema sintetis di atas menggantikannya.
// Migrasi yang butuh skema produksi lengkap diuji terpisah di skema ASLI (npm run db:agent), bukan di baseline sintetis ini.
const REAL_SCHEMA_ONLY = new Set(["20261014090000_ai_agen.sql", "20261015090000_ai_agen_lanjutan.sql", "20261015120000_ai_briefing_agen.sql", "20261016090000_ai_agen_bahan_mirip.sql", "20261016120000_ai_agen_sanity_jumlah.sql", "20261017090000_audit_log_tambah_saja_berantai.sql", "20261017160000_ai_nama_eira.sql", "20261123090000_migrasi_pasien_console.sql", "20261128090000_recall_sop.sql", "20261128120000_recall_perbaikan.sql", "20261130090000_recall_wa.sql", "20261130120000_recall_wa_perbaikan.sql", "20261231130100_jadwal_booking_antrean.sql", "20261231130200_log_audit_perubahan_penting.sql", "20261231130300_stok_obat_keluar.sql", "20261231130500_lab_batal_dan_rujukan.sql", "20261231140100_stok_belum_dihitung.sql", "20261231140200_target_biaya_diteruskan.sql", "20261231140300_templat_bawaan.sql", "20261231140400_penyiapan_klinik.sql"]);
for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql") && !f.includes("_baseline")).sort()) {
  if (REAL_SCHEMA_ONLY.has(f)) { console.log("  ↷", f, "(diuji di db:agent pada skema produksi asli)"); continue; }
  let sql = readFileSync(join(dir, f), "utf8");
  sql = sql.replace(/create extension if not exists pg_cron with schema extensions;/gi, "-- (pg_cron stub)");
  try {
    await db.exec(sql);
    ok(true, f);
  } catch (e) {
    ok(false, f, e.message);
    process.exit(1);
  }
}

console.log("\n3. Isolasi tenant");
await loginAs(uA);
ok((await one("select public.get_user_clinic_id() as c")).c === A, "get_user_clinic_id() admin A = klinik A");
// Sejak tahap 2 (B06) admin klinik tidak membaca tabel pasien/kunjungan sama sekali (hanya antrean & laporan agregat via RPC);
// yang penting: tidak pernah melihat data klinik lain (≤ jumlah milik sendiri, di sini 0).
ok((await one("select count(*)::int as n from public.patients")).n === 0, "admin A tidak membaca data pasien (tahap 2) dan tidak melihat klinik lain");
ok((await one("select count(*)::int as n from public.visits")).n === 0, "admin A tidak membaca kunjungan (tahap 2) dan tidak melihat klinik lain");
ok((await one("select count(*)::int as n from public.clinics")).n === 1, "clinics: hanya klinik sendiri");
ok((await one("select count(*)::int as n from public.informed_consents")).n === 0, "informed_consents klinik B tidak terlihat (kolom baru)");
await expectError(`insert into public.clinic_settings (clinic_id, key, value) values ('${B}', 'x', 'y')`, /row-level security|42501/, "tidak bisa menulis ke klinik B");
await db.exec(`insert into public.clinic_settings (key, value) values ('auto', '1')`);
ok((await one(`select clinic_id from public.clinic_settings where key = 'auto'`)).clinic_id === A, "clinic_id terisi otomatis dari JWT");
await db.exec(`insert into public.clinic_settings (key, value) values ('clinic_name', 'Klinik A Baru')
               on conflict (clinic_id, key) do update set value = excluded.value`);
ok((await one(`select value from public.clinic_settings where key = 'clinic_name'`)).value === "Klinik A Baru", "upsert onConflict clinic_id,key berfungsi (seperti PostgREST)");
await logout();

await loginAs(uB);
ok((await one("select count(*)::int as n from public.patients")).n === 0, "admin B tidak membaca data pasien (tahap 2)");
await db.exec(`insert into public.treatments (kode_treatment, nama) values ('TRT-001', 'Tambal B')`);
ok((await one("select count(*)::int as n from public.treatments")).n === 1, "klinik B bisa memakai kode TRT-001 sendiri (UNIQUE per klinik)");
const visitA = await one(`select id from public.visits where clinic_id = '${A}' limit 1`);
ok(visitA === undefined, "admin B tidak melihat kunjungan klinik A");
await logout();
const vA = (await one(`select id from public.visits where clinic_id = '${A}' limit 1`)).id;
await loginAs(uB);
await expectError(`insert into public.visit_treatments (visit_id) values ('${vA}')`, /row-level security|42501/, "tidak bisa menautkan visit_treatments ke kunjungan klinik A");
await logout();

console.log("\n4. Klinik/user nonaktif & klaim JWT");
await db.exec(`update public.clinics set status = 'suspended', suspended_reason = 'Tes' where id = '${S}'`);
await loginAs(uS);
ok((await one("select public.get_user_clinic_id() as c")).c === null, "klinik suspended → get_user_clinic_id() NULL");
ok((await one("select count(*)::int as n from public.patients")).n === 0, "klinik suspended tidak melihat pasiennya");
const st = await one("select * from public.get_my_account_status()");
ok(st && st.has_access === false && st.suspended_reason === "Tes", "get_my_account_status() tetap terbaca + alasan", st);
await logout();

await db.exec(`update auth.users set raw_app_meta_data = '{"clinic_id":"${B}"}' where id = '${uA}'`);
await loginAs(uA);
ok((await one("select count(*)::int as n from public.patients")).n === 0, "klaim clinic_id palsu ditolak");
await logout();
await db.exec(`update auth.users set raw_app_meta_data = '{}' where id = '${uA}'`);
await loginAs(uA);
ok((await one("select count(*)::int as n from public.patients")).n === 0, "tanpa klaim: tidak ada fallback ke klinik default");
await logout();
await db.exec(`update auth.users set raw_app_meta_data = '{"clinic_id":"${A}"}' where id = '${uA}'`);

await db.exec(`update public.users set status = 'suspended' where id = '${uB}'`);
ok((await one(`select is_active from public.users where id = '${uB}'`)).is_active === false, "status→is_active disinkronkan trigger");
await loginAs(uB);
ok((await one("select count(*)::int as n from public.patients")).n === 0, "user suspended tidak melihat data");
await logout();
await db.exec(`update public.users set is_active = true where id = '${uB}'`);
ok((await one(`select status from public.users where id = '${uB}'`)).status === "active", "is_active (kode lama)→status disinkronkan trigger");

console.log("\n5. Skema platform tertutup & audit append-only");
await loginAs(uA);
await expectError("select * from platform.operators", /permission denied/, "authenticated tidak bisa membaca platform.operators");
await expectError("select public.billing_settle_midtrans_order('x','success',1,'{}')", /permission denied/, "authenticated tidak bisa memanggil wrapper billing");
await db.exec("select public.record_login()");
ok((await one("select last_login_at is not null as ok from public.users where id = auth.uid()")).ok, "record_login() mengisi last_login_at (audit trigger tidak gagal)");
await logout();
await db.exec(`insert into auth.users (id, email) values ('0e000000-0000-4000-8000-0000000000e0', 'op@dentiva.test');
               insert into platform.operators (user_id, full_name, role) values ('0e000000-0000-4000-8000-0000000000e0', 'Op', 'owner');
               insert into platform.audit_logs (operator_id, action, target_type) values ('0e000000-0000-4000-8000-0000000000e0', 'clinics.suspend', 'clinic');`);
await expectError("update platform.audit_logs set reason = 'x'", /append-only/, "UPDATE audit_logs diblokir");
await expectError("delete from platform.audit_logs", /append-only/, "DELETE audit_logs diblokir");
await expectError("update platform.operators set is_active = false", /owner terakhir/, "owner terakhir terlindungi");
await expectError("insert into platform.audit_logs (action, target_type) values ('Bad Action', 'x')", /check/, "format action divalidasi CHECK");
await expectError(`insert into platform.operators (user_id, full_name, role) values ('${uA}', 'X', 'support')`, /user klinik/, "user klinik tidak bisa jadi operator");

console.log("\n6. provision_clinic");
await db.exec(`insert into auth.users (id, email) values ('d0000000-0000-4000-8000-0000000000d1', 'owner@baru.test')`);
const plan = (await one("select id from public.subscription_plans where name = 'Pro'")).id;
const newId = (await one(`select platform.provision_clinic('d0000000-0000-4000-8000-0000000000d1', 'owner@baru.test', 'Owner Baru', null,
  'Klinik Baru', 'klinik-baru', null, null, null, 'Bandung', null, '${plan}', 14, '0e000000-0000-4000-8000-0000000000e0') as id`)).id;
ok(!!newId, "klinik baru dibuat");
const nc = await one(`select status, trial_ends_at > now() + interval '13 days' as trial_ok from public.clinics where id = '${newId}'`);
ok(nc.status === "trial" && nc.trial_ok, "status trial 14 hari");
ok((await one(`select raw_app_meta_data->>'clinic_id' as c from auth.users where id = 'd0000000-0000-4000-8000-0000000000d1'`)).c === newId, "klaim JWT pemilik terisi");
ok((await one(`select count(*)::int as n from public.tier_weights where clinic_id = '${newId}'`)).n === 3, "tier_weights disalin dari klinik warisan");
ok((await one(`select value from public.clinic_settings where clinic_id = '${newId}' and key = 'clinic_name'`)).value === "Klinik Baru", "clinic_settings awal dibuat");
await expectError(`select platform.provision_clinic('${uB}', 'x@x', 'X', null, 'Dup', 'klinik-baru', null, null, null, null, null, '${plan}', 14, null)`, /sudah dipakai/, "slug duplikat ditolak");
await loginAs("d0000000-0000-4000-8000-0000000000d1");
ok((await one("select public.get_user_clinic_id() as c")).c === newId, "pemilik (invited) langsung punya akses ke klinik trial");
ok((await one("select count(*)::int as n from public.patients")).n === 0, "klinik baru tidak melihat pasien klinik lain");
await logout();

console.log("\n7. Billing");
const inv = await one(`select * from platform.create_invoice('${B}', current_date, current_date + 29, 500000, 55000, current_date + 7, 'tes', null)`);
ok(/^INV-\d{4}-\d{6}$/.test(inv.number) && Number(inv.total_idr) === 555000, `invoice ${inv.number} total 555000`);
const p1 = await one(`select * from platform.confirm_manual_payment('${inv.id}', 300000, now(), 'TRF-1', null, null)`);
const p2 = await one(`select * from platform.confirm_manual_payment('${inv.id}', 255000, now(), 'TRF-2', null, null)`);
ok(p1.invoice_status === "open" && p2.invoice_status === "paid", "bayar sebagian → open, pelunasan → paid");
await expectError(`select * from platform.confirm_manual_payment('${inv.id}', 1, now(), 'TRF-3', null, null)`, /sudah berstatus/, "tidak bisa bayar invoice lunas");
const reg = await one(`select * from public.billing_register_midtrans_order('ORD-1', '${B}', '${plan}', 'monthly')`);
ok(Number(reg.amount_idr) === 599000, "order Midtrans: nominal dari katalog (599000)");
ok((await one(`select public.billing_settle_midtrans_order('ORD-1', 'success', 1, '{}') as r`)).r === "amount_mismatch", "nominal tidak cocok ditolak");
ok((await one(`select public.billing_settle_midtrans_order('ORD-1', 'success', 599000, '{}') as r`)).r === "confirmed", "settlement mengonfirmasi");
ok((await one(`select public.billing_settle_midtrans_order('ORD-1', 'success', 599000, '{}') as r`)).r === "already_confirmed", "notifikasi ulang idempoten");
ok((await one(`select public.billing_settle_midtrans_order('ORD-X', 'success', 599000, '{}') as r`)).r === "unknown_order", "order tak dikenal (mis. replay custom_field) diabaikan");
ok((await one(`select status from public.clinic_subscriptions where clinic_id = '${B}' order by current_period_end desc limit 1`)).status === "active", "langganan klinik B aktif setelah bayar");
const reg2 = await one(`select * from public.billing_register_midtrans_order('ORD-2', '${B}', '${plan}', 'yearly')`);
ok((await one(`select public.billing_settle_midtrans_order('ORD-2', 'failed', 0, '{}') as r`)).r === "failed", "checkout gagal dicatat");
ok((await one(`select status from public.clinic_subscriptions where clinic_id = '${B}' order by current_period_end desc limit 1`)).status === "active", "checkout gagal TIDAK mengubah langganan jadi past_due");
ok(!!reg2, "register tahunan OK");

console.log("\n8. Usage & dashboard");
await db.exec(`insert into public.notification_logs (clinic_id, status, "timestamp") values ('${A}', 'sent', now() - interval '1 day')`);
const n = (await one("select platform.collect_usage_daily() as n")).n;
ok(n >= 4, `collect_usage_daily() menulis ${n} baris`);
const dash = (await one("select platform.dashboard_summary(14) as d")).d;
ok(dash.clinicsByStatus && typeof dash.mrrIdr === "number", "dashboard_summary() valid", dash);
ok((await q("select * from platform.clinic_overview")).length === 4, "view clinic_overview (4 klinik)");
// clinic_health() memakai kolom produksi yang tidak ada di baseline sintetis → cek hak akses saja
const healthAcl = await one(`select has_function_privilege('authenticated', 'platform.clinic_health(int)', 'execute') as auth_exec,
  has_function_privilege('service_role', 'platform.clinic_health(int)', 'execute') as svc_exec`);
ok(!healthAcl.auth_exec && healthAcl.svc_exec, "clinic_health() hanya untuk service_role (console-api)", healthAcl);
ok((await q("select jobname from cron.job where jobname like 'platform-%'")).length === 2, "2 job cron platform terdaftar");

console.log("\n9. Kualitas policy");
const wrapped = await q(`select policyname, qual from pg_policies where schemaname='public' and tablename='patients'`);
const unwrapped = wrapped.filter((p) => /get_user_clinic_id\(\)|has_permission\(/.test(p.qual ?? "") && !/SELECT/i.test(p.qual ?? ""));
ok(unwrapped.length === 0, "semua pemanggilan fungsi di policy patients dibungkus (select …)", wrapped);
const pk = await q(`select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
                    where i.indrelid = 'public.tier_weights'::regclass and i.indisprimary order by a.attname`);
ok(pk.map((r) => r.attname).join(",") === "clinic_id,tier", "PK tier_weights = (clinic_id, tier)");
const noRls = await q(`select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
  join pg_attribute a on a.attrelid=c.oid and a.attname='clinic_id' where n.nspname='public' and c.relkind='r' and not c.relrowsecurity`);
ok(noRls.length === 0, "semua tabel ber-clinic_id punya RLS aktif", noRls);

console.log("\n10. Bug & kondisi produksi");
await loginAs(uA);
// Sejak tahap 2 admin tidak boleh menambah pasien (hanya resepsionis); penolakan RLS adalah perilaku yang benar.
await expectError(`insert into public.patients (nama_lengkap) values ('Pasien setelah perbaikan')`, /row-level security|42501/, "admin klinik tidak bisa menambah pasien (tahap 2)");
await logout();
await db.exec(`insert into public.patients (nama_lengkap, clinic_id) values ('Pasien setelah perbaikan', '${A}')`);
await loginAs(uA);
ok((await one(`select count(*)::int as n from public.audit_logs where module = 'patients' and action = 'INSERT' and clinic_id = '${A}'`)).n >= 1,
  "SESUDAH migration: tambah pasien berhasil + audit tercatat dengan clinic_id");
ok((await one(`select count(*)::int as n from public.users`)).n === 1,
  "policy produksi 'Authenticated can view users' (true) tertutup: hanya user klinik sendiri");
await logout();
await db.exec(`update public.users set full_name = 'Admin B (Console)' where id = '${uB}'`);
ok(true, "update user tanpa JWT (Console) tidak gagal karena audit");
ok((await one(`select count(*)::int as n from storage.buckets where id in ('radiologi','klinik','patient-photos') and public`)).n === 0,
  "bucket radiologi/klinik/patient-photos kini privat");
ok((await one(`select public from storage.buckets where id = 'avatars'`)).public === true, "bucket avatars tetap publik");
ok((await one(`select count(*)::int as n from information_schema.columns where table_name = 'patient_visits' and column_name = 'clinic_id'`)).n === 1,
  "patient_visits (tabel lama produksi) mendapat clinic_id");

await db.exec("set role anon");
await expectError("select * from public.v_patient_summary", /permission denied/, "anon tidak bisa lagi membaca v_patient_summary");
await db.exec("reset role");
await loginAs(uB);
const viewRows = (await q("select clinic_id from public.v_patient_summary")).map((r) => r.clinic_id);
ok(viewRows.every((c) => c === B), "v_patient_summary (security_invoker) tidak pernah memuat pasien klinik lain (admin: 0 baris sejak tahap 2)", viewRows);
await logout();

ok((await one(`select data_type from information_schema.columns where table_name = 'patients' and column_name = 'no_wa'`)).data_type === "text",
  "patients.no_wa muat ciphertext PGP: (text, bukan varchar(20))");
await db.exec(`update public.patients set no_wa = 'PGP:' || repeat('x', 200) where clinic_id = '${B}'`);
ok((await one(`select length(no_wa) as n from public.v_patient_summary where clinic_id = '${B}'`)).n === 204,
  "v_patient_summary dibangun ulang dan tetap menampilkan no_wa");
ok((await one(`select reloptions::text as o from pg_class where oid = 'public.v_patient_summary'::regclass`)).o.includes("security_invoker=true"),
  "v_patient_summary tetap security_invoker setelah dibangun ulang");

// Layar antrean TV
ok((await one(`select public.queue_initials('Budi  Santoso Putra') as i`)).i === "B. S.", "queue_initials: hanya 2 inisial");
ok((await one(`select public.queue_initials(null) as i`)).i === "-", "queue_initials: nama kosong → '-'");
await db.exec("set role anon");
ok((await one(`select public.get_queue_display('pendek') as r`)).r.ok === false, "anon: token tidak valid → ok=false tanpa data");
await expectError("select * from public.queue_display_links", /permission denied/, "anon tidak bisa membaca tabel tautan layar antrean");
await expectError("select public.create_queue_display_link('x')", /permission denied/, "anon tidak bisa membuat tautan layar antrean");
await db.exec("reset role");
await loginAs(uB);
await expectError("insert into public.queue_display_links (clinic_id, token_hash, token_hint) values ('" + B + "', 'x', 'x')",
  /permission denied/, "staf tidak bisa menulis tabel tautan langsung (hanya lewat RPC)");
await logout();
await db.exec("set role anon");
await expectError("select public.get_my_account_status()", /permission denied/, "anon tidak bisa memanggil RPC SECURITY DEFINER");
await db.exec("reset role");
const mutable = await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind = 'f'
    and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`);
ok(mutable.length === 0, "semua fungsi public punya search_path tetap", mutable.map((m) => m.proname));

console.log("\n11. Tindak lanjut keamanan (security_followups)");
const uD = "a0000000-0000-4000-8000-00000000000d";
await db.exec(`insert into auth.users (id, email, raw_app_meta_data) values ('${uD}', 'd@x.test', '{"clinic_id":"${A}"}');
               insert into public.users (id, email, full_name, role, clinic_id, status) values ('${uD}', 'd@x.test', 'Dokter A', 'dokter', '${A}', 'invited');`);
await loginAs(uD);
await db.exec("select public.record_login()");
await logout();
ok((await one(`select status from public.users where id = '${uD}'`)).status === "active", "record_login(): dokter invited → active (tidak diblokir guard)");
await loginAs(uD);
await expectError(`update public.users set role = 'admin' where id = '${uD}'`, /Hanya admin klinik/, "dokter TIDAK bisa menjadikan dirinya admin (celah users_update_own)");
await db.exec(`update public.users set full_name = 'drg. Dokter A' where id = '${uD}'`);
ok(true, "dokter tetap bisa mengubah profil sendiri (nama)");
await logout();
await loginAs(uA);
await db.exec(`update public.users set role = 'resepsionis' where id = '${uD}'`);
ok((await one(`select role from public.users where id = '${uD}'`)).role === "resepsionis", "admin klinik bisa mengubah role staf");
await expectError(`update public.users set status = 'suspended' where id = '${uD}'`, /khusus untuk tim Dentiva/, "admin klinik tidak bisa memakai status 'suspended'");
await logout();
await db.exec(`update public.users set status = 'suspended' where id = '${uD}'`); // oleh Console (tanpa JWT)
await loginAs(uA);
await expectError(`update public.users set is_active = true where id = '${uD}'`, /tim Dentiva/, "admin klinik tidak bisa membatalkan suspend dari Console (via is_active)");
await expectError(`update public.users set clinic_id = '${B}' where id = '${uD}'`, /clinic_id|row-level/, "clinic_id pengguna tidak bisa dipindah");
await logout();

// Storage per klinik
await db.exec(`insert into storage.objects (bucket_id, name) values
  ('radiologi', '${A}/p1/xray.png'), ('radiologi', '${B}/p9/xray.png'), ('klinik', 'legacy-patient/foto.jpg')`);
await loginAs(uA);
const objsA = (await q(`select name from storage.objects order by name`)).map((r) => r.name);
ok(objsA.length === 1 && objsA.includes("legacy-patient/foto.jpg"),
  "admin hanya melihat file administratif; radiologi hanya dokter", objsA);
await expectError(`insert into storage.objects (bucket_id, name) values ('radiologi', '${B}/p9/sisip.png')`, /row-level security|42501/, "tidak bisa mengunggah ke folder klinik B");
await expectError(`insert into storage.objects (bucket_id, name) values ('radiologi', '${A}/p1/baru.png')`, /row-level security|42501/, 'admin tidak bisa mengunggah radiologi');

await expectError(`insert into storage.objects (bucket_id, name) values ('avatars', '${uB}/foto.png')`, /row-level security|42501/, "avatar tidak bisa ditulis ke folder user lain");
await db.exec(`insert into storage.objects (bucket_id, name) values ('avatars', '${uA}/foto.png')`);
ok(true, "avatar bisa ditulis ke folder sendiri");
await logout();
await loginAs(uB);
const objsB = (await q(`select name from storage.objects where bucket_id in ('radiologi', 'klinik') order by name`)).map((r) => r.name);
ok(objsB.length === 0, "admin B tidak melihat radiologi maupun file warisan", objsB);
await logout();

// Nomor RM per klinik
// Penomoran RM dites lewat superuser (admin tidak boleh menambah pasien sejak tahap 2); yang diuji adalah pemicu nomornya.
await logout();
const rmA = await one(`insert into public.patients (nama_lengkap, clinic_id) values ('Pasien RM A', '${A}') returning no_rm, clinic_id`);
const newClinic = (await one(`select clinic_id from public.users where id = 'd0000000-0000-4000-8000-0000000000d1'`)).clinic_id;
const rmNew = (await one(`insert into public.patients (nama_lengkap, clinic_id) values ('Pasien pertama', '${newClinic}') returning no_rm`)).no_rm;
const rmNew2 = (await one(`insert into public.patients (nama_lengkap, clinic_id) values ('Pasien kedua', '${newClinic}') returning no_rm`)).no_rm;
ok(rmNew === "RM-000001" && rmNew2 === "RM-000002", `klinik baru mulai dari RM-000001 (${rmNew}, ${rmNew2})`);
ok(/^RM-\d{6}$/.test(rmA.no_rm) && rmA.clinic_id === A, `klinik warisan melanjutkan nomornya (${rmA.no_rm})`);

// L01: baris tindakan/obat kunjungan LUNAS tidak boleh diubah, dihapus, atau DIPINDAH ke kunjungan lain (superuser + klaim JWT: RLS dilewati, pemicu tetap jalan).
await logout();
const [vPaid] = (await q(`select id from public.visits where clinic_id = '${A}' limit 1`));
const [vOther] = (await q(`select id from public.visits where clinic_id = '${A}' and id <> '${vPaid.id}' limit 1`));
const obatRow = await one(`insert into public.visit_obat (clinic_id, visit_id, nama_obat, qty, harga_satuan) values ('${A}', '${vPaid.id}', 'Uji', 1, 1000) returning id`);
await db.exec(`insert into public.payments (clinic_id, visit_id, total_bayar, jumlah_bayar, metode_pembayaran, status_pembayaran, invoice_number) values ('${A}', '${vPaid.id}', 1000, 1000, 'cash', 'paid', 'INV-UJI')`);
await q("select set_config('request.jwt.claims', $1, false), set_config('request.jwt.claim.sub', $2, false)", [JSON.stringify({ sub: uA, role: "authenticated", app_metadata: { clinic_id: A } }), uA]);
await expectError(`update public.visit_obat set qty = 9 where id = '${obatRow.id}'`, /lunas|42501/, "L01: ubah qty obat kunjungan lunas ditolak");
await expectError(`update public.visit_obat set visit_id = '${vOther.id}' where id = '${obatRow.id}'`, /lunas|dipindahkan|42501/, "L01: PINDAH obat kunjungan lunas ke kunjungan lain ditolak");
await expectError(`delete from public.visit_obat where id = '${obatRow.id}'`, /lunas|42501/, "L01: hapus obat kunjungan lunas ditolak");
await q("select set_config('request.jwt.claims', '', false), set_config('request.jwt.claim.sub', '', false)");

// Cron SATUSEHAT
const cronCmd = (await one(`select command from cron.job where jobname = 'process-satusehat-outbox'`))?.command ?? "";
ok(/vault\.decrypted_secrets/.test(cronCmd) && !/YOUR_SERVICE_ROLE_KEY/.test(cronCmd), "cron SATUSEHAT memakai Vault, bukan placeholder");

// Pendaftaran klinik mandiri (menunggu persetujuan)
console.log("\n9. Pendaftaran mandiri");
const uR = "e0000000-0000-4000-8000-0000000000e1", uU = "e0000000-0000-4000-8000-0000000000e2";
await db.exec(`insert into auth.users (id, email, email_confirmed_at) values ('${uR}', 'daftar@klinik.test', now()), ('${uU}', 'belum@klinik.test', null)`);
const regSql = `select public.register_clinic('Klinik Senyum Ceria', '0812-3456-7890', 'Bandung', 'Jawa Barat', 'drg. Rina', '081234567890') as id`;
await db.exec("set role anon");
await expectError(regSql, /permission denied/, "anon tidak bisa memanggil register_clinic");
await db.exec("reset role");
await loginAs(uU);
await expectError(regSql, /Verifikasi email/, "email belum terverifikasi ditolak");
await logout();
await loginAs(uR);
await expectError(`select public.register_clinic('Klinik X', '12', null, null, 'drg. X', '12')`, /telepon tidak valid/, "nomor telepon divalidasi");
const regId = (await one(regSql)).id;
ok(!!regId, "klinik pendaftaran mandiri dibuat");
await expectError(regSql, /sudah terhubung/, "satu akun hanya bisa mendaftarkan satu klinik");
await logout();
const rc = await one(`select c.status, c.slug, c.trial_ends_at, u.role, u.status as ustatus from public.clinics c join public.users u on u.clinic_id = c.id where c.id = '${regId}'`);
ok(rc.status === "pending" && rc.trial_ends_at === null, "status klinik 'pending' tanpa masa trial", rc);
ok(rc.slug === "klinik-senyum-ceria" && rc.role === "admin", "slug dibuat dari nama; pemilik = admin", rc);
await loginAs(uR);
ok((await one("select public.get_user_clinic_id() as c")).c === null, "klinik pending belum punya akses data (RLS)");
ok((await one("select has_access from public.get_my_account_status()")).has_access === false, "status akun: menunggu (has_access=false)");
const cPlans = await q("select * from public.get_checkout_plans()");
ok(cPlans.length >= 1, "klinik pending bisa melihat paket untuk checkout", cPlans.length);
await logout();
// Checkout: bayar = klinik pending langsung aktif
const cPlan = cPlans[0];
await one(`select * from public.billing_register_midtrans_order('ORD-CK', '${regId}', '${cPlan.id}', 'monthly')`);
await loginAs(uR);
ok((await one("select status from public.get_checkout_status('ORD-CK')")).status === "pending", "pemilik melihat status order miliknya");
await logout();
await loginAs(uA);
ok((await q("select * from public.get_checkout_status('ORD-CK')")).length === 0, "klinik lain tidak melihat order ini");
await logout();
ok((await one(`select public.billing_settle_midtrans_order('ORD-CK', 'success', ${Math.round(Number(cPlan.price_monthly))}, '{}') as r`)).r === "confirmed", "checkout klinik pending terkonfirmasi");
const ck = await one(`select status, activated_at from public.clinics where id = '${regId}'`);
ok(ck.status === "active" && ck.activated_at !== null, "pembayaran mengaktifkan klinik pending", ck);
await loginAs(uR);
ok((await one("select has_access from public.get_my_account_status()")).has_access === true, "setelah bayar pemilik langsung punya akses");
await logout();
await db.exec(`update auth.users set email_confirmed_at = now() where id = '${uB}'`);
await loginAs(uB);
await expectError(regSql, /sudah terhubung/, "staf klinik lain tidak bisa mendaftarkan klinik baru");
await logout();

// KFA: kolom verifikasi hanya bisa diisi service_role (Edge Function satusehat-kfa)
console.log("\n10. Verifikasi KFA");
await loginAs(uB);
const mb = await one(`insert into public.master_bahan (kode_bahan, kode_kfa, kfa_nama, kfa_verified_at) values ('OBT-KFA-1', '93000001', 'Palsu', now()) returning id, kfa_verified_at, kfa_nama`);
ok(mb.kfa_verified_at === null && mb.kfa_nama === null, "browser tidak bisa menandai kode KFA terverifikasi saat insert");
await logout();
await q(`select set_config('request.jwt.claims', '{"role":"service_role"}', false)`);
await db.exec(`update public.master_bahan set kode_kfa = '93001234', kfa_nama = 'Amoxicillin 500 mg', kfa_verified_at = now() where id = '${mb.id}'`);
await q(`select set_config('request.jwt.claims', '', false)`);
ok((await one(`select kfa_verified_at is not null as v from public.master_bahan where id = '${mb.id}'`)).v, "service_role bisa menyimpan verifikasi KFA");
await loginAs(uB);
await db.exec(`update public.master_bahan set kfa_verified_at = now() - interval '1 day', kfa_nama = 'Ubah' where id = '${mb.id}'`);
ok((await one(`select kfa_nama from public.master_bahan where id = '${mb.id}'`)).kfa_nama === "Amoxicillin 500 mg", "browser tidak bisa mengubah nama/verifikasi KFA");
await db.exec(`update public.master_bahan set kode_kfa = '93009999' where id = '${mb.id}'`);
ok((await one(`select kfa_verified_at is null as v from public.master_bahan where id = '${mb.id}'`)).v, "kode KFA diubah dari browser → status verifikasi dihapus");
await logout();

// WhatsApp Cloud API: status Meta & pesan masuk hanya ditulis server; pesan masuk hanya terlihat admin kliniknya.
console.log("\n11. WhatsApp Cloud API");
await db.exec(`alter table public.patients add column if not exists wa_consent boolean`); // ada di produksi, tidak di baseline sintetis
const pB1 = (await one(`select id from public.patients where no_rm = 'B-1'`)).id;
await db.exec(`update public.patients set wa_consent = true where id = '${pB1}'`);
await db.exec(`insert into public.notification_logs (clinic_id, patient_id, message_type, status, provider, provider_message_id, recipient_hash, delivery_status)
  values ('${B}', '${pB1}', 'reminder_day', 'sent', 'meta', 'wamid.T1', 'sidik-b1', 'accepted')`);
await loginAs(uB);
// Aman bila insert ditolak RLS, atau diterima dengan kolom Meta dikosongkan trigger.
const palsu = await one(`insert into public.notification_logs (clinic_id, message_type, status, provider_message_id, delivery_status)
  values ('${B}', 'manual', 'sent', 'wamid.PALSU', 'read') returning provider_message_id, delivery_status`).catch(() => null);
await logout();
ok((palsu === null || (palsu.provider_message_id === null && palsu.delivery_status === null))
  && (await one(`select count(*)::int as n from public.notification_logs where provider_message_id = 'wamid.PALSU'`)).n === 0,
  "browser tidak bisa mengisi ID pesan / status pengiriman Meta");
// Produksi mengizinkan staf mencatat log sendiri (kebijakan lama) — trigger tetap harus mengosongkan kolom Meta.
await db.exec(`alter table public.notification_logs disable row level security; grant insert, select, update on public.notification_logs to authenticated`);
await loginAs(uB);
const lolos = await one(`insert into public.notification_logs (clinic_id, message_type, status, provider, provider_message_id, recipient_hash, delivery_status)
  values ('${B}', 'manual', 'sent', 'meta', 'wamid.PALSU2', 'x', 'read') returning id, provider, provider_message_id, recipient_hash, delivery_status`);
ok([lolos.provider, lolos.provider_message_id, lolos.recipient_hash, lolos.delivery_status].every((v) => v === null), "trigger mengosongkan kolom Meta pada insert dari browser");
await db.exec(`update public.notification_logs set delivery_status = 'failed', provider_message_id = 'wamid.T1' where provider_message_id = 'wamid.T1' or id = '${lolos.id}'`);
await logout();
ok((await one(`select delivery_status from public.notification_logs where provider_message_id = 'wamid.T1'`)).delivery_status === "accepted", "trigger menolak perubahan status Meta dari browser");
await db.exec(`delete from public.notification_logs where id = '${lolos.id}'; alter table public.notification_logs enable row level security`);
await loginAs(uB);
await expectError(`select public.wa_catat_status('wamid.T1', 'read', now())`, /permission denied|42501/, "browser tidak bisa memanggil wa_catat_status");
await expectError(`select public.wa_cabut_persetujuan('sidik-b1')`, /permission denied|42501/, "browser tidak bisa memanggil wa_cabut_persetujuan");
await logout();
ok((await one(`select public.wa_catat_status('wamid.T1', 'read', now()) as r`)).r === true, "server mencatat status 'read'");
ok((await one(`select public.wa_catat_status('wamid.T1', 'delivered', now()) as r`)).r === false, "status tidak mundur (delivered setelah read diabaikan)");
ok((await one(`select delivery_status from public.notification_logs where provider_message_id = 'wamid.T1'`)).delivery_status === "read", "status tetap 'read'");
ok((await one(`select public.wa_catat_status('wamid.TIDAK-ADA', 'read', now()) as r`)).r === false, "status untuk pesan tak dikenal diabaikan");
await db.exec(`insert into public.whatsapp_inbound (wamid, clinic_id, patient_id, sender_hash, message_type) values
  ('wamid.IN-B', '${B}', '${pB1}', 'sidik-b1', 'text'), ('wamid.IN-A', '${A}', null, 'sidik-a', 'text')`);
await expectError(`insert into public.whatsapp_inbound (wamid, sender_hash, message_type) values ('wamid.IN-B', 'x', 'text')`, /duplicate|23505/, "pesan masuk yang sama tidak tercatat dua kali");
await loginAs(uB);
ok((await q(`select wamid from public.whatsapp_inbound`)).map((r) => r.wamid).join() === "wamid.IN-B", "admin klinik B hanya melihat pesan masuk kliniknya");
await expectError(`insert into public.whatsapp_inbound (wamid, clinic_id, sender_hash, message_type) values ('wamid.X', '${B}', 'x', 'text')`, /permission denied|row-level security|42501/, "browser tidak bisa menulis pesan masuk");
await logout();
ok((await one(`select public.wa_cabut_persetujuan('sidik-b1') as n`)).n === 1, "BERHENTI mencabut persetujuan pasien yang dikirimi pesan");
ok((await one(`select wa_consent from public.patients where id = '${pB1}'`)).wa_consent === false, "wa_consent pasien menjadi false");

// Invoice langganan klinik (20261114120000)
console.log("Invoice langganan klinik");
const hargaPro = Number((await one(`select price_monthly from public.subscription_plans where id = '${plan}'`)).price_monthly);
await loginAs(uB);
const inv1 = (await one(`select public.billing_minta_invoice('${plan}', 'monthly') as j`)).j;
ok(inv1.invoice.status === "open" && /^INV-\d{4}-\d{6}$/.test(inv1.invoice.number), "manajer klinik mendapat invoice terbuka bernomor resmi");
ok(Number(inv1.invoice.total_idr) === Math.round(hargaPro), "nominal invoice diambil dari katalog paket di server");
ok(inv1.bill_to && typeof inv1.bill_to.name === "string", "invoice menyertakan data penagihan klinik");
const inv2 = (await one(`select public.billing_minta_invoice('${plan}', 'monthly') as j`)).j;
ok(inv2.invoice.number === inv1.invoice.number, "permintaan ulang paket & siklus sama memakai invoice yang sama");
const inv3 = (await one(`select public.billing_minta_invoice('${plan}', 'yearly') as j`)).j;
ok(inv3.invoice.number !== inv1.invoice.number, "siklus berbeda membuat invoice baru");
const daftar = (await one(`select public.billing_invoice_klinik() as j`)).j;
ok(daftar.invoices.some((i) => i.number === inv3.invoice.number) && !daftar.invoices.some((i) => i.number === inv1.invoice.number), "daftar invoice klinik tidak memuat permintaan yang diganti");
await expectError(`select count(*) from platform.invoices`, /permission denied|42501/, "browser tidak bisa membaca tabel invoice langsung");
await expectError(`select public.billing_minta_invoice('${plan}', 'mingguan')`, /tidak valid/, "siklus tagihan tak dikenal ditolak");
await logout();
ok((await one(`select status from platform.invoices where number = '${inv1.invoice.number}'`)).status === "void", "permintaan lama yang belum dibayar dibatalkan (void)");
ok((await one(`select clinic_id from platform.invoices where number = '${inv3.invoice.number}'`)).clinic_id === B, "invoice tercatat untuk klinik peminta");
await loginAs(uD);
await expectError(`select public.billing_minta_invoice('${plan}', 'monthly')`, /manajer klinik|42501/, "dokter tidak bisa membuat invoice langganan");
await expectError(`select public.billing_invoice_klinik()`, /manajer klinik|42501/, "dokter tidak bisa melihat invoice langganan");
await logout();
await db.exec("set role anon");
await expectError(`select public.billing_invoice_klinik()`, /permission denied|42501/, "pengunjung tanpa login tidak bisa memanggil");
await db.exec("reset role");

// Eira lewat WhatsApp: penautan nomor (20261115090000)
console.log("Eira lewat WhatsApp: penautan nomor");
await db.exec(`update public.users set status = 'active' where id = '${uB}'`);
await loginAs(uB);
const kodeB = (await one(`select public.wa_buat_kode_tautan() as j`)).j;
ok(/^\d{6}$/.test(kodeB.kode), "pengguna aktif mendapat kode 6 digit");
await expectError(`select public.wa_buat_kode_tautan()`, /Tunggu sebentar/, "kode baru tidak bisa dibuat beruntun");
await expectError(`select public.wa_tautkan('${kodeB.kode}', 'sidik-x', '62***')`, /permission denied|42501/, "browser tidak bisa menautkan nomor sendiri");
await expectError(`select * from public.wa_akun_pengirim('sidik-x')`, /permission denied|42501/, "browser tidak bisa mencari akun dari nomor");
ok((await one(`select count(*)::int as n from public.wa_kode_tautan`).catch(() => ({ n: -1 }))).n === -1, "browser tidak bisa membaca tabel kode");
await logout();
ok((await one(`select public.wa_tautkan('000000', 'sidik-wa-b', '+62 812-••••-0001') as j`)).j.ok === false, "kode salah ditolak");
const taut = (await one(`select public.wa_tautkan('${kodeB.kode}', 'sidik-wa-b', '+62 812-••••-0001') as j`)).j;
ok(taut.ok === true && taut.peran === "admin", "kode benar menautkan nomor ke akun admin klinik B");
ok((await one(`select public.wa_tautkan('${kodeB.kode}', 'sidik-wa-b', '+62') as j`)).j.ok === false, "kode hanya bisa dipakai sekali");
const akun = await q(`select * from public.wa_akun_pengirim('sidik-wa-b')`);
ok(akun.length === 1 && akun[0].clinic_id === B, "nomor tertaut dikenali sebagai klinik B");
ok((await q(`select * from public.wa_akun_pengirim('sidik-tak-dikenal')`)).length === 0, "nomor lain tidak dikenali");
// 20261227: tautan yang dibuat sebelum MFA dipasang tidak berlaku lagi
await db.exec(`insert into auth.mfa_factors (user_id, status, created_at, updated_at) values ('${uB}', 'verified', now() + interval '1 minute', now() + interval '1 minute')`);
ok((await q(`select * from public.wa_akun_pengirim('sidik-wa-b')`)).length === 0, "tautan WA lama gugur setelah MFA dipasang");
await db.exec(`update auth.mfa_factors set created_at = now() - interval '1 day', updated_at = now() - interval '1 day' where user_id = '${uB}'`);
ok((await q(`select * from public.wa_akun_pengirim('sidik-wa-b')`)).length === 1, "tautan yang dibuat sesudah MFA tetap berlaku");
await db.exec(`delete from auth.mfa_factors where user_id = '${uB}'`);
ok((await one(`select count(*)::int as n from information_schema.columns where table_name = 'wa_sesi_eira' and column_name = 'kode_konfirmasi'`)).n === 1, "wa_sesi_eira punya kolom kode_konfirmasi");
for (let i = 0; i < 5; i++) await one(`select public.wa_tautkan('11111${i}', 'sidik-penebak', '+62') as j`);
ok((await one(`select public.wa_tautkan('999999', 'sidik-penebak', '+62') as j`)).j.alasan === "terlalu_banyak", "lebih dari 5 kode salah per jam diblokir");
await loginAs(uB);
ok((await q(`select nomor_tersamar from public.wa_tautan_akun`)).length === 1, "pengguna melihat tautan nomornya sendiri");
await logout();
await loginAs(uD);
ok((await q(`select * from public.wa_tautan_akun`)).length === 0, "pengguna lain tidak melihat tautan milik orang lain");
await logout();
await db.exec(`update public.users set status = 'suspended' where id = '${uB}'`);
ok((await q(`select * from public.wa_akun_pengirim('sidik-wa-b')`)).length === 0, "akun yang ditangguhkan tidak lagi dikenali lewat WA");
await db.exec(`update public.users set status = 'active' where id = '${uB}'`);
await loginAs(uB);
await db.exec(`delete from public.wa_tautan_akun`);
await logout();
ok((await q(`select * from public.wa_akun_pengirim('sidik-wa-b')`)).length === 0, "pengguna bisa memutus tautan nomornya");
ok((await one(`select public.akun_email_terpakai('B@X.TEST') as j`)).j === true, "pemeriksa email terpakai tidak peka huruf besar");
await loginAs(uB);
await expectError(`select public.akun_email_terpakai('b@x.test')`, /permission denied|42501/, "browser tidak bisa mengecek email terpakai");
await logout();

// Cabut sesi staf setelah password diatur ulang (20261115120000)
await loginAs(uB);
await expectError(`select public.staf_cabut_sesi('${uD}')`, /permission denied|42501/, "browser tidak bisa mencabut sesi staf langsung");
await logout();
ok(Number((await one(`select public.staf_cabut_sesi('${uD}') as n`)).n) >= 0, "server (service role) bisa mencabut sesi staf");

// Email profil disamakan dengan email Auth saat login (20261115150000)
await db.exec(`update auth.users set email = 'b-baru@x.test' where id = '${uB}'`);
await loginAs(uB);
await one(`select public.record_login() as r`);
ok((await one(`select email from public.users where id = '${uB}'`)).email === "b-baru@x.test", "record_login menyamakan email profil dengan email Auth yang sudah dikonfirmasi");
await logout();
await db.exec(`update auth.users set email = 'b@x.test' where id = '${uB}'; update public.users set email = 'b@x.test' where id = '${uB}'`);

// Keamanan: MFA ditegakkan di database, sesi milik sendiri (20261115170000)
console.log("Keamanan: MFA & sesi");
const klaimB = async (aal, sesi) => {
  await db.exec("reset role");
  const u = await one("select raw_app_meta_data from auth.users where id = $1", [uB]);
  await q("select set_config('request.jwt.claims', $1, false), set_config('request.jwt.claim.sub', $2, false)",
    [JSON.stringify({ sub: uB, role: "authenticated", aal, session_id: sesi, app_metadata: u?.raw_app_meta_data ?? {} }), uB]);
  await db.exec("set role authenticated");
};
await klaimB("aal1", null);
ok((await one(`select public.get_user_clinic_id() as c`)).c === B, "tanpa MFA terpasang: sesi aal1 tetap dikenali (perilaku lama)");
await logout();
await db.exec(`insert into auth.mfa_factors (user_id, status) values ('${uB}', 'verified')`);
await klaimB("aal1", null);
ok((await one(`select public.get_user_clinic_id() as c`)).c === null, "MFA terpasang + sesi aal1 (hanya password): tidak dikenali sebagai anggota klinik");
ok((await q(`select id from public.patients`)).length === 0, "MFA terpasang + sesi aal1: data pasien tidak terbaca");
await expectError(`select public.wa_buat_kode_tautan()`, /tidak aktif|42501/, "MFA terpasang + sesi aal1: tidak bisa membuat kode tautan WA");
await expectError(`select * from public.sesi_saya()`, /Tidak diizinkan|42501/, "MFA terpasang + sesi aal1: daftar perangkat ditolak");
await klaimB("aal2", null);
ok((await one(`select public.get_user_clinic_id() as c`)).c === B, "MFA terpasang + sesi aal2: dikenali kembali");
await logout();
await db.exec(`delete from auth.mfa_factors where user_id = '${uB}'`);
const [s1, s2] = ["5e550001-0000-4000-8000-000000000001", "5e550001-0000-4000-8000-000000000002"];
await db.exec(`insert into auth.sessions (id, user_id, user_agent, ip) values ('${s1}', '${uB}', 'Chrome', '182.10.225.246'), ('${s2}', '${uB}', 'Safari', '10.1.2.3'), (gen_random_uuid(), '${uD}', 'Lain', '1.2.3.4')`);
await klaimB("aal1", s1);
const sesi = await q(`select * from public.sesi_saya()`);
ok(sesi.length === 2 && sesi.some((x) => x.sesi_ini) && sesi.every((x) => !x.ip_tersamar || x.ip_tersamar.endsWith(".x.x")), "daftar perangkat: hanya milik sendiri, IP disamarkan, sesi ini ditandai");
ok(Number((await one(`select public.keluar_perangkat_lain() as n`)).n) === 1, "keluar dari perangkat lain menghapus sesi lain saja");
await logout();
ok((await one(`select count(*)::int as n from auth.sessions where user_id = '${uD}'`)).n === 1, "sesi pengguna lain tidak tersentuh");
await loginAs(uB);
ok((await q(`select clinic_id from public.users`)).every((r) => r.clinic_id === B), "daftar pengguna hanya dari klinik sendiri");
await logout();
// Asesmen #22: catatan akses rekam medis & deteksi akses massal (20261228090000)
console.log("Keamanan: pemantauan akses rekam medis");
await db.exec("reset role");
const pA1 = (await one(`select id from public.patients where clinic_id = '${A}' limit 1`)).id;
const nAkses = async () => (await one(`select count(*)::int as n from public.audit_logs where module = 'akses_rekam_medis' and user_id = '${uB}'`)).n;
await loginAs(uB);
await q(`select public.catat_akses_rekam_medis($1, 'lihat')`, [pB1]);
await q(`select public.catat_akses_rekam_medis($1, 'lihat')`, [pB1]);
await q(`select public.catat_akses_rekam_medis($1, 'cetak')`, [pB1]);
await q(`select public.catat_akses_rekam_medis($1, 'lihat')`, [pA1]);
await expectError(`select public.catat_akses_rekam_medis('${pB1}', 'hapus')`, /tidak dikenal|22023/, "jenis akses selain lihat/cetak/ekspor/unduh ditolak");
await expectError(`select * from private.deteksi_akses_massal()`, /permission denied|42501/, "browser tidak bisa memanggil deteksi akses massal");
await logout();
await db.exec("reset role");
ok((await nAkses()) === 2, "lihat berulang dalam 10 menit dicatat sekali, cetak dicatat; pasien klinik lain tidak dicatat");
const aksesB = await one(`select user_id, user_role, risk_level from public.audit_logs where module = 'akses_rekam_medis' and action = 'CETAK'`);
ok(aksesB.user_id === uB && aksesB.risk_level === "MEDIUM", "aktor akses diambil dari JWT, cetak berisiko MEDIUM");
const massal = await q(`select * from private.deteksi_akses_massal(60, 1, 1)`);
ok(massal.length === 1 && massal[0].user_id === uB && Number(massal[0].jumlah_ekspor) === 1, "deteksi akses massal menemukan akun di atas ambang");
ok((await q(`select * from private.deteksi_akses_massal(60, 50, 5)`)).length === 0, "akses wajar tidak memicu peringatan");

// Form Pemeriksaan: tanda vital & kolom ekstra/intra oral (20261228100000)
console.log("Rekam medis: tanda vital");
await db.exec("reset role");
const uV = "b0000000-0000-4000-8000-0000000000d1";
await db.exec(`insert into auth.users (id, email, raw_app_meta_data) values ('${uV}', 'dv@x.test', '{"clinic_id":"${B}"}');
               insert into public.users (id, email, full_name, role, clinic_id, status) values ('${uV}', 'dv@x.test', 'Dokter B', 'dokter', '${B}', 'active');`);
const nOral = (await one(`select count(*)::int as n from information_schema.tables where table_schema = 'public' and table_name in ('extra_oral_data','intra_oral_data')`)).n;
ok(nOral === 0 || (await one(`select count(*)::int as n from information_schema.columns where table_name in ('extra_oral_data','intra_oral_data')
  and column_name in ('wajah_keterangan','kgb_kiri_konsistensi','kgb_kanan_konsistensi','risiko_karies_regio','lain_lain_regio','hubungan_rahang_lain')`)).n === 6,
  "kolom ekstra/intra oral yang dipakai form tersedia (bila tabelnya ada)");
await loginAs(uV);
const tv = await one(`insert into public.tanda_vital (patient_id, sistol, diastol, nadi, pernapasan, suhu) values ($1, 120, 80, 78, 18, 36.6) returning clinic_id, diukur_oleh`, [pB1]);
ok(tv.clinic_id === B && tv.diukur_oleh === uV, "dokter mencatat tanda vital; klinik & pengukur diisi server");
await expectError(`insert into public.tanda_vital (patient_id, sistol, diastol) values ('${pB1}', 120, null)`, /tanda_vital_td_berpasangan|23514/, "tekanan darah harus sistol & diastol");
await expectError(`insert into public.tanda_vital (patient_id, suhu) values ('${pB1}', 60)`, /check|23514/, "suhu di luar rentang ditolak");
await expectError(`insert into public.tanda_vital (patient_id, nadi) values ('${pA1}', 80)`, /tidak ditemukan|42501|row-level/, "tidak bisa mencatat tanda vital pasien klinik lain");
await expectError(`insert into public.tanda_vital (patient_id, nadi, diukur_oleh) values ('${pB1}', 80, '${uB}')`, /permission denied|42501/, "pengukur tidak bisa dipalsukan dari klien");
await logout();
await loginAs(uB);
ok((await q(`select id from public.tanda_vital`)).length === 0, "admin klinik tidak bisa membaca tanda vital (data medis)");
await logout();
await loginAs(uA);
ok((await q(`select id from public.tanda_vital`)).length === 0, "klinik lain tidak bisa membaca tanda vital");
await logout();

console.log("KMK 1423 Rawat Jalan: paket P1");
const SIG = "data:image/png;base64,iVBORw0KGgo=";
const vB1 = (await one(`select id from public.visits where patient_id = '${pB1}' limit 1`)).id;
// PGlite tidak punya pgcrypto: pengganti khusus uji (hasil SHA-256 sama dengan pgcrypto).
await db.exec(`create schema if not exists extensions;
  do $$ begin if to_regprocedure('extensions.digest(text,text)') is null then
    create function extensions.digest(t text, alg text) returns bytea language sql immutable as 'select sha256(convert_to(t, ''UTF8''))';
    grant usage on schema extensions to public; end if; end $$;
  -- Basis uji lama belum punya kolom visits yang ada di produksi (database.types.ts).
  alter table public.visits add column if not exists deleted_at timestamptz, add column if not exists is_locked boolean default false,
    add column if not exists status text, add column if not exists kode_icd10 text;
  grant select, insert, update, delete on public.visit_obat, public.visit_treatments to authenticated;
  alter table public.treatments add column if not exists clinic_id uuid, add column if not exists nama_treatment text, add column if not exists harga_dasar numeric;`);
const tB = await one(`insert into public.treatments (clinic_id, kode_treatment, nama_treatment, harga_dasar) values ($1, 'KMK-TB', 'Tambal', 100000) returning id`, [B])
  .catch((e) => { console.log("  (treatments:", e.message, ")"); return null; });
await expectError(`update public.patients set rt = '12a' where id = '${pB1}'`, /patients_kmk_format|23514/, "RT harus angka 1–3 digit");
await expectError(`update public.patients set kode_desa = '11.71.08' where id = '${pB1}'`, /patients_kmk_format|23514/, "kode wilayah Kemendagri tanpa titik");
await loginAs(uB);
await q(`update public.patients set nama_ibu_kandung = 'Ibu B', rt = '003', rw = '011', kode_pos = '23111', kode_provinsi = '11', kode_kabupaten = '1171', kode_kecamatan = '117108', kode_desa = '1171082001' where id = $1`, [pB1]);
const butir = JSON.stringify({ ketentuan_pembayaran: true, hak_kewajiban: true, tata_tertib: true, kebutuhan_penerjemah: false,
  kebutuhan_rohaniawan: false, pelepasan_info_penjamin: true, pelepasan_info_fasyankes_rujukan: true });
const gcArg = (b) => JSON.stringify({ patient_id: pB1, penanggung_jawab_nama: "Pasien B", penanggung_jawab_hubungan: "diri_sendiri",
  butir: JSON.parse(b), keluarga_boleh_diberi_info: [{ nama: "Adik", hubungan: "saudara" }], ttd_penanggung_jawab: SIG, petugas_nama: "Admin B", ttd_petugas: SIG });
await expectError(`select public.simpan_general_consent('${gcArg(JSON.stringify({ tata_tertib: true }))}'::jsonb)`, /wajib dijawab|22023/, "general consent: semua butir wajib dijawab");
const gc1 = (await one(`select public.simpan_general_consent($1::jsonb) as r`, [gcArg(butir)])).r;
const gc2 = (await one(`select public.simpan_general_consent($1::jsonb) as r`, [gcArg(butir)])).r;
ok(gc1.isi_sha256?.length === 64 && gc2.clinic_id === B, "general consent tersimpan dengan hash isi (admin/resepsionis)");
ok((await one(`select public.general_consent_aktif($1) as r`, [pB1])).r.id === gc2.id, "general consent baru menggantikan yang lama (riwayat tetap)");
await expectError(`select id from public.general_consents`, /permission denied|42501/, "general consent tidak bisa dibaca/diubah langsung (hanya RPC)");
await expectError(`select public.simpan_diagnosa_kunjungan('${vB1}', '[]'::jsonb)`, /Hanya dokter|42501/, "admin tidak bisa mengisi diagnosis");
await logout();
await loginAs(uA);
ok((await one(`select public.general_consent_aktif($1) as r`, [pB1])).r === null, "klinik lain tidak bisa membaca general consent");
await logout();
await loginAs(uV);
await expectError(`select public.simpan_diagnosa_kunjungan('${vB1}', '[{"jenis":"primer","kode_icd10":"K02.1"},{"jenis":"primer","kode_icd10":"K04.0"}]'::jsonb)`, /primer hanya boleh satu|22023/, "diagnosis primer hanya satu");
await q(`select public.simpan_diagnosa_kunjungan($1, '[{"jenis":"awal","kode_icd10":"k02.1"},{"jenis":"primer","kode_icd10":"K04.0"},{"jenis":"sekunder","kode_icd10":"K05.1"}]'::jsonb)`, [vB1]);
ok((await q(`select jenis from public.visit_diagnosa where visit_id = $1`, [vB1])).length === 3
   && (await one(`select kode_icd10 from public.visits where id = $1`, [vB1])).kode_icd10 === "K04.0", "diagnosis awal/primer/sekunder tersimpan; primer disalin ke visits");
await expectError(`insert into public.visit_diagnosa (visit_id, jenis, kode_icd10) values ('${vB1}', 'sekunder', 'K00.0')`, /permission denied|42501/, "diagnosis hanya lewat RPC");
const tvk = await one(`insert into public.tanda_vital (patient_id, kesadaran) values ($1, 0) returning kesadaran`, [pB1]);
ok(tvk.kesadaran === 0, "tingkat kesadaran (EWS) saja sudah sah sebagai pengukuran");
const icArg = (extra) => JSON.stringify({ patient_id: pB1, title: "Pencabutan gigi", treatment_type: "Ekstraksi", patient_name: "Pasien B",
  consent_content: { isi: "x" }, signature_data: SIG, doctor_signature_data: SIG, ...extra });
await expectError(`select public.simpan_consent_v2('${icArg({ keputusan: "tolak" })}'::jsonb)`, /Konsekuensi|22023/, "menolak tindakan wajib mengisi konsekuensi");
await expectError(`select public.simpan_consent_v2('${icArg({ witness2_name: "Saksi 2" })}'::jsonb)`, /saksi|22023/, "saksi 2 wajib nama + tanda tangan");
const ic = (await one(`select public.simpan_consent_v2($1::jsonb) as r`, [icArg({ keputusan: "tolak", konsekuensi: "Infeksi dapat menyebar",
  petugas_pendamping: "Perawat B", witness_name: "Saksi 1", witness_signature_data: SIG, witness2_name: "Saksi 2", witness2_signature_data: SIG })])).r;
ok(ic.versi === 3 && ic.keputusan === "tolak", "informed consent penolakan tersimpan (versi 3)");
ok((await one(`select public.verifikasi_consent($1) as r`, [ic.id])).r.utuh === true, "hash consent versi 3 terverifikasi");
await expectError(`update public.informed_consents set konsekuensi = 'ubah' where id = '${ic.id}'`, /tidak dapat diubah|42501|permission denied/, "consent versi 3 final");
if (tB) {
  await q(`select public.replace_visit_treatments($1, $2::jsonb)`, [vB1, JSON.stringify([{ treatment_id: tB.id, quantity: 1, harga_satuan: 100000, subtotal: 100000,
    petugas_id: uV, mulai_pada: "2026-12-06T03:00:00Z", selesai_pada: "2026-12-06T03:30:00Z", alat_medis: "Bur" }])]);
  ok((await one(`select petugas_id, alat_medis from public.visit_treatments where visit_id = $1`, [vB1])).alat_medis === "Bur", "tindakan menyimpan petugas, waktu, alat");
  await expectError(`select public.replace_visit_treatments('${vB1}', '[{"treatment_id":"${tB.id}","quantity":1,"harga_satuan":1,"subtotal":1,"mulai_pada":"2026-12-06T04:00:00Z","selesai_pada":"2026-12-06T03:00:00Z"}]'::jsonb)`, /waktu_check|23514/, "jam selesai tidak boleh sebelum mulai");
  await expectError(`select public.replace_visit_treatments('${vB1}', '[{"treatment_id":"${tB.id}","quantity":1,"harga_satuan":1,"subtotal":1,"petugas_id":"${uA}"}]'::jsonb)`, /bukan staf|42501/, "petugas tindakan harus staf klinik sendiri");
} else ok(true, "(lewati uji tindakan: treatments tidak bisa diisi di basis uji)");
await logout();
// Basis uji lama tidak punya policy tenant visit_obat (produksi punya): uji trigger & constraint sebagai superuser.
await db.exec("reset role");
const ob = await one(`insert into public.visit_obat (clinic_id, visit_id, nama_obat, qty, harga_satuan, dosis, frekuensi, sediaan, rute, unit_dosis, aturan_tambahan, nomor_resep)
  values ($2, $1, 'Amoksisilin', 10, 1000, '500', '3x1', 'kapsul', 'oral', 'mg', 'sesudah makan', 'PALSU') returning nomor_resep, status, rute`, [vB1, B]);
ok(ob.nomor_resep?.startsWith("R-") && ob.status === "pending" && ob.rute === "oral", "resep terstruktur; nomor resep diisi server");
await expectError(`insert into public.visit_obat (clinic_id, visit_id, nama_obat, qty, harga_satuan, rute) values ('${B}', '${vB1}', 'X', 1, 1, 'hidung')`, /kmk_check|23514/, "rute resep di luar daftar ditolak");

const av = await one(`select file_size_limit, allowed_mime_types from storage.buckets where id = 'avatars'`).catch(() => null);
ok(!av || (Number(av.file_size_limit) === 2097152 && av.allowed_mime_types.includes("image/png")), "bucket avatars dibatasi gambar 2 MB");

// Uji SATUSEHAT 22 Des 2026: staf baru ber-role_id NULL → has_permission() selalu false.
await db.exec("reset role");
{
  const rid = async (nama) => (await one(`select id from public.roles where name = $1`, [nama]))?.id;
  const [ridDentist, ridManager, ridOwner] = [await rid("Dentist"), await rid("Manager"), await rid("Clinic Owner")];
  const uR1 = "e1000000-0000-4000-8000-0000000000e1", uR2 = "e2000000-0000-4000-8000-0000000000e2";
  await q(`insert into auth.users (id, email, raw_app_meta_data) values ($1, 'r1@x.test', $3::jsonb), ($2, 'r2@x.test', $3::jsonb)`,
    [uR1, uR2, JSON.stringify({ clinic_id: B })]);
  await q(`insert into public.users (id, email, full_name, role, clinic_id) values ($1, 'r1@x.test', 'Dokter Baru', 'dokter', $2)`, [uR1, B]);
  ok((await one(`select role_id from public.users where id = $1`, [uR1])).role_id === ridDentist, "staf dokter baru otomatis ber-role_id Dentist");
  await q(`insert into public.users (id, email, full_name, role, clinic_id, role_id) values ($1, 'r2@x.test', 'Pemilik', 'admin', $2, $3)`, [uR2, B, ridOwner]);
  ok((await one(`select role_id from public.users where id = $1`, [uR2])).role_id === ridOwner, "role_id eksplisit (Clinic Owner) tidak ditimpa");
  await q(`update public.users set role = 'admin' where id = $1`, [uR1]);
  ok((await one(`select role_id from public.users where id = $1`, [uR1])).role_id === ridManager, "ganti peran tanpa role_id → role_id ikut disinkronkan");
  await q(`update public.users set full_name = 'Pemilik Klinik' where id = $1`, [uR2]);
  ok((await one(`select role_id from public.users where id = $1`, [uR2])).role_id === ridOwner, "ubah kolom lain tidak menyentuh role_id");
  const nNull = (await one(`select count(*)::int as n from public.users where role_id is null and role in ('admin', 'dokter')`)).n;
  ok(nNull === 0, "backfill: tidak ada staf admin/dokter ber-role_id NULL", nNull);
}

// Uji langsung produksi 23 Des 2026 (T11): resep luar stok (tanpa master_bahan_id) tidak boleh
// menghalangi kasir menyimpan pembayaran kunjungan selesai, dan tidak boleh dihapus kasir.
await db.exec("reset role");
{
  const uK = "e3000000-0000-4000-8000-0000000000e3";
  await q(`insert into auth.users (id, email, raw_app_meta_data) values ($1, 'kasir@x.test', $2::jsonb)`, [uK, JSON.stringify({ clinic_id: B })]);
  await q(`insert into public.users (id, email, full_name, role, clinic_id) values ($1, 'kasir@x.test', 'Kasir Uji', 'resepsionis', $2)`, [uK, B]);
  const pas = await one(`select id from public.patients where clinic_id = $1 limit 1`, [B]);
  const trt = await one(`insert into public.treatments (kode_treatment, nama, clinic_id) values ('TRT-T11', 'Tambal T11', $1) returning id`, [B]);
  const mbT = await one(`insert into public.master_bahan (kode_bahan, clinic_id) values ('OBT-T11', $1) returning id`, [B]);
  const vis = await one(`insert into public.visits (patient_id, clinic_id) values ($1, $2) returning id`, [pas.id, B]);
  await q(`insert into public.visit_treatments (visit_id, treatment_id, quantity, harga_satuan, subtotal, clinic_id) values ($1, $2, 1, 300000, 300000, $3)`, [vis.id, trt.id, B]);
  await q(`insert into public.visit_obat (clinic_id, visit_id, master_bahan_id, nama_obat, qty, harga_satuan) values ($1, $2, $3, 'Amoxicillin 500 mg', 15, 1000)`, [B, vis.id, mbT.id]);
  await q(`insert into public.visit_obat (clinic_id, visit_id, nama_obat, qty, harga_satuan) values ($1, $2, 'Asam Mefenamat 500 mg', 10, 0)`, [B, vis.id]);
  await q(`update public.visits set status = 'completed' where id = $1`, [vis.id]);
  await loginAs(uK);
  const bayar = { status_pembayaran: "paid", metode_pembayaran: "cash", jumlah_bayar: 320000, biaya_tambahan: 0, diskon: 0 };
  let hasil = null, galat = null;
  try {
    hasil = await one(`select public.save_visit_payment($1, $2::jsonb, $3::jsonb, $4::jsonb) as r`, [vis.id,
      JSON.stringify([{ treatment_id: trt.id, tooth_number: null, quantity: 1, harga_satuan: 300000 }]),
      JSON.stringify([{ master_bahan_id: mbT.id, obat_id: mbT.id, qty: 15, harga_satuan: 1000 }]),
      JSON.stringify(bayar)]);
  } catch (e) { galat = e.message; }
  await logout();
  await db.exec("reset role");
  ok(hasil?.r?.status_pembayaran === "paid" && Number(hasil.r.total_bayar) === 315000, "T11: kasir menyimpan pembayaran kunjungan selesai yang punya resep luar stok", galat);
  const nLuar = (await one(`select count(*)::int as n from public.visit_obat where visit_id = $1 and master_bahan_id is null and obat_id is null`, [vis.id])).n;
  ok(nLuar === 1, "T11: resep luar stok tetap tersimpan (tidak dihapus kasir)", nLuar);
}

// Audit fungsional 23 Des 2026 (U1/U1b/U1c): ringkasan kasir atas seluruh hasil saringan, tanpa tagihan
// batal, sisa cicilan masuk piutang, penerimaan bersih (tanpa kembalian), saringan tanggal_pembayaran.
await db.exec("reset role");
{
  const uK = "e3000000-0000-4000-8000-0000000000e3";
  const pas = await one(`insert into public.patients (nama_lengkap, clinic_id) values ('Pasien Ringkasan', $1) returning id`, [B]);
  const bayar = (inv, total, jumlah, status, tgl) => q(`insert into public.payments
      (clinic_id, patient_id, invoice_number, total_treatment, total_bayar, jumlah_bayar, metode_pembayaran, status_pembayaran, tanggal_pembayaran, created_at)
      values ($1, $2, $3, $4, $4, $5, 'cash', $6, $7::timestamptz, $7::timestamptz)`, [B, pas.id, inv, total, jumlah, status, tgl]);
  await bayar('INV-RK-LUNAS', 350000, 400000, 'paid', '2026-12-23T03:00:00Z');      // tunai 400rb, kembali 50rb
  await bayar('INV-RK-CICIL', 450000, 100000, 'partial', '2026-12-23T04:00:00Z');
  await bayar('INV-RK-BATAL', 200000, 0, 'cancelled', '2026-12-23T05:00:00Z');
  await bayar('INV-RK-LAMA', 50000, 50000, 'paid', '2025-11-01T03:00:00Z');          // di luar rentang tanggal
  await loginAs(uK);
  const rk = async (args) => (await one(`select public.ringkasan_pembayaran($1, $2::timestamptz, $3::timestamptz, $4, $5::uuid[]) as r`, args)).r;
  const r1 = await rk([null, '2026-12-22T17:00:00Z', '2026-12-23T17:00:00Z', null, [pas.id]]);
  ok(r1.jumlah === 3 && r1.dibatalkan === 1, "ringkasan: 3 tagihan (1 batal) sesuai saringan tanggal", JSON.stringify(r1));
  ok(Number(r1.tagihan_aktif) === 800000, "ringkasan: tagihan aktif tanpa yang batal = 800.000", r1.tagihan_aktif);
  ok(Number(r1.diterima) === 450000, "ringkasan: diterima bersih (tanpa kembalian) = 450.000", r1.diterima);
  ok(Number(r1.piutang) === 350000, "ringkasan: sisa cicilan masuk piutang = 350.000", r1.piutang);
  const r2 = await rk([null, null, null, null, [pas.id]]);
  ok(r2.jumlah === 4 && Number(r2.diterima) === 500000, "ringkasan: Semua Waktu mencakup tagihan lama", JSON.stringify(r2));
  const r3 = await rk(['paid', null, null, 'INV-RK', null]);
  ok(r3.jumlah === 2, "ringkasan: saringan status + nomor invoice", JSON.stringify(r3));
  await logout();
  await db.exec("reset role");
  const uDok = "e4000000-0000-4000-8000-0000000000e4";
  await q(`insert into auth.users (id, email, raw_app_meta_data) values ($1, 'dok-rk@x.test', $2::jsonb)`, [uDok, JSON.stringify({ clinic_id: B })]);
  await q(`insert into public.users (id, email, full_name, role, clinic_id) values ($1, 'dok-rk@x.test', 'Dokter RK', 'dokter', $2)`, [uDok, B]);
  await loginAs(uDok);
  await expectError(`select public.ringkasan_pembayaran()`, /Hanya admin atau resepsionis|42501/, "ringkasan: dokter ditolak");
  await logout();
  await db.exec("reset role");
}

// Revisi pemilik 23 Des 2026: aturan pakai bawaan per obat (master_bahan).
await db.exec("reset role");
{
  // Baseline sintetis hanya punya kolom inti master_bahan; cukup untuk menguji kolom & batasan baru.
  const ob = await one(`insert into public.master_bahan (kode_bahan, clinic_id,
      dosis_default, unit_dosis_default, sediaan_default, rute_default, frekuensi_default, aturan_tambahan_default, qty_default)
    values ('OBT-RK1', $1, '500', 'mg', 'kapsul', 'oral', '3×1', 'Sesudah makan', 15)
    returning qty_default, sediaan_default`, [B]);
  ok(ob.qty_default === 15 && ob.sediaan_default === 'kapsul', "master_bahan: aturan pakai bawaan tersimpan");
  await expectError(`update public.master_bahan set qty_default = 0 where kode_bahan = 'OBT-RK1'`, /master_bahan_aturan_pakai_bawaan_chk/, "master_bahan: jumlah bawaan 0 ditolak");
  await q(`update public.master_bahan set qty_default = null, aturan_tambahan_default = null where kode_bahan = 'OBT-RK1'`);
  ok(true, "master_bahan: aturan pakai bawaan boleh dikosongkan");
}

console.log(`\nHasil: ${pass} lulus, ${fail} gagal`);
process.exit(fail ? 1 : 0);
