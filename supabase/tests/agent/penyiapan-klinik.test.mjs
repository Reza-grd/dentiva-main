/** Penyiapan klinik (docs/penyiapan-klinik.md) pada skema produksi asli: RPC, bawaan staf, stok belum dihitung, target diteruskan, templat. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { before, test } from "node:test";
import { bantu } from "./bantu.mjs";
import { buildDb } from "./schema.mjs";

let db;
const B = bantu(() => db);
const { asUser, rows, one, rejects, siapkanKlinik } = B;
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [KA, KB, LAMA, KC, KD] = [id(1), id(2), id(3), id(4), id(5)];
const [MA, DA, RA, MB, ML, DL, MC, MD, DD] = [id(11), id(12), id(13), id(21), id(31), id(32), id(41), id(51), id(52)];
const SEBELUM = "20261231130600";

const kirim = (bagian, isi, kunci = randomUUID()) => one(`select public.penyiapan_klinik_${bagian}($1::jsonb, $2::uuid) r`, [JSON.stringify(isi), kunci]).then((x) => x.r);
const status = () => one("select public.penyiapan_klinik_status() r").then((x) => x.r);
const n = async (tabel, klinik, syarat = "true") => (await one(`select count(*)::int n from ${tabel} where clinic_id = $1 and ${syarat}`, [klinik])).n;
const tambahStaf = async (uid, peran, klinik, nama) => {
  await db.exec("reset role");
  await db.query(`insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data) values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, '{}')`, [uid, `${uid}@uji.local`]);
  await db.query("insert into public.users (id, email, full_name, role, clinic_id, status) values ($1, $2, $3, $4, $5, 'active')", [uid, `${uid}@uji.local`, nama, peran, klinik]);
};

const PROFIL = { alamat: "Jl. Uji 1", telepon: "0812000", ukuran: "kecil", pasien_per_hari: 10, jadwal: [1, 2, 3].map((hari) => ({ hari, jam_mulai: "09:00", jam_selesai: "17:00" })) };
const T = (kode, nama, harga = 100000, lain = {}) => ({ kode_treatment: kode, nama_treatment: nama, kategori: "Perawatan", harga_dasar: harga, durasi_menit: 30, tier: "ringan", kode_icd9cm: null, harga_contoh: true, ...lain });
const LAYANAN = { layanan: ["umum"], tindakan: [T("PRV-001", "Scaling"), T("RST-001", "Tambal Gigi", 250000, { kode_icd9cm: "23.2" }), T("EKS-002", "Pencabutan Gigi Permanen", 200000), T("RAD-001", "Rontgen Gigi", 80000)] };
const KEUANGAN = {
  biaya: [{ nama_biaya: "Sewa tempat", kategori: "Sewa", jumlah_bulanan: 3000000, catatan: null }, { nama_biaya: "Listrik", kategori: "Utilitas", jumlah_bulanan: 1000000, catatan: null }, { nama_biaya: "Air", kategori: "Utilitas", jumlah_bulanan: null, catatan: null }],
  bobot_estimasi: 400,
  gaji: {
    dokter: { compensation_scheme: "fee_saja", base_salary_idr: null, default_fee_type: "persen_net", default_fee_value: 40, modal_deduction_mode: "bahan_dan_lab", lengkap: true },
    perawat: { compensation_scheme: "gaji_saja", base_salary_idr: 2500000, default_fee_type: null, default_fee_value: null, modal_deduction_mode: null, lengkap: true },
    resepsionis: { compensation_scheme: "gaji_saja", base_salary_idr: null, default_fee_type: null, default_fee_value: null, modal_deduction_mode: null, lengkap: true },
  },
};
const M = (kode, nama, lain = {}) => ({ kode_bahan: kode, nama_bahan: nama, kategori: "Consumable", satuan_dasar: "buah", stok_awal: null, stok_minimum: 10, harga_beli: null, ...lain });
const STOK = {
  bahan: [M("SKP-001", "Sarung tangan", { stok_awal: 100, harga_beli: 1000 }), M("SKP-002", "Masker"), M("SKP-003", "Kasa", { stok_awal: 0 }), M("OBT-001", "Obat Uji", { kategori: "Obat", satuan_dasar: "tablet", dosis_default: "1", frekuensi_default: "3x sehari", qty_default: 10 })],
  takaran: [{ kode_treatment: "PRV-001", kode_bahan: "SKP-001", qty_rata2: 2 }, { kode_treatment: "PRV-001", kode_bahan: "SKP-002", qty_rata2: 1.5 }, { kode_treatment: "RST-001", kode_bahan: "SKP-002", qty_rata2: 1 }],
};
const bahan = (klinik, kode) => one("select * from public.master_bahan where clinic_id = $1 and kode_bahan = $2", [klinik, kode]);
const tindakan = (klinik, kode) => one("select * from public.treatments where clinic_id = $1 and kode_treatment = $2", [klinik, kode]);

let kunjungan = 500;
/** Kunjungan selesai dengan satu tindakan, lalu proses stok + snapshot biaya. */
const pakai = async (klinik, dokter, treatmentId, qty = 1) => {
  await db.exec("reset role");
  const p = id(kunjungan++); const v = id(kunjungan++); const vt = id(kunjungan++);
  await db.query("insert into public.patients (id, clinic_id, no_rm, nama_lengkap) values ($1, $2, $3, 'Pasien Uji')", [p, klinik, `RM-${kunjungan}`]);
  await db.query("insert into public.visits (id, clinic_id, patient_id, dokter_id, visit_number, tanggal_kunjungan, status) values ($1, $2, $3, $4, $5, current_date, 'ongoing')", [v, klinik, p, dokter, kunjungan]);
  await db.query("insert into public.visit_treatments (id, clinic_id, visit_id, treatment_id, quantity, harga_satuan, subtotal) values ($1, $2, $3, $4, $5, 100000, $5::int * 100000)", [vt, klinik, v, treatmentId, qty]);
  await db.query("select public.fn_proses_stok_dan_snapshot_visit_treatment($1)", [vt]);
  return vt;
};

