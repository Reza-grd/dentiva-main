/**
 * Uji K4 · Fase 3 (order laboratorium gigi) pada skema produksi ASLI (PGlite).
 *   npm run db:fase3
 */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { buildDb } from "./schema.mjs";
import { bantu } from "./bantu.mjs";

const A = "f3000000-0000-4000-8000-000000000001";
const B = "f3000000-0000-4000-8000-000000000002";
const DOK = "f3000000-0000-4000-8000-0000000000d1";
const RESEP = "f3000000-0000-4000-8000-0000000000c1";
const ADMIN = "f3000000-0000-4000-8000-0000000000a1";
const DOK_B = "f3000000-0000-4000-8000-0000000000b1";
const ADMIN_B = "f3000000-0000-4000-8000-0000000000b2";
const P1 = "f3000000-0000-4000-8000-0000000000e1";
const P2 = "f3000000-0000-4000-8000-0000000000e2";

let db, LAB, LAB_B;
const { asUser, rows, one, rejects, siapkanKlinik } = bantu(() => db);
let urut = 0;
const kunjungan = async (pasien, hari = 0, status = "completed") =>
  (await one(`insert into public.visits (patient_id, visit_number, tanggal_kunjungan, status, dokter_id, clinic_id)
    values ($1, $2, current_date + $3::int, $4, $5, $6) returning id`, [pasien, ++urut, hari, status, DOK, A])).id;
const buatOrder = (extra = {}) => asUser(DOK, () => one(`insert into public.dental_lab_orders
    (clinic_id, patient_id, doctor_id, lab_id, prosthesis_type, tooth_numbers, material, shade_guide, instructions, lab_cost_idr, next_visit_id)
    values ($1, $2, $3, $4, $5, $6, 'Zirconia', 'Vita A2', 'Margin chamfer, kontak rapat', $7, $8) returning *`,
  [A, extra.patient ?? P1, DOK, extra.lab === undefined ? LAB : extra.lab, extra.type ?? "crown", extra.gigi ?? "{36}", extra.biaya ?? 850000, extra.next ?? null]));
const status = (uid, id, s, cat) => asUser(uid, () => one("select public.ubah_status_order_lab($1, $2, $3) r", [id, s, cat ?? null]).then((x) => x.r));

before(async () => {
  db = await buildDb();
  await siapkanKlinik({ [A]: "Klinik F3 A", [B]: "Klinik F3 B" }, {
    [DOK]: ["dokter", A], [RESEP]: ["resepsionis", A], [ADMIN]: ["admin", A], [DOK_B]: ["dokter", B], [ADMIN_B]: ["admin", B],
  });
  await db.exec(`insert into public.patients (id, no_rm, nama_lengkap, clinic_id) values
    ('${P1}', 'RM-F3-1', 'Rina Lestari', '${A}'), ('${P2}', 'RM-F3-2', 'Joko', '${A}')`);
  LAB = await asUser(RESEP, async () => (await one(`insert into public.dental_labs (clinic_id, name, phone, default_turnaround_days)
    values ($1, 'Lab Prima Dental', '+62 812-0000-0000', 5) returning id`, [A])).id);
  LAB_B = await asUser(DOK_B, async () => (await one("insert into public.dental_labs (clinic_id, name) values ($1, 'Lab B') returning id", [B])).id);
});

test("nomor order otomatis berurutan LAB-YYYYMM-NNN per klinik; status awal draft", async () => {
  const a = await buatOrder();
  const b = await buatOrder();
  assert.match(a.order_number, /^LAB-\d{6}-\d{3}$/);
  assert.equal(Number(b.order_number.slice(-3)), Number(a.order_number.slice(-3)) + 1);
  assert.equal(a.status, "draft");
  const log = await asUser(RESEP, () => rows("select to_status from public.dental_lab_order_logs where order_id = $1", [a.id]));
  assert.deepEqual(log.map((x) => x.to_status), ["draft"]);
  // Klien tidak bisa memaksa status/nomor saat insert (kolom tidak diberikan).
  await asUser(DOK, () => rejects(db.query("insert into public.dental_lab_orders (clinic_id, patient_id, status) values ($1, $2, 'diterima')", [A, P1]), /permission denied/));
});

