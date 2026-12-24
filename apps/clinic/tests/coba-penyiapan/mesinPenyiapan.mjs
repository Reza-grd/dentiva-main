/**
 * Tiruan sisi server untuk penyiapan klinik, mengikuti kontrak di docs/penyiapan-klinik.md.
 * Bekerja atas tabel di memori (`db`), dipakai server coba dan uji. Bukan kode produksi.
 *
 * Aturan pokok yang juga berlaku untuk server sungguhan:
 *  - satu bagian disimpan utuh: ada yang salah → tidak ada yang berubah;
 *  - hanya mengisi yang kosong; baris buatan klinik tidak pernah disentuh;
 *  - baris buatan penyiapan boleh diperbarui selama belum diubah siapa pun (dilacak lewat `jejak`);
 *  - kunci yang sama → balasan yang sama, tanpa menulis lagi;
 *  - null = belum diisi, tidak pernah diartikan sebagai jawaban 0.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

/** Isi templat diambil dari migrasinya, supaya server coba selalu sama dengan server sungguhan. */
const TEMPLAT = JSON.parse(readFileSync(new URL('../../../../supabase/migrations/20261231140300_templat_bawaan.sql', import.meta.url), 'utf8').split('$templat$')[1]);

export class GalatPenyiapan extends Error {}
const tolak = (pesan) => { throw new GalatPenyiapan(pesan); };
const kecil = (s) => String(s ?? '').trim().toLowerCase();
const kini = () => new Date().toISOString();
export const bulanIni = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; };
const hariIni = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export const keadaanAwal = () => ({ status: 'belum', layar: null, bagian: {}, draf: {}, jejak: {}, kunci: {}, jadwal: null, gaji: {}, bobot: null, templat: [] });

/* ── Jejak: baris yang dibuat penyiapan dan belum diubah orang lain ── */
const sidik = (baris, kolom) => JSON.stringify(kolom.map((k) => baris[k] ?? null));
const KOLOM = {
  treatments: ['nama_treatment', 'kategori', 'harga_dasar', 'durasi_menit', 'tier', 'kode_icd9cm'],
  overhead_costs: ['nama_biaya', 'kategori', 'jumlah_bulanan', 'catatan'],
  overhead_monthly_target: ['total_overhead_bulanan', 'total_bobot_estimasi'],
  master_bahan: ['nama_bahan', 'satuan_dasar', 'stok_saat_ini', 'stok_minimum', 'harga_rata2', 'stok_belum_dihitung'],
  treatment_materials: ['qty_rata2'],
  staff_compensation_profiles: ['compensation_scheme', 'base_salary_idr', 'default_fee_type', 'default_fee_value', 'modal_deduction_mode'],
  doctor_schedules: ['jam_mulai', 'jam_selesai', 'is_active'],
  clinic_settings: ['value'],
  recall_sop: ['perlu', 'interval_hari', 'wajib', 'tujuan'],
};
const kunciBaris = (tabel, b) => `${tabel}:${b.id ?? b.key}`;
const milikPenyiapan = (db, tabel, b) => db.penyiapan.jejak[kunciBaris(tabel, b)] === sidik(b, KOLOM[tabel]);
const catatJejak = (db, tabel, b) => { db.penyiapan.jejak[kunciBaris(tabel, b)] = sidik(b, KOLOM[tabel]); };
const tambah = (db, tabel, isi) => {
  const b = { id: randomUUID(), clinic_id: db.clinic.id, created_at: kini(), updated_at: kini(), ...isi };
  db[tabel].push(b);
  if (KOLOM[tabel]) catatJejak(db, tabel, b);
  return b;
};
const perbarui = (db, tabel, b, isi) => { Object.assign(b, isi, { updated_at: kini() }); catatJejak(db, tabel, b); };
const hapus = (db, tabel, b) => { db[tabel].splice(db[tabel].indexOf(b), 1); delete db.penyiapan.jejak[kunciBaris(tabel, b)]; };

const setelan = (db, key) => db.clinic_settings.find((s) => s.key === key);
/** Isi setelan yang kosong, atau perbarui bila masih isian penyiapan. true = tersimpan. */
function isiSetelan(db, key, value) {
  const s = setelan(db, key);
  if (!s) { tambah(db, 'clinic_settings', { key, value }); return true; }
  if (!String(s.value ?? '').trim() || milikPenyiapan(db, 'clinic_settings', s)) { perbarui(db, 'clinic_settings', s, { value }); return true; }
  return false;
}