const gambarLama = async () => {
  const hasil = {};
  for (const t of ["treatments", "overhead_costs", "overhead_monthly_target", "master_bahan", "treatment_materials", "doctor_schedules", "staff_compensation_profiles", "clinic_settings", "soap_templates", "treatment_education_templates", "recall_sop", "treatment_cost_snapshot", "stok_movements", "stok_opname"])
    hasil[t] = (await rows(`select (to_jsonb(t) - 'stok_belum_dihitung' - 'bawaan_perlu_ditinjau') b from public.${t} t where clinic_id = $1 order by id`, [LAMA])).map((x) => x.b);
  return hasil;
};
let sebelum;

before(async () => {
  // Klinik lama sudah berisi SEBELUM migrasi penyiapan dipasang.
  db = await buildDb({ upTo: SEBELUM });
  await siapkanKlinik({ [KA]: "Klinik A", [KB]: "Klinik B", [LAMA]: "Klinik Lama", [KC]: "Klinik C", [KD]: "Klinik D" },
    { [MA]: ["admin", KA], [DA]: ["dokter", KA, "drg. Ada"], [RA]: ["resepsionis", KA, "Resepsionis Ada"], [MB]: ["admin", KB], [ML]: ["admin", LAMA], [DL]: ["dokter", LAMA], [MC]: ["admin", KC], [MD]: ["admin", KD], [DD]: ["dokter", KD] });
  for (const k of [KA, KB, LAMA, KC, KD]) for (const [t, b] of [["ringan", 1], ["sedang", 2], ["berat", 4]])
    await db.query("insert into public.tier_weights (clinic_id, tier, label, bobot) values ($1, $2, $2, $3) on conflict do nothing", [k, t, b]);
  await db.query("insert into public.treatments (id, clinic_id, kode_treatment, nama_treatment, harga_dasar, tier) values ($1, $2, 'L-1', 'Scaling Lama', 100000, 'ringan')", [id(301), LAMA]);
  await db.query("insert into public.master_bahan (id, clinic_id, kode_bahan, nama_bahan, satuan_dasar, stok_saat_ini, stok_minimum, harga_rata2) values ($1, $2, 'B-1', 'Kapas', 'buah', 0, 5, 100)", [id(302), LAMA]);
  await db.query("insert into public.treatment_materials (clinic_id, treatment_id, material_id, qty_rata2) values ($1, $2, $3, 1)", [LAMA, id(301), id(302)]);
  await db.query("insert into public.overhead_costs (clinic_id, nama_biaya, kategori, jumlah_bulanan) values ($1, 'Gaji Perawat', 'Gaji', 2000000)", [LAMA]);
  await db.query("insert into public.overhead_monthly_target (clinic_id, periode, total_overhead_bulanan, total_bobot_estimasi) values ($1, (date_trunc('month', now()) - interval '2 months')::date, 1000000, 100)", [LAMA]);
  await db.query("insert into public.treatment_education_templates (clinic_id, treatment_type, education_text) values ($1, 'Pencabutan Gigi', 'punya klinik lama')", [LAMA]);
  await pakai(LAMA, DL, id(301)); // snapshot sebelum target diteruskan
  sebelum = await gambarLama();
  const dir = new URL("../../migrations/", import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql") && x.split("_")[0] > SEBELUM).sort()) {
    const sql = readFileSync(new URL(f, dir), "utf8");
    await db.exec(sql); await db.exec(sql); // aman dijalankan dua kali
  }
});

test("klinik lama tidak berubah oleh migrasi", async () => {
  assert.deepEqual(await gambarLama(), sebelum);
  assert.equal((await bahan(LAMA, "B-1")).stok_belum_dihitung, false);
  assert.equal((await one("select count(*)::int n from private.penyiapan_klinik")).n, 0);
});

