/**
 * Uji perbaikan "klinik ramai" 24 Des 2026 pada skema produksi ASLI (PGlite):
 *   pendapatan = uang masuk (F51), ekspor Manajer (F50), jadwal/booking/antrean (F10, F12, F13, S4),
 *   log audit (F8, F58), stok obat & batch (F35, F42), pasien ganda (F14, F30).
 *   node --test supabase/tests/agent/uji-klinik-ramai.test.mjs
 */
import test, { before } from "node:test";
import assert from "node:assert/strict";
import { buildDb } from "./schema.mjs";
import { bantu } from "./bantu.mjs";

const id = (x) => `b7000000-0000-4000-8000-${String(x).padStart(12, "0")}`;
const A = id(1), B = id(2), ADMIN = id(11), ADMIN_B = id(12), DOK = id(21), RESEP = id(31), DOK_B = id(22);
const P1 = id(101), P2 = id(102), P3 = id(103);
let db, HARI, BESOK, T1, OBAT, SLUG;
const { asUser, rows, one, rejects, siapkanKlinik } = bantu(() => db);
const n = Number;
const kunjungan = (o = {}) => one(
  `insert into public.visits (clinic_id, patient_id, dokter_id, tanggal_kunjungan, jam_kunjungan, status) values ($1,$2,$3,$4,$5,$6) returning id`,
  [A, o.p ?? P1, DOK, o.tgl ?? HARI, o.jam ?? null, o.status ?? "scheduled"]).then((r) => r.id);
const bayar = (visit, treatments, meds, uang, status) => asUser(RESEP, () => one(
  "select public.save_visit_payment($1,$2,$3,$4) r",
  [visit, JSON.stringify(treatments), JSON.stringify(meds), JSON.stringify({ status_pembayaran: status, metode_pembayaran: "cash", jumlah_bayar: uang, diskon: 0, biaya_tambahan: 0 })])).then((x) => x.r);

before(async () => {
  db = await buildDb();
  await siapkanKlinik({ [A]: "Klinik Ramai A", [B]: "Klinik Ramai B" }, {
    [ADMIN]: ["admin", A], [ADMIN_B]: ["admin", B], [DOK]: ["dokter", A, "drg. Ramai"], [DOK_B]: ["dokter", B], [RESEP]: ["resepsionis", A],
  });
  HARI = (await one("select (now() at time zone 'Asia/Jakarta')::date::text d")).d;
  BESOK = (await one("select ((now() at time zone 'Asia/Jakarta')::date + 1)::text d")).d;
  SLUG = (await one("select slug from public.clinics where id=$1", [A])).slug;
  for (const [p, no, nama, tgl] of [[P1, "RM-1", "Budi Santoso", "1990-05-17"], [P2, "RM-2", "Siti Aminah", null], [P3, "RM-3", "Budi Santoso", "1985-01-01"]])
    await db.query("insert into public.patients (id,no_rm,nama_lengkap,tanggal_lahir,clinic_id) values ($1,$2,$3,$4,$5)", [p, no, nama, tgl, A]);
  T1 = (await one("insert into public.treatments (kode_treatment,nama_treatment,kategori,harga_dasar,clinic_id) values ('T1','Scaling','Umum',500000,$1) returning id", [A])).id;
  OBAT = (await one("insert into public.master_bahan (kode_bahan,nama_bahan,kategori,satuan_dasar,harga_rata2,stok_saat_ini,clinic_id) values ('O1','Amoksisilin','Obat','tablet',1000,40,$1) returning id", [A])).id;
  await db.query("insert into public.material_batches (material_id,tanggal_masuk,tanggal_kadaluarsa,qty_awal,qty_sisa,harga_satuan,clinic_id) values ($1,$2,'2027-01-01',10,10,1000,$3),($1,$2,'2028-01-01',30,30,1000,$3)", [OBAT, HARI, A]);
  await db.query("insert into public.clinic_settings (clinic_id,key,value) values ($1,'online_booking_enabled','true')", [A]);
  await db.query("insert into public.doctor_schedules (clinic_id,dokter_id,hari,jam_mulai,jam_selesai,kapasitas_pasien_per_hari) select $1,$2,h,'09:00','21:00',30 from generate_series(0,6) h", [A, DOK]);
});