/* ── Aturan bawaan yang menempel ke staf ── */
export function terapkanJadwal(db, dokter) {
  const { jadwal } = db.penyiapan;
  if (!jadwal) return 0;
  const punya = db.doctor_schedules.filter((s) => s.dokter_id === dokter.id);
  if (punya.some((s) => !milikPenyiapan(db, 'doctor_schedules', s))) return 0;
  punya.forEach((s) => hapus(db, 'doctor_schedules', s));
  jadwal.forEach((j) => tambah(db, 'doctor_schedules', { dokter_id: dokter.id, hari: j.hari, jam_mulai: `${j.jam_mulai}:00`, jam_selesai: `${j.jam_selesai}:00`, is_active: true, keterangan: null }));
  return 1;
}
export function terapkanGaji(db, staf) {
  const aturan = db.penyiapan.gaji?.[staf.role];
  const ada = db.staff_compensation_profiles.find((p) => p.user_id === staf.id);
  if (ada && !milikPenyiapan(db, 'staff_compensation_profiles', ada)) return 0;
  if (!aturan?.lengkap) { if (ada && !aturan) hapus(db, 'staff_compensation_profiles', ada); return 0; }
  const { lengkap: _l, ...isi } = aturan;
  const baris = { ...isi, base_salary_idr: isi.base_salary_idr ?? 0, modal_deduction_mode: isi.modal_deduction_mode ?? 'bahan_dan_lab' };
  if (ada) perbarui(db, 'staff_compensation_profiles', ada, baris);
  else tambah(db, 'staff_compensation_profiles', { user_id: staf.id, full_name: staf.full_name, staff_category: staf.role, is_active: true, ...baris });
  return 1;
}
/** Dipanggil saat manajer menambah staf: aturan bawaan klinik langsung menempel. */
export function stafBaru(db, staf) {
  if (staf.role === 'dokter') terapkanJadwal(db, staf);
  terapkanGaji(db, staf);
}

/** Pembagi biaya bulanan untuk bulan berjalan. Hanya bila total dan perkiraan pasien sama-sama ada. */
function hitungTarget(db) {
  const total = db.overhead_costs.filter((o) => o.aktif !== false).reduce((s, o) => s + Number(o.jumlah_bulanan), 0);
  const ada = db.overhead_monthly_target.find((t) => t.periode === bulanIni());
  if (db.overhead_monthly_target.some((t) => t.periode <= bulanIni() && !milikPenyiapan(db, 'overhead_monthly_target', t))) return;
  if (!total || !db.penyiapan.bobot) { if (ada) hapus(db, 'overhead_monthly_target', ada); return; }
  const isi = { total_overhead_bulanan: total, total_bobot_estimasi: db.penyiapan.bobot, overhead_per_unit_bobot: total / db.penyiapan.bobot, catatan: 'Perkiraan dari penyiapan klinik' };
  if (ada) perbarui(db, 'overhead_monthly_target', ada, isi); else tambah(db, 'overhead_monthly_target', { periode: bulanIni(), ...isi });
}

/* ── Status ── */
const punyaKlinik = (db, tabel) => db[tabel].filter((b) => !milikPenyiapan(db, tabel, b));
export function status(db, profil) {
  if (profil?.role !== 'admin') return { boleh: false };
  const p = db.penyiapan;
  const nilai = (key) => { const s = setelan(db, key); return s && !milikPenyiapan(db, 'clinic_settings', s) ? s.value || '' : ''; };
  const ada = {
    nama: setelan(db, 'clinic_name')?.value || db.clinic.name,
    alamat: nilai('clinic_address'),
    telepon: nilai('clinic_phone'),
    tindakan: punyaKlinik(db, 'treatments').map((t) => ({ kode: t.kode_treatment, nama: t.nama_treatment })),
    biaya: punyaKlinik(db, 'overhead_costs').map((o) => o.nama_biaya),
    bahan: punyaKlinik(db, 'master_bahan').map((m) => ({ kode: m.kode_bahan, nama: m.nama_bahan })),
    dokter: db.users.filter((u) => u.role === 'dokter' && u.is_active !== false).length,
  };
  return {
    boleh: true,
    kosong: !db.treatments.length && !db.overhead_costs.length && !db.master_bahan.length && !db.visits.length && !db.patients.length,
    status: p.status, layar: p.layar, bagian: p.bagian, draf: p.draf, ada,
  };
}