test("peran lain dan anon ditolak; tabel private tidak terjangkau", async () => {
  for (const u of [DA, RA]) await asUser(u, async () => {
    assert.deepEqual(await status(), { boleh: false });
    for (const b of ["profil", "layanan", "keuangan", "stok"]) await rejects(kirim(b, {}), /hanya untuk akun manajer/);
    await rejects(rows("select public.penyiapan_klinik_kemajuan('berjalan')"), /hanya untuk akun manajer/);
    await rejects(rows("select public.penyiapan_klinik_selesai()"), /hanya untuk akun manajer/);
    await rejects(rows("select public.penyiapan_klinik_gaji_bawaan()"), /hanya untuk akun manajer/);
  });
  await db.exec("set role anon");
  try {
    await rejects(status(), /permission denied/);
    await rejects(kirim("profil", PROFIL), /permission denied/);
    await rejects(rows("select public.templat_tandai_ditinjau('soap', gen_random_uuid())"), /permission denied/);
  } finally { await db.exec("reset role"); }
  await asUser(MA, async () => {
    for (const t of ["penyiapan_klinik", "penyiapan_jejak"]) await rejects(rows(`select * from private.${t}`), /permission denied/);
    await rejects(rows("select private.terapkan_gaji_bawaan(null, null, null, null)"), /permission denied/);
  });
});

test("masukan jahat ditolak dan seluruh bagian dibatalkan", async () => {
  await asUser(MA, async () => {
    const tolak = (b, isi, re) => rejects(kirim(b, isi), re);
    await tolak("profil", { ...PROFIL, jadwal: [] }, /satu hari buka/);
    await tolak("profil", { ...PROFIL, jadwal: [{ hari: 1, jam_mulai: "17:00", jam_selesai: "09:00" }] }, /sesudah jam buka/);
    await tolak("profil", { ...PROFIL, jadwal: [{ hari: 9, jam_mulai: "09:00", jam_selesai: "10:00" }] }, /terlalu besar/);
    await tolak("profil", { ...PROFIL, jadwal: [{ hari: 1, jam_mulai: "9'; drop", jam_selesai: "10:00" }] }, /Jam buka/);
    await tolak("profil", { ...PROFIL, alamat: "x".repeat(301) }, /terlalu panjang/);
    await tolak("profil", { ...PROFIL, alamat: { a: 1 } }, /tidak bisa dibaca/);
    await tolak("layanan", { tindakan: [] }, /satu tindakan/);
    await tolak("layanan", { tindakan: "semua" }, /tidak bisa dibaca/);
    await tolak("layanan", { tindakan: [T("A", "Sah"), T("B", "Tanpa harga", null)] }, /Tanpa harga belum ada harganya/);
    for (const [harga, re] of [[-1, /minus/], [1e12, /terlalu besar/], ["100", /berupa angka/]]) await tolak("layanan", { tindakan: [T("A", "Uji", harga)] }, re);
    await tolak("layanan", { tindakan: [T("A", "Uji", 1, { tier: "gratis" })] }, /tidak dikenal/);
    await tolak("layanan", { tindakan: [T("A", "Uji", 1, { kode_icd9cm: "abc" })] }, /ICD-9-CM/);
    await tolak("layanan", { tindakan: Array.from({ length: 201 }, (_, i) => T(`K${i}`, `N${i}`)) }, /terlalu panjang/);
    await tolak("keuangan", { gaji: { dokter: { ...KEUANGAN.gaji.dokter, default_fee_value: 101 } } }, /paling besar 100/);
    await tolak("keuangan", { gaji: { dokter: { ...KEUANGAN.gaji.dokter, compensation_scheme: "bebas" } } }, /tidak dikenal/);
    await tolak("keuangan", { gaji: [] }, /tidak bisa dibaca/);
    await tolak("keuangan", { biaya: [{ nama_biaya: "Sewa", jumlah_bulanan: -5 }] }, /minus/);
    await tolak("stok", { bahan: [M("A", "Uji", { stok_awal: -1 })] }, /minus/);
    await tolak("stok", { bahan: [M("A", "Uji")], takaran: [{ kode_treatment: "x", kode_bahan: "A", qty_rata2: 0 }] }, /lebih dari 0/);
    await tolak("stok", [], /tidak bisa dibaca/);
    await rejects(kirim("profil", PROFIL, null), /tidak lengkap/);
    await rejects(rows("select public.penyiapan_klinik_kemajuan('selesai')"), /tidak dikenal/);
    await rejects(rows("select public.penyiapan_klinik_kemajuan('berjalan', null, '{}', $1::jsonb)", [JSON.stringify({ x: "y".repeat(200001) })]), /tidak bisa disimpan/);
  });
  for (const t of ["treatments", "overhead_costs", "master_bahan", "doctor_schedules"]) assert.equal(await n(`public.${t}`, KA), 0, t);
});