test("F51 & F50: angsuran ikut pendapatan di semua laporan dan di ekspor Manajer", async () => {
  const lunas = await kunjungan({ jam: "09:00", status: "ongoing" });
  const cicil = await kunjungan({ p: P2, jam: "10:00", status: "ongoing" });
  const t = (h) => [{ treatment_id: T1, quantity: 1, harga_satuan: h }];
  await bayar(lunas, t(500000), [], 500000, "paid");
  await bayar(cicil, t(2000000), [], 750000, "partial");
  const total = async (sql, p = [HARI, HARI]) => asUser(ADMIN, () => one(sql, p));
  assert.equal(n((await total("select sum(total_revenue) x from public.report_revenue_daily($1,$2)")).x), 1250000);
  assert.equal(n((await total("select public.ai_revenue_summary($1,$2) x")).x.total_pendapatan ?? (await total("select public.ai_revenue_summary($1,$2) x")).x.total), 1250000);
  assert.equal(n((await total("select public.ai_today_summary() x", [])).x.pembayaran_hari_ini.total), 1250000);
  assert.equal(n((await total("select public.ai_doctor_performance($1,$2) x")).x.dokter[0].pendapatan), 1250000);
  assert.equal(n((await total("select public.ai_unbilled_visits(60) x", [])).x.jumlah_kunjungan), 0);
  // Selesai tanpa tagihan dinilai dari tindakannya; yang sebagian dibayar hanya sisanya.
  const tanpa = await kunjungan({ p: P3, jam: "11:00", status: "ongoing" });
  await db.query("insert into public.visit_treatments (visit_id,treatment_id,quantity,harga_satuan,subtotal,clinic_id) values ($1,$2,1,350000,350000,$3)", [tanpa, T1, A]);
  await db.query("update public.visits set status='completed' where id = any($1)", [[tanpa, cicil]]);
  const belum = (await total("select public.ai_unbilled_visits(60) x", [])).x;
  assert.deepEqual([n(belum.jumlah_kunjungan), n(belum.perkiraan_nilai)], [2, 1600000]);
  await db.query("update public.visits set status='cancelled' where id=$1", [tanpa]);
  await total("select public.ai_expense_summary($1,$2) x"); await total("select public.ai_cashflow_projection(3,3) x", []); await total("select public.ai_break_even(3) x", []);
  await asUser(ADMIN, async () => {
    const trx = await rows("select * from public.ekspor_transaksi($1,$2)", [HARI, HARI]);
    assert.equal(trx.length, 2); assert.deepEqual(trx.map((x) => x.no_rm).sort(), ["RM-1", "RM-2"]);
    assert.ok(!JSON.stringify(trx).includes("Budi"));
    assert.equal((await rows("select * from public.ekspor_uang_masuk($1,$2)", [HARI, HARI])).reduce((s, x) => s + n(x.amount_idr), 0), 1250000);
    assert.equal((await rows("select * from public.ekspor_tindakan($1,$2)", [HARI, HARI])).length, 2);
  });
  await asUser(ADMIN_B, async () => assert.equal((await rows("select * from public.ekspor_transaksi($1,$2)", [HARI, HARI])).length, 0));
  for (const u of [RESEP, DOK]) await rejects(asUser(u, () => rows("select * from public.ekspor_transaksi($1,$2)", [HARI, HARI])), /Manajer/);
  // Angsuran kedua dihitung pada hari diterima, tidak menghitung ulang yang pertama.
  await bayar(cicil, (await rows("select id,treatment_id,quantity,harga_satuan from public.visit_treatments where visit_id=$1", [cicil])), [], 2000000, "paid");
  assert.equal(n((await total("select sum(total_revenue) x from public.report_revenue_daily($1,$2)")).x), 2500000);
});

test("F13: nomor antrean sama di TV dan dasbor, urut jam, yang batal tidak dihitung", async () => {
  await kunjungan({ p: P3, jam: "08:00", status: "cancelled" });
  await kunjungan({ p: P3, jam: "08:30" }); // dibuat terakhir, jamnya paling awal
  const token = "t".repeat(40);
  await db.query("insert into public.queue_display_links (clinic_id, token_hint, token_hash) values ($1, 'tttt', encode(extensions.digest($2,'sha256'),'hex'))", [A, token]);
  const tv = (await one("select public.get_queue_display($1) x", [token])).x.visits;
  const dasbor = await asUser(ADMIN, () => rows("select nomor, jam::text, status from public.queue_today()"));
  assert.deepEqual(tv.map((v) => [v.no, v.time]), [[1, "08:30"], [2, "09:00"], [3, "10:00"]]);
  assert.deepEqual(dasbor.map((v) => [v.nomor, v.jam.slice(0, 5)]), [[1, "08:30"], [2, "09:00"], [3, "10:00"]]);
  assert.ok(tv.every((v) => v.kunci?.length === 12));
});