export function kemajuan(db, { p_status, p_layar, p_bagian, p_draf }) {
  if (!['berjalan', 'dilewati'].includes(p_status)) tolak('Status penyiapan tidak dikenal.');
  const p = db.penyiapan;
  if (p.status !== 'selesai') p.status = p_status; // yang sudah selesai tetap selesai walau dibuka lagi
  p.layar = p_layar ?? null;
  // Hanya "dilewati" yang datang dari aplikasi; bagian yang sudah tersimpan tidak bisa mundur.
  p.bagian = { ...Object.fromEntries(Object.entries(p_bagian || {}).filter(([, v]) => v === 'dilewati')), ...Object.fromEntries(Object.entries(p.bagian).filter(([, v]) => v === 'selesai')) };
  if (p_draf) p.draf = p_draf;
  return { ok: true };
}

/* ── Empat bagian ── */
const BAGIAN = {
  profil(db, isi) {
    if (!Array.isArray(isi.jadwal) || !isi.jadwal.length) tolak('Pilih paling sedikit satu hari buka.');
    if (isi.jadwal.some((j) => !(j.jam_mulai < j.jam_selesai) || j.hari < 0 || j.hari > 6)) tolak('Jam tutup harus sesudah jam buka.');
    const ditambah = {}; const dibiarkan = {};
    for (const [nama, key, nilai] of [['alamat', 'clinic_address', isi.alamat], ['telepon', 'clinic_phone', isi.telepon]]) {
      if (nilai) (isiSetelan(db, key, nilai) ? ditambah : dibiarkan)[nama] = 1;
    }
    db.penyiapan.jadwal = isi.jadwal;
    db.penyiapan.ukuran = isi.ukuran;
    db.penyiapan.pasien_per_hari = isi.pasien_per_hari;
    const dokter = db.users.filter((u) => u.role === 'dokter');
    const n = dokter.reduce((s, d) => s + terapkanJadwal(db, d), 0);
    if (n) ditambah.jadwal = n;
    if (dokter.length - n) dibiarkan.jadwal = dokter.length - n;
    return { ditambah, dibiarkan, belum_diisi: {} };
  },

  layanan(db, isi) {
    if (!isi.tindakan?.length && !db.treatments.length) tolak('Pilih paling sedikit satu tindakan.');
    const ditambah = { tindakan: 0 }; const dibiarkan = { tindakan: 0 };
    const kirim = new Set();
    for (const t of isi.tindakan || []) {
      if (t.harga_dasar === null || t.harga_dasar === undefined || Number(t.harga_dasar) < 0) tolak(`${t.nama_treatment} belum ada harganya.`);
      kirim.add(kecil(t.kode_treatment));
      const { harga_contoh: _c, ...baris } = t;
      const ada = db.treatments.find((x) => kecil(x.kode_treatment) === kecil(t.kode_treatment) || kecil(x.nama_treatment) === kecil(t.nama_treatment));
      if (!ada) { tambah(db, 'treatments', { ...baris, is_active: true }); ditambah.tindakan += 1; }
      else if (milikPenyiapan(db, 'treatments', ada)) { perbarui(db, 'treatments', ada, baris); ditambah.tindakan += 1; }
      else dibiarkan.tindakan += 1;
    }
    for (const t of [...db.treatments]) {
      if (kirim.has(kecil(t.kode_treatment)) || !milikPenyiapan(db, 'treatments', t) || db.visit_treatments.some((v) => v.treatment_id === t.id)
        || ['recall_sop', 'treatment_materials'].some((k) => db[k].some((r) => r.treatment_id === t.id && !milikPenyiapan(db, k, r)))) continue;
      db.recall_sop.filter((r) => r.treatment_id === t.id).forEach((r) => hapus(db, 'recall_sop', r));
      db.treatment_materials.filter((m) => m.treatment_id === t.id).forEach((m) => hapus(db, 'treatment_materials', m));
      hapus(db, 'treatments', t);
    }
    isiKontrolUlang(db);
    isiTemplat(db);
    return { ditambah, dibiarkan, belum_diisi: {} };
  },

  keuangan(db, isi) {
    const ditambah = { biaya: 0, gaji: 0 }; const dibiarkan = { biaya: 0, gaji: 0 }; const belum_diisi = { biaya: 0 };
    const kirim = new Set();
    for (const b of isi.biaya || []) {
      const ada = db.overhead_costs.find((x) => kecil(x.nama_biaya) === kecil(b.nama_biaya));
      if (b.jumlah_bulanan === null || b.jumlah_bulanan === undefined) { belum_diisi.biaya += 1; continue; } // jumlah wajib di tabel: tidak dibuat, bukan 0
      if (Number(b.jumlah_bulanan) < 0) tolak(`Nominal ${b.nama_biaya} tidak boleh minus.`);
      kirim.add(kecil(b.nama_biaya));
      if (!ada) { tambah(db, 'overhead_costs', { ...b, aktif: true }); ditambah.biaya += 1; }
      else if (milikPenyiapan(db, 'overhead_costs', ada)) { perbarui(db, 'overhead_costs', ada, b); ditambah.biaya += 1; }
      else dibiarkan.biaya += 1;
    }
    for (const o of [...db.overhead_costs]) if (!kirim.has(kecil(o.nama_biaya)) && milikPenyiapan(db, 'overhead_costs', o)) hapus(db, 'overhead_costs', o);
    db.penyiapan.bobot = isi.bobot_estimasi ?? null;
    hitungTarget(db);
    for (const g of Object.values(isi.gaji || {})) if (g?.default_fee_type === 'persen_net' && g.default_fee_value > 100) tolak('Persentase dokter paling besar 100.');
    db.penyiapan.gaji = isi.gaji || {};
    for (const u of db.users.filter((x) => x.role !== 'admin')) { const n = terapkanGaji(db, u); ditambah.gaji += n; if (!n && db.penyiapan.gaji[u.role]?.lengkap) dibiarkan.gaji += 1; }
    return { ditambah, dibiarkan, belum_diisi };
  },

  stok(db, isi, profil) {
    const ditambah = { bahan: 0, stok: 0, takaran: 0 }; const dibiarkan = { bahan: 0 }; const belum_diisi = { stok: 0, harga_beli: 0 };
    const kirim = new Set(); const diatur = new Set();
    const opname = (m, sebelum, sesudah) => {
      const o = tambah(db, 'stok_opname', { material_id: m.id, tanggal: hariIni(), stok_sistem: sebelum, stok_fisik: sesudah, selisih: sesudah - sebelum, catatan: 'Stok awal dari penyiapan klinik', dilakukan_oleh: profil?.id });
      if (sesudah !== sebelum) tambah(db, 'stok_movements', { material_id: m.id, tipe: 'opname', jumlah: sesudah - sebelum, stok_sebelum: sebelum, stok_sesudah: sesudah, referensi_tipe: 'opname', referensi_id: o.id, catatan: 'Stok awal dari penyiapan klinik', created_by: profil?.id });
    };
    for (const b of isi.bahan || []) {
      if ([b.stok_awal, b.harga_beli, b.stok_minimum].some((n) => n !== null && n !== undefined && Number(n) < 0)) tolak(`Angka untuk ${b.nama_bahan} tidak boleh minus.`);
      kirim.add(kecil(b.kode_bahan));
      const { stok_awal, stok_minimum, harga_beli, ...baris } = b;
      const nilai = { ...baris, satuan_beli: baris.satuan_dasar, faktor_konversi: 1, stok_minimum: stok_minimum ?? 0, harga_rata2: harga_beli ?? 0, kode_kfa: null, stok_belum_dihitung: (stok_awal ?? null) === null };
      let m = db.master_bahan.find((x) => kecil(x.kode_bahan) === kecil(b.kode_bahan) || kecil(x.nama_bahan) === kecil(b.nama_bahan));
      if (m && !milikPenyiapan(db, 'master_bahan', m)) { dibiarkan.bahan += 1; continue; }
      const sebelum = m ? Number(m.stok_saat_ini) : 0; const belum = !m || m.stok_belum_dihitung;
      if (m) perbarui(db, 'master_bahan', m, { ...nilai, stok_saat_ini: stok_awal ?? 0 });
      else m = tambah(db, 'master_bahan', { ...nilai, stok_saat_ini: stok_awal ?? 0, is_active: true, supplier: null });
      diatur.add(m.id);
      ditambah.bahan += 1;
      if (stok_awal === null || stok_awal === undefined) {
        belum_diisi.stok += 1;
        if (sebelum) tambah(db, 'stok_movements', { material_id: m.id, tipe: 'penyesuaian', jumlah: -sebelum, stok_sebelum: sebelum, stok_sesudah: 0, referensi_tipe: 'opname', referensi_id: null, catatan: 'Stok awal dari penyiapan klinik', created_by: profil?.id });
      }
      else { ditambah.stok += 1; if (stok_awal !== sebelum || belum) opname(m, sebelum, stok_awal); }
      if (harga_beli === null || harga_beli === undefined) belum_diisi.harga_beli += 1;
    }
    for (const m of [...db.master_bahan]) {
      if (kirim.has(kecil(m.kode_bahan)) || !milikPenyiapan(db, 'master_bahan', m)) continue;
      for (const t of ['stok_opname', 'stok_movements', 'treatment_materials']) db[t].filter((x) => x.material_id === m.id).forEach((x) => db[t].splice(db[t].indexOf(x), 1));
      hapus(db, 'master_bahan', m);
    }
    // Takaran: hanya untuk tindakan yang resepnya kosong atau seluruhnya masih bawaan penyiapan.
    const perTindakan = new Map();
    for (const r of isi.takaran || []) perTindakan.set(r.kode_treatment, [...(perTindakan.get(r.kode_treatment) || []), r]);
    for (const [kode, resep] of perTindakan) {
      const t = db.treatments.find((x) => kecil(x.kode_treatment) === kecil(kode));
      if (!t) continue;
      const lama = db.treatment_materials.filter((x) => x.treatment_id === t.id);
      if (lama.some((x) => !milikPenyiapan(db, 'treatment_materials', x))) continue;
      lama.forEach((x) => hapus(db, 'treatment_materials', x));
      let n = 0;
      for (const r of resep) {
        const m = db.master_bahan.find((x) => kecil(x.kode_bahan) === kecil(r.kode_bahan));
        if (m) { tambah(db, 'treatment_materials', { treatment_id: t.id, material_id: m.id, qty_rata2: r.qty_rata2, wajib: true, wastage_percent: 0, catatan: 'Bawaan Dentiva' }); n += 1; }
      }
      if (n) ditambah.takaran += 1;
    }
    return { ditambah, dibiarkan, belum_diisi };
  },
};