test("profil: hanya setelan kosong yang diisi, jadwal dokter ikut jam buka", async () => {
  await db.query("insert into public.clinic_settings (clinic_id, key, value) values ($1, 'clinic_phone', '021 asli')", [KA]);
  await asUser(MA, async () => {
    const r = await kirim("profil", { ...PROFIL, clinic_id: KB });
    assert.deepEqual([r.ok, r.ditambah, r.dibiarkan, r.kemajuan], [true, { alamat: 1, jadwal: 1 }, { telepon: 1 }, { profil: "selesai" }]);
    assert.equal((await status()).ada.telepon, "021 asli");
    assert.equal((await status()).ada.alamat, "", "alamat dari penyiapan bukan milik klinik");
  });
  assert.equal(await n("public.doctor_schedules", KA), 3);
  assert.equal(await n("public.clinic_settings", KB, "key = 'clinic_address'"), 0, "clinic_id dari klien diabaikan");
});

test("layanan: dua kali tekan, simpan ulang, dan suntingan klinik", async () => {
  await asUser(MA, async () => {
    const kunci = randomUUID();
    const a = await kirim("layanan", LAYANAN, kunci);
    assert.deepEqual(a.ditambah, { tindakan: 4 });
    const log = await one("select count(*)::int n from public.audit_logs");
    assert.deepEqual(await kirim("layanan", LAYANAN, kunci), a);
    assert.deepEqual(await one("select count(*)::int n from public.audit_logs"), log, "kunci sama tidak menulis apa pun");
    await rows("update public.treatments set harga_dasar = 1 where kode_treatment = 'RST-001'");
    const r = await kirim("layanan", { tindakan: [T("PRV-001", "Scaling", 150000), T("RST-001", "Tambal Gigi", 999000), T("EKS-002", "Pencabutan Gigi Permanen", 200000)] });
    assert.deepEqual([r.ditambah.tindakan, r.dibiarkan.tindakan], [2, 1]);
  });
  assert.equal(Number((await tindakan(KA, "RST-001")).harga_dasar), 1);
  assert.equal(Number((await tindakan(KA, "PRV-001")).harga_dasar), 150000);
  assert.equal(await tindakan(KA, "RAD-001"), undefined, "bawaan yang tidak dipilih lagi dihapus");
  assert.equal(await n("public.recall_sop", KA), 3);
  assert.deepEqual((await one("select interval_hari, wajib from public.recall_sop where treatment_id = $1", [(await tindakan(KA, "PRV-001")).id])), { interval_hari: 180, wajib: false });
});

test("templat bawaan: kerangka, ditandai, hanya jenis yang kosong, tidak dipasang ulang", async () => {
  const soap = await rows("select * from public.soap_templates where clinic_id = $1 order by treatment_type", [KA]);
  assert.deepEqual(soap.map((x) => x.treatment_type), ["Penambalan Gigi", "Pencabutan Gigi", "Scaling (Pembersihan Karang Gigi)"]);
  assert.ok(soap.every((x) => x.bawaan_perlu_ditinjau && x.diagnosa === "" && x.keluhan.includes("…")));
  const edu = await rows("select * from public.treatment_education_templates where clinic_id = $1", [KA]);
  assert.equal(edu.length, 3, "nama yang sama boleh dipakai klinik lain");
  const semua = (await one("select private.templat_bawaan() t")).t;
  for (const t of semua) {
    assert.match(t.edukasi, /ubungi klinik/, t.nama);
    assert.doesNotMatch(`${t.edukasi}`, /\b\d+\s*(mg|ml|x sehari)|amoxi|paracet|parasetamol|ibuprof|mefenam|antibiotik/i, t.nama);
    for (const k of ["keluhan", "pemeriksaan", "terapi"]) for (const b of t[k].split("\n")) assert.match(b, /: …$/, `${t.nama}: ${b}`);
  }
  const [s1, s2, s3] = soap;
  await asUser(DA, async () => assert.equal((await one("select public.templat_tandai_ditinjau('soap', $1) r", [s1.id])).r, true));
  await asUser(RA, () => rejects(rows("select public.templat_tandai_ditinjau('soap', $1)", [s2.id]), /dokter atau manajer/));
  await asUser(MB, () => rejects(rows("select public.templat_tandai_ditinjau('soap', $1)", [s2.id]), /tidak ditemukan/));
  await asUser(MA, async () => {
    await rows("update public.soap_templates set keluhan = 'Disunting' where id = $1", [s2.id]); // cara aplikasi lama menyunting
    await rows("delete from public.soap_templates where id = $1", [s3.id]);
    await kirim("layanan", { tindakan: [T("PRV-001", "Scaling", 150000), T("RST-001", "Tambal Gigi"), T("EKS-002", "Pencabutan Gigi Permanen", 200000)] });
  });
  assert.deepEqual((await rows("select bawaan_perlu_ditinjau b from public.soap_templates where clinic_id = $1", [KA])).map((x) => x.b), [false, false]);
});