const pesan = (jam, wa = "081234567890") => one("select public.submit_booking_request($1,$2,$3,$4,'Uji Booking',$5,'ngilu') r", [SLUG, DOK, BESOK, jam, wa]);
test("F12, F15, S4: jam terisi tidak ditawarkan & ditolak; kunjungan batal membebaskan jam", async () => {
  assert.equal((await one("select public.menit_per_slot('09:00','21:00',30) m")).m, 15);
  assert.equal((await one("select public.menit_per_slot('09:00','12:00',null) m")).m, 30);
  assert.equal((await one("select public.menit_per_slot('09:00','10:00',60) m")).m, 5);
  const v = await kunjungan({ tgl: BESOK, jam: "10:00" });
  let hal = (await one("select public.get_booking_page($1) x", [SLUG])).x.doctors[0];
  assert.equal(hal.schedules[0].menit, 15); assert.ok(hal.terisi.includes(`${BESOK} 10:00`)); assert.ok(!JSON.stringify(hal).includes("Budi"));
  await rejects(pesan("10:00"), /baru saja terisi/); await rejects(pesan("10:10"), /baru saja terisi/);
  await db.query("update public.visits set status='cancelled' where id=$1", [v]);
  await pesan("10:00");
  await rejects(pesan("10:00", "081234567891"), /baru saja terisi/); // sudah dipesan orang lain
  await db.query("update public.doctor_schedules set kapasitas_pasien_per_hari=2 where dokter_id=$1", [DOK]);
  await pesan("16:00", "081234567892");
  await rejects(pesan("20:00", "081234567893"), /penuh/);
  hal = (await one("select public.get_booking_page($1) x", [SLUG])).x.doctors[0];
  assert.ok(hal.penuh.includes(BESOK));
  await db.query("update public.doctor_schedules set kapasitas_pasien_per_hari=30 where dokter_id=$1", [DOK]);
});

test("F10: booking terkonfirmasi memesan jam sampai menjadi kunjungan", async () => {
  const b = await one("select id from public.booking_requests where requested_time='10:00' and clinic_id=$1", [A]);
  await asUser(RESEP, () => rows("update public.booking_requests set status='confirmed' where id=$1", [b.id]));
  const terisi = () => asUser(RESEP, () => rows("select jam::text, sumber from public.jadwal_terisi($1,$1) order by jam", [BESOK]));
  assert.deepEqual((await terisi()).map((x) => x.sumber), ["booking", "menunggu"]);
  const v = await kunjungan({ tgl: BESOK, jam: "10:00" });
  await asUser(RESEP, () => rows("update public.booking_requests set visit_id=$2 where id=$1", [b.id, v]));
  assert.deepEqual((await terisi()).map((x) => [x.jam.slice(0, 5), x.sumber]), [["10:00", "kunjungan"], ["16:00", "menunggu"]]);
  await rejects(asUser(ADMIN, () => rows("select * from public.jadwal_terisi($1,$1)", [BESOK])), /Akses ditolak/);
});