test("alur status: kirim → dikerjakan → try-in → revisi → diterima → terpasang; tanggal & log otomatis", async () => {
  const o = await buatOrder();
  await rejects(status(RESEP, o.id, "diterima"), /tidak diizinkan/);
  const kirim = await status(RESEP, o.id, "dikirim");
  assert.ok(kirim.sent_at);
  assert.ok(kirim.estimated_ready_date, "perkiraan siap diisi dari default lab");
  await status(RESEP, o.id, "dikerjakan");
  await status(DOK, o.id, "try_in");
  await rejects(status(DOK, o.id, "revisi"), /Alasan wajib/);
  await status(DOK, o.id, "revisi", "Warna terlalu terang");
  // Saat revisi dokter boleh mengubah spesifikasi.
  await asUser(DOK, () => db.query("update public.dental_lab_orders set shade_guide = 'Vita A3' where id = $1", [o.id]));
  const terima = await status(RESEP, o.id, "diterima");
  assert.ok(terima.received_at);
  await rejects(status(RESEP, o.id, "terpasang"), /Hanya dokter/);
  assert.ok((await status(DOK, o.id, "terpasang")).installed_at);
  await rejects(status(DOK, o.id, "batal", "Sudah terlanjur"), /tidak diizinkan/);
  const log = await asUser(DOK, () => rows("select from_status, to_status from public.dental_lab_order_logs where order_id = $1 order by created_at", [o.id]));
  assert.deepEqual(log.map((x) => x.to_status), ["draft", "dikirim", "dikerjakan", "try_in", "revisi", "diterima", "terpasang"]);
  assert.equal(log[4].from_status, "try_in");
});

test("validasi: kirim butuh lab & gigi; spesifikasi terkunci setelah dikirim & hanya dokter; relasi pasien sama", async () => {
  const tanpaLab = await buatOrder({ lab: null });
  await rejects(status(DOK, tanpaLab.id, "dikirim"), /Pilih laboratorium/);
  const tanpaGigi = await buatOrder({ gigi: "{}" });
  await rejects(status(DOK, tanpaGigi.id, "dikirim"), /Nomor gigi/);
  await asUser(DOK, () => rejects(db.query("insert into public.dental_lab_orders (clinic_id, patient_id, tooth_numbers) values ($1, $2, '{99}')", [A, P1]), /dlo_gigi_fdi/));

  const o = await buatOrder();
  await asUser(RESEP, () => rejects(db.query("update public.dental_lab_orders set material = 'PFM' where id = $1", [o.id]), /hanya dapat diubah dokter/));
  await asUser(RESEP, () => db.query("update public.dental_lab_orders set lab_cost_idr = 900000 where id = $1", [o.id]));
  await status(DOK, o.id, "dikirim");
  await asUser(DOK, () => rejects(db.query("update public.dental_lab_orders set material = 'PFM' where id = $1", [o.id]), /draft atau revisi/));
  await asUser(DOK, () => rejects(db.query("update public.dental_lab_orders set status = 'diterima' where id = $1", [o.id]), /permission denied/));

  const vLain = await kunjungan(P2, 7, "scheduled");
  await asUser(RESEP, () => rejects(db.query("update public.dental_lab_orders set next_visit_id = $1 where id = $2", [vLain, o.id]), /bukan milik pasien/));
  await asUser(DOK, () => rejects(db.query("update public.dental_lab_orders set lab_id = $1 where id = $2", [LAB_B, o.id]), /Laboratorium tidak ditemukan|lintas klinik/i));
  await rejects(status(RESEP, o.id, "batal", "x"), /Alasan wajib/);
  await asUser(DOK, () => rejects(db.query("delete from public.dental_lab_orders where id = $1 returning id", [o.id]).then((r) => { if (!r.rows.length) throw new Error("ditolak RLS"); }), /ditolak RLS|Hanya order draft/));
});