test("keuangan: biaya kosong bukan Rp 0, target bulan ini, gaji hanya yang lengkap", async () => {
  await asUser(MA, async () => {
    const r = await kirim("keuangan", KEUANGAN);
    assert.deepEqual([r.ditambah, r.dibiarkan, r.belum_diisi], [{ biaya: 2, gaji: 1 }, { biaya: 0, gaji: 0 }, { biaya: 1 }]);
    assert.equal((await one("select public.penyiapan_klinik_gaji_bawaan() r")).r.perawat.base_salary_idr, 2500000);
    const t = await one("select * from public.overhead_monthly_target");
    assert.deepEqual([Number(t.total_overhead_bulanan), Number(t.total_bobot_estimasi), Number(t.overhead_per_unit_bobot)], [4000000, 400, 10000]);
    // simpan ulang: biaya yang diubah manajer tetap
    await rows("update public.overhead_costs set jumlah_bulanan = 3500000 where nama_biaya = 'Sewa tempat'");
    assert.deepEqual((await kirim("keuangan", KEUANGAN)).dibiarkan, { biaya: 1, gaji: 0 });
    assert.equal(Number((await one("select total_overhead_bulanan t from public.overhead_monthly_target")).t), 4500000);
  });
  const p = await rows("select * from public.staff_compensation_profiles where clinic_id = $1", [KA]);
  assert.deepEqual(p.map((x) => [x.user_id, x.compensation_scheme, Number(x.default_fee_value)]), [[DA, "fee_saja", 40]], "resepsionis tanpa nominal tidak dibuatkan gaji Rp 0");
});

test("staf baru: bawaan menempel, tidak menimpa, klinik tanpa bawaan tetap seperti biasa", async () => {
  await tambahStaf(id(14), "dokter", KA, "drg. Baru");
  assert.equal(await n("public.doctor_schedules", KA, `dokter_id = '${id(14)}'`), 3);
  assert.equal((await one("select default_fee_value::int v from public.staff_compensation_profiles where user_id = $1", [id(14)])).v, 40);
  await tambahStaf(id(15), "resepsionis", KA, "Resepsionis Baru");
  assert.equal(await n("public.staff_compensation_profiles", KA, `user_id = '${id(15)}'`), 0, "aturan belum lengkap");
  await tambahStaf(id(22), "dokter", KB, "drg. Klinik B");
  assert.equal(await n("public.doctor_schedules", KB), 0);
  assert.equal(await n("public.staff_compensation_profiles", KB), 0);

  await asUser(MA, async () => {
    await rows("update public.doctor_schedules set jam_mulai = '13:00' where dokter_id = $1 and hari = 1", [id(14)]);
    await rows("update public.staff_compensation_profiles set default_fee_value = 55 where user_id = $1", [id(14)]);
    const r = await kirim("profil", { ...PROFIL, jadwal: [{ hari: 5, jam_mulai: "08:00", jam_selesai: "12:00" }] });
    assert.deepEqual([r.ditambah.jadwal, r.dibiarkan.jadwal], [1, 1]);
    const k = await kirim("keuangan", { ...KEUANGAN, gaji: { dokter: { ...KEUANGAN.gaji.dokter, default_fee_value: 35 } } });
    assert.deepEqual([k.ditambah.gaji, k.dibiarkan.gaji], [1, 1]);
  });
  assert.equal(await n("public.doctor_schedules", KA, `dokter_id = '${id(14)}'`), 3);
  assert.equal((await one("select default_fee_value::int v from public.staff_compensation_profiles where user_id = $1", [id(14)])).v, 55);
  assert.equal((await one("select default_fee_value::int v from public.staff_compensation_profiles where user_id = $1", [DA])).v, 35);

  // Bawaan yang rusak tidak pernah menggagalkan penambahan akun.
  await db.query("update private.penyiapan_klinik set jadwal = '[{\"hari\": 77}]' where clinic_id = $1", [KA]);
  await tambahStaf(id(16), "dokter", KA, "drg. Tetap Masuk");
  assert.equal(await n("public.users", KA, `id = '${id(16)}'`), 1);
  await db.query("update private.penyiapan_klinik set jadwal = $2 where clinic_id = $1", [KA, JSON.stringify(PROFIL.jadwal)]);
});