test("F35: stok obat berkurang sekali saat diserahkan atau lunas, dan kembali bila dibatalkan", async () => {
  const stok = async () => { const r = await one("select stok_saat_ini s, (select sum(qty_sisa) from public.material_batches where material_id=$1) b from public.master_bahan where id=$1", [OBAT]); return [n(r.s), n(r.b)]; };
  const v = await kunjungan({ jam: "11:00", status: "ongoing" });
  const o = await asUser(DOK, () => one("insert into public.visit_obat (visit_id,master_bahan_id,obat_id,nama_obat,qty,harga_satuan) values ($1,$2,$2,'Amoksisilin',15,1000) returning id", [v, OBAT]));
  assert.deepEqual(await stok(), [40, 40]);
  await asUser(DOK, () => rows("update public.visit_obat set status='diberikan' where id=$1", [o.id]));
  assert.deepEqual(await stok(), [25, 25]);
  assert.equal(n((await one("select qty_sisa q from public.material_batches where material_id=$1 order by tanggal_kadaluarsa limit 1", [OBAT])).q), 0); // kadaluarsa terdekat dulu
  await asUser(DOK, () => rows("update public.visit_obat set dosis='500' where id=$1", [o.id]));
  assert.deepEqual(await stok(), [25, 25]);
  await asUser(DOK, () => rows("update public.visit_obat set qty=10 where id=$1", [o.id]));
  assert.deepEqual(await stok(), [30, 30]);
  await bayar(v, [{ treatment_id: T1, quantity: 1, harga_satuan: 500000 }], [{ id: o.id, master_bahan_id: OBAT, qty: 10, harga_satuan: 1000 }], 510000, "paid");
  assert.deepEqual(await stok(), [30, 30]); // sudah diserahkan: tidak dipotong lagi
  const v2 = await kunjungan({ p: P2, jam: "12:00", status: "ongoing" });
  await bayar(v2, [{ treatment_id: T1, quantity: 1, harga_satuan: 500000 }], [{ master_bahan_id: OBAT, qty: 4, harga_satuan: 1000 }], 100000, "partial");
  assert.deepEqual(await stok(), [30, 30]);
  const m = await rows("select id,master_bahan_id,qty,harga_satuan from public.visit_obat where visit_id=$1", [v2]);
  const tr = await rows("select id,treatment_id,quantity,harga_satuan from public.visit_treatments where visit_id=$1", [v2]);
  await bayar(v2, tr, m, 504000, "paid");
  assert.deepEqual(await stok(), [26, 26]);
  const mv = await rows("select tipe, jumlah from public.stok_movements where referensi_tipe='visit_obat' order by created_at");
  assert.equal(mv.reduce((s, x) => s + n(x.jumlah), 0), -14);
});

test("F42: opname merapikan sisa batch", async () => {
  await asUser(ADMIN, async () => {
    await rows("update public.master_bahan set stok_saat_ini=20 where id=$1", [OBAT]);
    await rows("insert into public.stok_movements (material_id,tipe,jumlah,stok_sebelum,stok_sesudah,referensi_tipe) values ($1,'opname',-6,26,20,'opname')", [OBAT]);
  });
  assert.equal(n((await one("select sum(qty_sisa) q from public.material_batches where material_id=$1", [OBAT])).q), 20);
});

test("F8 & F58: perubahan penting tercatat dengan nilai lama & baru, tanpa rahasia, per halaman", async () => {
  await asUser(ADMIN, async () => {
    await rows("update public.treatments set harga_dasar=600000 where id=$1", [T1]);
    await rows("update public.treatments set updated_at=now() where id=$1", [T1]);
    await rows("insert into public.expenses (tanggal_expense,kategori,deskripsi,jumlah) values ($1,'Lainnya','Uji',10000)", [HARI]);
    await rows("update public.doctor_schedules set jam_mulai='09:30' where dokter_id=$1 and hari=1", [DOK]);
    await rows("insert into public.clinic_settings (key,value) values ('wa_api_token','RAHASIA')");
    await rows("update public.master_bahan set stok_minimum=5 where id=$1", [OBAT]);
  });
  const log = await rows("select module, action, user_id, user_role, previous_value p, new_value b from public.audit_logs where clinic_id=$1 and module = any($2) order by seq", [A, ["TREATMENTS", "EXPENSES", "DOCTOR_SCHEDULES", "CLINIC_SETTINGS", "MASTER_BAHAN"]]);
  const tindakan = log.filter((l) => l.module === "TREATMENTS");
  assert.equal(tindakan.length, 1); // perubahan updated_at saja tidak dicatat
  assert.equal(n(tindakan[0].p.harga_dasar), 500000); assert.equal(n(tindakan[0].b.harga_dasar), 600000);
  assert.equal(tindakan[0].b.nama_treatment, "Scaling"); assert.equal(tindakan[0].user_id, ADMIN); assert.equal(tindakan[0].user_role, "admin");
  assert.deepEqual(new Set(log.map((l) => l.module)), new Set(["TREATMENTS", "EXPENSES", "DOCTOR_SCHEDULES", "CLINIC_SETTINGS", "MASTER_BAHAN"]));
  assert.ok(!JSON.stringify(log).includes("RAHASIA"));
  // Pemotongan stok otomatis tidak memenuhi log.
  assert.equal(log.filter((l) => l.module === "MASTER_BAHAN").length, 1);
  const hal = (await asUser(ADMIN, () => one("select public.audit_logs_halaman(1,2) x"))).x;
  assert.equal(hal.baris.length, 2); assert.ok(hal.total > 5); assert.ok(hal.baris[0].nama_pengguna);
  await rejects(asUser(RESEP, () => one("select public.audit_logs_halaman(1,2) x")), /Akses ditolak/);
});