test("peringatan: belum tiba & mepet jadwal kontrol (< 2 hari) ditandai kritis", async () => {
  const kontrol = await kunjungan(P1, 1, "scheduled");
  const o = await buatOrder({ next: kontrol });
  await status(RESEP, o.id, "dikirim"); // siap = hari ini + 5, kontrol besok → kritis
  const lama = await buatOrder();
  await status(RESEP, lama.id, "dikirim");
  await db.query("update public.dental_lab_orders set estimated_ready_date = current_date - 2 where id = $1", [lama.id]);
  const p = await asUser(RESEP, () => rows("select * from public.order_lab_peringatan()"));
  const pk = p.find((x) => x.order_id === o.id);
  assert.equal(pk.kritis, true);
  assert.equal(pk.terlambat, false);
  assert.equal(p.find((x) => x.order_id === lama.id).terlambat, true);
  assert.equal((await asUser(ADMIN, () => rows("select * from public.order_lab_peringatan()"))).length, 0);
});

test("admin: tidak membaca tabel order; daftar tanpa data pasien; catat biaya ke pengeluaran sekali", async () => {
  const o = await buatOrder({ biaya: 1250000 });
  await status(RESEP, o.id, "dikirim");
  await asUser(ADMIN, async () => {
    assert.equal((await rows("select id from public.dental_lab_orders")).length, 0);
    assert.equal((await rows("select id from public.dental_lab_order_logs")).length, 0);
    const d = await rows("select * from public.daftar_order_lab_admin()");
    const x = d.find((r) => r.id === o.id);
    assert.ok(x);
    for (const k of ["patient_id", "tooth_numbers", "instructions", "shade_guide", "material"]) assert.ok(!(k in x), k);
    assert.equal(x.lab_name, "Lab Prima Dental");
    const exp = (await one("select public.catat_biaya_lab_ke_pengeluaran($1) e", [o.id])).e;
    const e = await one("select kategori, jumlah, sumber, nomor_nota, deskripsi from public.expenses where id = $1", [exp]);
    assert.equal(e.kategori, "Lab Gigi");
    assert.equal(Number(e.jumlah), 1250000);
    assert.equal(e.sumber, "lab_gigi");
    assert.equal(e.nomor_nota, o.order_number);
    assert.ok(!e.deskripsi.includes("Rina"));
    await rejects(db.query("select public.catat_biaya_lab_ke_pengeluaran($1)", [o.id]), /sudah dicatat/);
  });
  await asUser(RESEP, async () => {
    await rejects(db.query("select public.catat_biaya_lab_ke_pengeluaran($1)", [o.id]), /Hanya admin/);
    await rejects(db.query("update public.dental_lab_orders set lab_cost_idr = 1 where id = $1", [o.id]), /sudah dicatat/);
  });
  await asUser(ADMIN_B, async () => {
    assert.equal((await rows("select * from public.daftar_order_lab_admin()")).length, 0);
    await rejects(db.query("select public.catat_biaya_lab_ke_pengeluaran($1)", [o.id]), /tidak ditemukan/);
  });
});

test("isolasi klinik: dokter klinik B tidak melihat order/lab klinik A; anon ditolak", async () => {
  await buatOrder();
  await asUser(DOK_B, async () => {
    assert.equal((await rows("select id from public.dental_lab_orders")).length, 0);
    assert.deepEqual((await rows("select name from public.dental_labs")).map((x) => x.name), ["Lab B"]);
    await rejects(db.query("insert into public.dental_lab_orders (clinic_id, patient_id) values ($1, $2)", [A, P1]), /row-level security|lintas klinik/);
  });
  await db.exec("set role anon");
  try {
    await rejects(db.query("select id from public.dental_lab_orders"), /permission denied/);
    await rejects(db.query("select public.order_lab_peringatan()"), /permission denied/);
  } finally { await db.exec("reset role"); }
});