test("stok: belum dihitung bukan 0, tidak memicu peringatan, dan pemakaian tetap aman", async () => {
  await asUser(MA, async () => {
    const r = await kirim("stok", STOK);
    assert.deepEqual([r.ditambah, r.belum_diisi], [{ bahan: 4, stok: 2, takaran: 2 }, { stok: 2, harga_beli: 3 }]);
    assert.equal((await one("select count(*)::int n from public.stok_opname")).n, 2);
    assert.equal((await one("select count(*)::int n from public.material_purchases")).n, 0);
    const a = (await one("select public.ai_stock_alerts() r")).r;
    assert.deepEqual([a.stok_menipis.map((x) => x.bahan), a.belum_dihitung], [["Kasa"], 2], "hanya yang benar-benar dihitung 0");
    const g = (await one("select public.ai_ringkasan_gudang() r")).r;
    assert.deepEqual([g.habis, g.menipis, g.belum_dihitung], [1, 0, 2]);
    const c = (await one("select public.ai_cari_bahan('masker') r")).r.bahan[0];
    assert.deepEqual([c.stok, c.nilai_stok, c.status], [null, null, "belum dihitung"]);
    assert.equal((await one("select public.ai_kartu_stok('masker') r")).r.bahan.stok, null);
    assert.deepEqual((await one("select public.ai_saran_pemesanan() r")).r.bahan.map((x) => x.nama), ["Kasa"]);
  });
  const vt = await pakai(KA, DA, (await tindakan(KA, "PRV-001")).id, 2);
  const m = await bahan(KA, "SKP-002");
  assert.deepEqual([Number(m.stok_saat_ini), m.stok_belum_dihitung], [-3, true], "pemakaian tercatat, tanda tetap");
  assert.equal(Number((await bahan(KA, "SKP-001")).stok_saat_ini), 96);
  assert.equal(Number((await one("select overhead_allocated o from public.treatment_cost_snapshot where visit_treatment_id = $1", [vt])).o), 22500, "4,5 juta / 400 x 2");
  await asUser(MA, async () => {
    assert.deepEqual((await one("select public.ai_stock_alerts() r")).r.stok_menipis.map((x) => x.bahan), ["Kasa"]);
    assert.ok(!(await one("select public.ai_saran_pemesanan() r")).r.bahan.some((x) => x.nama === "Masker"));
    // stok masuk pertama: mulai dari 0, tanda hilang, harga = harga beli
    await rows("insert into public.material_purchases (material_id, tanggal, jumlah_beli, jumlah_dasar, harga_satuan_beli) values ($1, current_date, 1, 50, 25000)", [m.id]);
  });
  const sesudah = await bahan(KA, "SKP-002");
  assert.deepEqual([Number(sesudah.stok_saat_ini), sesudah.stok_belum_dihitung, Number(sesudah.harga_rata2)], [50, false, 500]);
  const gerak = await rows("select tipe, jumlah::float j, stok_sebelum::float a, stok_sesudah::float b from public.stok_movements where material_id = $1 order by created_at, stok_sesudah", [m.id]);
  assert.deepEqual(gerak.map((x) => x.tipe).sort(), ["keluar", "masuk", "penyesuaian"]);
  assert.equal(gerak.reduce((s, x) => s + x.j, 0), 50, "jumlah kartu stok = stok");
  assert.ok(gerak.every((x) => x.a + x.j === x.b));
});

test("stok: harga yang belum diisi tidak menurunkan harga rata-rata", async () => {
  await asUser(MA, async () => {
    await rows("insert into public.stok_opname (material_id, tanggal, stok_sistem, stok_fisik) values ($1, current_date, 0, 40)", [(await bahan(KA, "SKP-003")).id]);
    await rows("update public.master_bahan set stok_saat_ini = 40 where kode_bahan = 'SKP-003'");
    await rows("insert into public.material_purchases (material_id, tanggal, jumlah_beli, jumlah_dasar, harga_satuan_beli) values ($1, current_date, 10, 10, 2000)", [(await bahan(KA, "SKP-003")).id]);
  });
  assert.equal(Number((await bahan(KA, "SKP-003")).harga_rata2), 2000);
});

test("stok: opname 0 lewat Eira sah untuk hitungan pertama dan bisa dibatalkan", async () => {
  const obat = await bahan(KA, "OBT-001");
  assert.equal(obat.stok_belum_dihitung, true);
  const usul = (await one("select public.ai_agent_p_stok_opname($1, $2::jsonb) r", [KA, JSON.stringify({ bahan: obat.id, stok_fisik: 0 })])).r;
  assert.match(usul.preview.rincian[0], /belum dihitung → fisik: 0/);
  await db.exec("begin");
  await db.query("select public.ai_agent_x_stok_opname($1, $2, $3::jsonb)", [KA, MA, JSON.stringify(usul.args)]);
  assert.equal((await bahan(KA, "OBT-001")).stok_belum_dihitung, false);
  await rejects(rows("select public.ai_agent_p_stok_opname($1, $2::jsonb)", [KA, JSON.stringify({ bahan: obat.id, stok_fisik: 0 })]), /tidak ada selisih/);
  await db.exec("rollback");
  const x = (await one("select public.ai_agent_x_stok_opname($1, $2, $3::jsonb) r", [KA, MA, JSON.stringify({ bahan_id: obat.id, stok_fisik: 7 })])).r;
  await db.query("select public.ai_agent_u_stok_opname($1, $2, jsonb_populate_record(null::public.ai_actions, $3::jsonb))", [KA, MA, JSON.stringify({ result: x.hasil, before: x.sebelum })]);
  const b = await bahan(KA, "OBT-001");
  assert.deepEqual([Number(b.stok_saat_ini), b.stok_belum_dihitung], [0, true]);
  assert.match((await one("select public.ai_agent_p_stok_masuk($1, $2::jsonb) r", [KA, JSON.stringify({ bahan: obat.id, jumlah_beli: 5, harga_satuan_beli: 100 })])).r.preview.rincian.join("\n"), /Stok: belum dihitung → 5/);
  await rejects(rows("select public.ai_agent_p_batch_buang($1, $2::jsonb)", [KA, JSON.stringify({ bahan: obat.id, jumlah: 1 })]), /belum dihitung/);
});