test("F14 & F30: pasien yang sudah terdaftar dikenali", async () => {
  await db.query("update public.patients set nik='9900000000000001' where id=$1", [P2]);
  const cek = (b) => asUser(RESEP, () => rows("select * from public.cek_pasien_terdaftar($1)", [JSON.stringify(b)]));
  const r = await cek([
    { nama: "budi  SANTOSO", tanggal_lahir: "1990-05-17" },
    { nama: "Budi Santoso", tanggal_lahir: "2001-01-01" },
    { nama: "Orang Baru", nik: "9900000000000001" },
    { nama: "Orang Baru", tanggal_lahir: "2000-01-01", nik: "9900000000000009" },
  ]);
  assert.deepEqual(r.map((x) => [x.indeks, x.no_rm, x.alasan]), [[0, "RM-1", "nama"], [2, "RM-2", "nik"]]);
  await rejects(asUser(ADMIN, () => rows("select * from public.cek_pasien_terdaftar('[]')")), /Akses ditolak/);
  assert.equal((await asUser(DOK_B, () => rows("select * from public.cek_pasien_terdaftar($1)", [JSON.stringify([{ nama: "Budi Santoso", tanggal_lahir: "1990-05-17" }])]))).length, 0);
});

test("Pencarian pasien memeriksa seluruh pasien klinik, bukan 200 terbaru", async () => {
  await db.query("update public.patients set no_wa='0812-9999-0001' where id=$1", [P2]);
  const cari = (u, k) => asUser(u, () => rows("select public.cari_pasien_id($1) id", [k])).then((r) => r.map((x) => x.id));
  assert.deepEqual((await cari(RESEP, "budi")).sort(), [P1, P3]);
  assert.deepEqual(await cari(RESEP, "62812 9999"), [P2]);
  assert.deepEqual(await cari(RESEP, "rm-3"), [P3]);
  assert.deepEqual(await cari(DOK_B, "budi"), []);
  await rejects(cari(ADMIN, "budi"), /Akses ditolak/);
});

test("F54 & F40: order lab batal tidak bisa jadi pengeluaran; nomor surat rujukan berurutan per klinik", async () => {
  const lab = (await one("insert into public.dental_labs (clinic_id,name) values ($1,'Lab Uji') returning id", [A])).id;
  const order = (await asUser(DOK, () => one(
    "insert into public.dental_lab_orders (clinic_id,patient_id,lab_id,prosthesis_type,lab_cost_idr) values ($1,$2,$3,'crown',300000) returning id", [A, P1, lab]))).id;
  await db.query("alter table public.dental_lab_orders disable trigger user");
  await db.query("update public.dental_lab_orders set status='batal' where id=$1", [order]);
  await db.query("alter table public.dental_lab_orders enable trigger user");
  await asUser(ADMIN, () => rejects(() => one("select public.catat_biaya_lab_ke_pengeluaran($1,$2) r", [order, HARI]), /dibatalkan/));

  const surat = (nomor = null) => asUser(DOK, () => one(
    "insert into public.patient_referrals (clinic_id,patient_id,referral_number,to_doctor,to_hospital,to_specialist,anamnesis,physical_exam,diagnosis,therapy,place,date,doctor_name) values ($1,$2,$3,'dr. X','RS Contoh','Bedah Mulut','a','b','c','d','Medan',current_date,'drg. Y') returning referral_number r", [A, P1, nomor])).then((x) => x.r);
  const satu = await surat(), dua = await surat("");
  assert.match(satu, /^RJK-\d{6}-001$/); assert.match(dua, /-002$/);
  assert.equal(await surat("SR/7/XII"), "SR/7/XII");
  assert.match(await surat(), /-003$/);
});