/** Simpan satu bagian utuh. Gagal → seluruh `db` kembali seperti sebelumnya. */
export function simpanBagian(db, bagian, { p_isi, p_kunci }, profil) {
  if (profil?.role !== 'admin') tolak('Penyiapan klinik hanya untuk akun manajer.');
  const lama = db.penyiapan.kunci[bagian];
  if (p_kunci && lama?.kunci === p_kunci) return lama.balasan;
  const cadangan = structuredClone(db);
  try {
    const hasil = BAGIAN[bagian](db, p_isi || {}, profil);
    db.penyiapan.bagian = { ...db.penyiapan.bagian, [bagian]: 'selesai' };
    if (db.penyiapan.status !== 'selesai') db.penyiapan.status = 'berjalan';
    const balasan = { ok: true, ...hasil, kemajuan: { ...db.penyiapan.bagian } };
    db.penyiapan.kunci[bagian] = { kunci: p_kunci, balasan };
    return balasan;
  } catch (e) {
    for (const k of Object.keys(db)) delete db[k];
    Object.assign(db, cadangan);
    throw e;
  }
}

/** Salinan aturan recall_sop_isi_default (migrasi 20261128090000): kontrol ulang dari nama tindakan, hanya yang belum punya. */
const KONTROL = [
  ['saluran akar|psa|endodon', 7, true, 'Lanjutan perawatan saluran akar'], ['pulpotomi|pulpektomi|perawatan saraf', 7, true, 'Lanjutan perawatan saraf gigi'],
  ['implan', 14, true, 'Kontrol penyembuhan implan'], ['odontektomi|impaksi|sisa akar|alveolo|eksisi|insisi|abses|bedah', 7, true, 'Kontrol pasca tindakan bedah & lepas jahitan'],
  ['ortodon|behel|kawat gigi|bracket|aligner', 30, true, 'Kontrol & aktivasi kawat gigi'], ['gigi tiruan|denture|protesa', 7, false, 'Penyesuaian gigi tiruan'],
  ['mahkota|crown|jembatan|bridge|veneer|inlay|onlay', 14, false, 'Kontrol pemasangan restorasi'], ['kuretase|root planing|srp|gingivek|gingivopl|periodon', 30, false, 'Evaluasi jaringan gusi'],
  ['scaling|karang gigi', 180, false, 'Kontrol rutin & scaling berkala'], ['sealant|fluor', 180, false, 'Kontrol rutin gigi anak'], ['tambal|restorasi', 180, false, 'Kontrol tambalan'],
  ['cabut|ekstraksi', null, false, null], ['bleaching|pemutihan', null, false, null], ['rontgen|radiograf|foto', null, false, null], ['pemeriksaan|konsultasi|kontrol', 180, false, 'Kontrol rutin 6 bulan'],
].map(([pola, ...sisa]) => [new RegExp(pola), ...sisa]);
function isiKontrolUlang(db) {
  for (const t of db.treatments) {
    const aturan = KONTROL.find(([pola]) => pola.test(`${t.nama_treatment} ${t.kategori || ''}`.toLowerCase()));
    if (!aturan || db.recall_sop.some((r) => r.treatment_id === t.id)) continue;
    const [, interval_hari, wajib, tujuan] = aturan;
    tambah(db, 'recall_sop', { treatment_id: t.id, perlu: interval_hari !== null, interval_hari, wajib, tujuan });
  }
}
/** Templat SOAP dan edukasi untuk tindakan klinik. Jenis yang sudah punya templat buatan klinik dilewati seluruhnya. */
function isiTemplat(db) {
  const pernah = db.penyiapan.templat;
  const punya = (tabel) => db[tabel].some((x) => !pernah.includes(x.treatment_type));
  const soap = punya('soap_templates'); const edukasi = punya('treatment_education_templates');
  for (const v of TEMPLAT) {
    if (pernah.includes(v.nama) || !db.treatments.some((t) => t.is_active !== false && new RegExp(v.pola).test(t.nama_treatment.toLowerCase()))) continue;
    if (!soap) tambah(db, 'soap_templates', { treatment_type: v.nama, keluhan: v.keluhan, pemeriksaan_fisik: v.pemeriksaan, diagnosa: '', terapi: v.terapi, bawaan_perlu_ditinjau: true });
    if (!edukasi) tambah(db, 'treatment_education_templates', { treatment_type: v.nama, education_text: v.edukasi, medication_instructions: '', keywords: v.kata_kunci, bawaan_perlu_ditinjau: true });
    db.penyiapan.templat = [...db.penyiapan.templat, v.nama];
  }
}
function tandaiDitinjau(db, { p_jenis, p_id }, profil) {
  if (!['admin', 'dokter'].includes(profil?.role)) tolak('Templat hanya bisa ditinjau dokter atau manajer.');
  const t = (db[{ soap: 'soap_templates', edukasi: 'treatment_education_templates' }[p_jenis]] || []).find((x) => x.id === p_id);
  if (!t) tolak('Templat tidak ditemukan.');
  t.bawaan_perlu_ditinjau = false;
  return true;
}
export function selesai(db, profil) {
  if (profil?.role !== 'admin') tolak('Penyiapan klinik hanya untuk akun manajer.');
  isiKontrolUlang(db);
  isiTemplat(db);
  db.penyiapan.status = 'selesai';
  db.penyiapan.layar = null;
  return { ok: true, kontrol_ulang: db.recall_sop.filter((r) => r.perlu).length };
}

/** Pintu semua RPC penyiapan. undefined = bukan milik mesin ini. */
export function jawabRpc(db, nama, argumen, profil) {
  if (nama === 'penyiapan_klinik_status') return status(db, profil);
  if (nama === 'templat_tandai_ditinjau') return tandaiDitinjau(db, argumen, profil);
  if (!nama.startsWith('penyiapan_klinik_')) return undefined;
  if (profil?.role !== 'admin') tolak('Penyiapan klinik hanya untuk akun manajer.');
  if (nama === 'penyiapan_klinik_kemajuan') return kemajuan(db, argumen);
  if (nama === 'penyiapan_klinik_selesai') return selesai(db, profil);
  if (nama === 'penyiapan_klinik_gaji_bawaan') return Object.keys(db.penyiapan.gaji || {}).length ? db.penyiapan.gaji : null;
  const bagian = nama.replace('penyiapan_klinik_', '');
  return BAGIAN[bagian] ? simpanBagian(db, bagian, argumen, profil) : undefined;
}