test("stok: simpan ulang tidak menyentuh bahan yang sudah dipakai dan resep buatan klinik", async () => {
  await asUser(MA, async () => {
    await rows("update public.treatment_materials set qty_rata2 = 9 where treatment_id = $1", [(await tindakan(KA, "RST-001")).id]);
    const r = await kirim("stok", { bahan: [M("SKP-001", "Sarung tangan", { stok_awal: 5 }), M("SKP-009", "Alkohol", { stok_awal: 3 })], takaran: [{ kode_treatment: "RST-001", kode_bahan: "SKP-009", qty_rata2: 1 }, { kode_treatment: "PRV-001", kode_bahan: "SKP-009", qty_rata2: 1 }] });
    assert.deepEqual([r.ditambah.bahan, r.dibiarkan.bahan, r.ditambah.takaran], [1, 1, 1]);
    // belum disentuh: jumlah yang dikosongkan lagi kembali menjadi belum dihitung
    await kirim("stok", { bahan: [M("SKP-009", "Alkohol")] });
  });
  assert.equal(Number((await bahan(KA, "SKP-001")).stok_saat_ini), 96);
  assert.ok(await bahan(KA, "SKP-002"), "bahan yang sudah dipakai tidak dihapus");
  assert.deepEqual((await rows("select qty_rata2::int q from public.treatment_materials where treatment_id = $1", [(await tindakan(KA, "RST-001")).id])), [{ q: 9 }]);
  const a = await bahan(KA, "SKP-009");
  assert.deepEqual([Number(a.stok_saat_ini), a.stok_belum_dihitung], [0, true]);
  assert.equal((await one("select sum(jumlah)::int j from public.stok_movements where material_id = $1", [a.id])).j, 0);
});

test("target biaya diteruskan ke bulan yang belum diatur; snapshot lama tetap", async () => {
  const lama = await one("select id, overhead_allocated::int o, visit_treatment_id v from public.treatment_cost_snapshot where clinic_id = $1", [LAMA]);
  assert.equal(lama.o, 0);
  const vt = await pakai(LAMA, DL, id(301));
  assert.equal((await one("select overhead_allocated::int o from public.treatment_cost_snapshot where visit_treatment_id = $1", [vt])).o, 10000);
  await db.query("select public.fn_proses_stok_dan_snapshot_visit_treatment($1)", [lama.v]);
  assert.equal((await one("select overhead_allocated::int o from public.treatment_cost_snapshot where id = $1", [lama.id])).o, 0);
  await asUser(ML, async () => {
    const o = (await one("select public.ai_daftar_overhead() r")).r.target_bulan_ini;
    assert.deepEqual([o.diteruskan_dari_bulan_lalu, Number(o.overhead_per_unit_bobot)], [true, 10000]);
    assert.equal(Number((await one("select public.ai_analisis_margin() r")).r.overhead_per_bobot), 10000);
    await rows("insert into public.overhead_monthly_target (periode, total_overhead_bulanan, total_bobot_estimasi) values ((date_trunc('month', now() at time zone 'Asia/Jakarta') + interval '1 month')::date, 9000000, 100)");
    assert.equal(Number((await one("select public.ai_analisis_margin() r")).r.overhead_per_bobot), 10000, "target bulan depan belum berlaku");
  });
  await asUser(MB, async () => assert.equal((await one("select public.ai_daftar_overhead() r")).r.target_bulan_ini, null));
});

test("klinik setengah terisi: hanya yang kosong diisi, templat dan target milik klinik dihormati", async () => {
  await asUser(ML, async () => {
    const s = await status();
    assert.deepEqual([s.kosong, s.ada.tindakan, s.ada.biaya, s.ada.bahan], [false, [{ kode: "L-1", nama: "Scaling Lama" }], ["Gaji Perawat"], [{ kode: "B-1", nama: "Kapas" }]]);
    const r = await kirim("layanan", { tindakan: [T("X-9", "scaling lama ", 5), T("RST-001", "Tambal Gigi")] });
    assert.deepEqual([r.ditambah.tindakan, r.dibiarkan.tindakan], [1, 1]);
    await kirim("keuangan", KEUANGAN);
    await kirim("stok", { bahan: [M("Z-1", "kapas", { stok_awal: 99 })], takaran: [{ kode_treatment: "L-1", kode_bahan: "B-1", qty_rata2: 5 }] });
  });
  assert.equal(Number((await tindakan(LAMA, "L-1")).harga_dasar), 100000);
  assert.equal(await n("public.overhead_costs", LAMA), 3);
  assert.equal(await n("public.overhead_monthly_target", LAMA), 2, "klinik sudah punya target sendiri");
  assert.equal(Number((await bahan(LAMA, "B-1")).stok_saat_ini), -2);
  assert.equal((await one("select qty_rata2::int q from public.treatment_materials where clinic_id = $1", [LAMA])).q, 1);
  assert.deepEqual((await rows("select education_text e from public.treatment_education_templates where clinic_id = $1", [LAMA])).map((x) => x.e), ["punya klinik lama"]);
  assert.equal(await n("public.soap_templates", LAMA), 2);
});

test("kemajuan dan draf: hanya klinik sendiri, tidak memundurkan bagian selesai", async () => {
  await asUser(MB, async () => {
    assert.deepEqual([(await status()).status, (await status()).kosong], ["belum", true]);
    await rows("select public.penyiapan_klinik_kemajuan('berjalan', 'layanan.harga', $1::jsonb, $2::jsonb)", [JSON.stringify({ profil: "dilewati", stok: "selesai", lain: "x" }), JSON.stringify({ gaji: { dokter: { gaji: 7777777 } } })]);
    const s = await status();
    assert.deepEqual([s.status, s.layar, s.bagian, s.draf.gaji.dokter.gaji], ["berjalan", "layanan.harga", { profil: "dilewati" }, 7777777]);
    await rows("select public.penyiapan_klinik_kemajuan('dilewati')");
    assert.equal((await status()).draf.gaji.dokter.gaji, 7777777, "draf null mempertahankan draf lama");
  });
  await asUser(MA, async () => {
    assert.ok(!JSON.stringify(await status()).includes("7777777"));
    await rows("select public.penyiapan_klinik_kemajuan('berjalan', null, '{\"profil\": \"dilewati\"}')");
    assert.equal((await status()).bagian.profil, "selesai");
    const r = (await one("select public.penyiapan_klinik_selesai() r")).r;
    assert.deepEqual(r, { ok: true, kontrol_ulang: 2 });
    await rows("select public.penyiapan_klinik_kemajuan('dilewati')");
    assert.equal((await status()).status, "selesai");
  });
  assert.equal(await n("public.audit_logs", KB, "new_value::text like '%7777777%'"), 0, "draf gaji tidak masuk log");
});

test("nilai terbesar yang diizinkan muat di kolom; dokter dan manajer bisa membaca kolom baru", async () => {
  const [K, NAMA] = ["K".repeat(30), "N".repeat(120)];
  await asUser(MD, async () => {
    await kirim("profil", { ...PROFIL, pasien_per_hari: 1000, alamat: "x".repeat(300), telepon: "0".repeat(30) });
    await kirim("layanan", { tindakan: [T(K, NAMA, 1e9, { kategori: "K".repeat(60), durasi_menit: 1440 })] });
    await kirim("keuangan", { biaya: Array.from({ length: 60 }, (_, i) => ({ nama_biaya: `${i}`.padEnd(100, "S"), kategori: "L".repeat(60), jumlah_bulanan: 1e9, catatan: "c".repeat(200) })), bobot_estimasi: 1, gaji: { dokter: { ...KEUANGAN.gaji.dokter, compensation_scheme: "fee_plus_gaji", base_salary_idr: 1e9, default_fee_type: "nominal_per_tindakan", default_fee_value: 1e9 } } });
    await kirim("stok", { bahan: [M(K, NAMA, { kategori: "K".repeat(60), satuan_dasar: "s".repeat(30), stok_awal: 1e8, stok_minimum: 1e8, harga_beli: 1e8, dosis_default: "d".repeat(50), frekuensi_default: "f".repeat(50), unit_dosis_default: "u".repeat(30), sediaan_default: "s".repeat(30), rute_default: "r".repeat(30), aturan_tambahan_default: "a".repeat(200), qty_default: 999 })], takaran: [{ kode_treatment: K, kode_bahan: K, qty_rata2: 1e6 }] });
  });
  for (const u of [MA, DA]) await asUser(u, async () => {
    assert.ok((await rows("select stok_belum_dihitung from public.master_bahan")).length > 0);
    assert.ok((await rows("select bawaan_perlu_ditinjau from public.soap_templates")).length > 0);
  });
});

test("isolasi: klinik lain tidak tersentuh; akun manajer nonaktif ditolak", async () => {
  for (const t of ["treatments", "overhead_costs", "overhead_monthly_target", "master_bahan", "recall_sop", "soap_templates", "treatment_education_templates", "stok_opname"])
    assert.equal(await n(`public.${t}`, KC), 0, t);
  await db.query("update public.users set status = 'suspended' where id = $1", [MC]);
  await asUser(MC, async () => {
    assert.deepEqual(await status(), { boleh: false });
    await rejects(kirim("layanan", LAYANAN), /hanya untuk akun manajer/);
  });
  assert.equal(await n("public.clinic_settings", KA, "key like 'wa\\_%'"), 0, "setelan WhatsApp tidak disentuh");
});
