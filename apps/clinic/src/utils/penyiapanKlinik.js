/**
 * Logika murni penyiapan klinik baru: urutan layar, saringan bawaan, hitungan contoh, dan isi yang dikirim ke server.
 * Aturan pokok: isian kosong tetap kosong (null, "belum diisi"), tidak pernah menjadi 0.
 */
import { LAYANAN, TINDAKAN_LAYANAN, TINDAKAN_PER_KODE } from '../data/penyiapan/layanan';
import { BAHAN_BAWAAN, BAHAN_PER_KODE, KELOMPOK_BAHAN } from '../data/penyiapan/bahan';
import { TAKARAN_BAWAAN } from '../data/penyiapan/takaran';
import { POS_BIAYA, KATEGORI_BIAYA_LAIN } from '../data/penyiapan/biaya';
import { pratinjauFee } from '../services/payrollService';

export const BAGIAN = [
  { id: 'profil', nama: 'Profil klinik', singkat: 'Profil' },
  { id: 'layanan', nama: 'Layanan dan harga', singkat: 'Layanan' },
  { id: 'keuangan', nama: 'Keuangan', singkat: 'Keuangan' },
  { id: 'stok', nama: 'Bahan dan stok', singkat: 'Bahan' },
];

export const UKURAN = [
  { id: 'sendiri', nama: 'Praktik sendiri', ket: 'Satu dokter gigi' },
  { id: 'kecil', nama: '2–3 dokter', ket: 'Bergantian atau bersamaan' },
  { id: 'besar', nama: 'Lebih dari 3 dokter', ket: 'Beberapa kursi gigi berjalan bersama' },
];

export const HARI_PENDEK = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
export const HARI_PANJANG = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const URUTAN_HARI = [1, 2, 3, 4, 5, 6, 0];

export const JAWABAN_AWAL = {
  alamat: '',
  telepon: '',
  jam: { hari: [1, 2, 3, 4, 5, 6], mulai: '09:00', selesai: '17:00', beda: {}, diubah: false },
  ukuran: null,
  tim: [],
  pasien: null,
  layanan: ['umum'],
  tindakan: {},
  biaya: {},
  biayaLain: [],
  gaji: {
    dokter: { skema: null, persen: null, potong: true, gaji: null },
    perawat: { ada: null, gaji: null, tambahan: null, nominal: null },
    resepsionis: { ada: null, gaji: null, tambahan: null, nominal: null },
  },
  bahan: {},
  bahanLain: [],
};

/** Gabungkan jawaban tersimpan dengan bentuk awal supaya kolom baru selalu ada. */
export function lengkapiJawaban(simpanan) {
  const s = simpanan && typeof simpanan === 'object' ? simpanan : {};
  const g = s.gaji || {};
  return {
    ...JAWABAN_AWAL,
    ...s,
    jam: { ...JAWABAN_AWAL.jam, ...(s.jam || {}) },
    gaji: {
      dokter: { ...JAWABAN_AWAL.gaji.dokter, ...(g.dokter || {}) },
      perawat: { ...JAWABAN_AWAL.gaji.perawat, ...(g.perawat || {}) },
      resepsionis: { ...JAWABAN_AWAL.gaji.resepsionis, ...(g.resepsionis || {}) },
    },
  };
}

/* ───────────── Angka ───────────── */

/** Teks isian uang/bilangan → bilangan bulat, atau null bila kosong. "0" tetap 0 karena memang diketik. */
export function bacaAngka(teks) {
  if (teks === null || teks === undefined) return null;
  const digit = String(teks).replace(/\D/g, '').slice(0, 12);
  return digit === '' ? null : Number(digit);
}

/** Teks isian yang boleh berkoma ("2,5") → bilangan, atau null bila kosong. */
export function bacaDesimal(teks) {
  if (teks === null || teks === undefined) return null;
  let rapi = String(teks).trim();
  if (rapi.includes(',')) rapi = rapi.replace(/\./g, '').replace(',', '.'); // 1.250,5
  else if (/^\d{1,3}(\.\d{3})+$/.test(rapi)) rapi = rapi.replace(/\./g, ''); // 1.250
  rapi = rapi.replace(/[^\d.]/g, '');
  if (rapi === '' || rapi === '.') return null;
  const n = Number(rapi);
  return Number.isFinite(n) ? n : null;
}

export const tulisAngka = (n) => (n === null || n === undefined || n === '' ? '' : Number(n).toLocaleString('id-ID', { maximumFractionDigits: 2 }));
export const rupiah = (n) => (n === null || n === undefined ? '' : `Rp\u00a0${Math.round(Number(n)).toLocaleString('id-ID')}`);

/** Biaya tahunan dibagi 12; kosong tetap kosong. */
export function biayaPerBulan(nominal, periode) {
  if (nominal === null || nominal === undefined) return null;
  return periode === 'tahun' ? Math.round(Number(nominal) / 12) : Number(nominal);
}

/**
 * Perkiraan bobot kerja sebulan untuk membagi biaya bulanan ke tiap tindakan.
 * Anggapan bawaan: satu tindakan berbobot sedang (2) per pasien. Tanpa jumlah pasien → null.
 */
export const BOBOT_PER_PASIEN = 2;
export function pasienSebulan(pasienPerHari, jumlahHari) {
  if (!pasienPerHari || !jumlahHari) return null;
  return Math.round((pasienPerHari * jumlahHari * 52) / 12);
}
export function perkiraanBobot(pasienPerHari, jumlahHari) {
  const p = pasienSebulan(pasienPerHari, jumlahHari);
  return p === null ? null : p * BOBOT_PER_PASIEN;
}

/** Nama biaya yang sebenarnya gaji: diisi di layar gaji supaya tidak terhitung dua kali. */
export const miripGaji = (nama) => /\b(gaji\w*|upah|honor\w*|thr|lembur|insentif|tunjangan|payroll|fee (dokter|perawat|staf|admin|resepsionis))\b/i.test(String(nama || ''));

/* ───────────── Urutan layar ───────────── */

const PENGATURAN = '/admin/pengaturan?tab=profile';
const JADWAL = '/admin/jadwal-dokter';
const TARIF = '/admin/treatments';
const BIAYA = '/admin/costing?tab=operasional';
const GAJI = '/admin/penggajian?tab=kompensasi';
const GUDANG = '/admin/costing?tab=gudang&sub=bahan';
const RESEP = '/admin/costing?tab=resep&sub=bom';

/** `latar` = halaman yang dibuka di belakang; `letak` = tengah | samping | pojok. */
export const LAYAR = {
  'kenalan.peran': { letak: 'tengah' },
  'kenalan.manajer': { letak: 'tengah' },
  'kenalan.pilih': { letak: 'tengah' },
  lanjut: { letak: 'tengah' },
  'profil.alamat': { bagian: 'profil', letak: 'samping', latar: PENGATURAN, halaman: 'Pengaturan, Profil Klinik' },
  'profil.jam': { bagian: 'profil', letak: 'samping', latar: JADWAL, halaman: 'Jadwal Dokter' },
  'profil.ukuran': { bagian: 'profil', letak: 'samping', latar: JADWAL, halaman: 'Jadwal Dokter' },
  'profil.pasien': { bagian: 'profil', letak: 'samping', latar: JADWAL, halaman: 'Jadwal Dokter' },
  'profil.hasil': { bagian: 'profil', letak: 'pojok', latar: PENGATURAN, halaman: 'Pengaturan, Profil Klinik', hasil: true },
  'layanan.pilih': { bagian: 'layanan', letak: 'samping', latar: TARIF, halaman: 'Master Treatment' },
  'layanan.harga': { bagian: 'layanan', letak: 'samping', latar: TARIF, halaman: 'Master Treatment' },
  'layanan.hasil': { bagian: 'layanan', letak: 'pojok', latar: TARIF, halaman: 'Master Treatment', hasil: true },
  'keuangan.biaya': { bagian: 'keuangan', letak: 'samping', latar: BIAYA, halaman: 'Biaya & Modal, Biaya Operasional' },
  'keuangan.tim': { bagian: 'keuangan', letak: 'samping', latar: GAJI, halaman: 'Penggajian & Fee' },
  'keuangan.dokter': { bagian: 'keuangan', letak: 'samping', latar: GAJI, halaman: 'Penggajian & Fee' },
  'keuangan.perawat': { bagian: 'keuangan', letak: 'samping', latar: GAJI, halaman: 'Penggajian & Fee' },
  'keuangan.resepsionis': { bagian: 'keuangan', letak: 'samping', latar: GAJI, halaman: 'Penggajian & Fee' },
  'keuangan.hasil': { bagian: 'keuangan', letak: 'pojok', latar: BIAYA, halaman: 'Biaya & Modal, Biaya Operasional', hasil: true },
  'stok.pilih': { bagian: 'stok', letak: 'samping', latar: GUDANG, halaman: 'Biaya & Modal, Gudang' },
  'stok.jumlah': { bagian: 'stok', letak: 'samping', latar: GUDANG, halaman: 'Biaya & Modal, Gudang' },
  'stok.alur': { bagian: 'stok', letak: 'samping', latar: GUDANG, halaman: 'Biaya & Modal, Gudang' },
  'stok.takaran': { bagian: 'stok', letak: 'samping', latar: RESEP, halaman: 'Biaya & Modal, Resep & HPP' },
  'stok.hasil': { bagian: 'stok', letak: 'pojok', latar: GUDANG, halaman: 'Biaya & Modal, Gudang', hasil: true },
  ringkasan: { letak: 'tengah' },
  proses: { letak: 'tengah' },
  siap: { letak: 'tengah' },
};

/** Staf yang perlu ditanyakan gajinya. Praktik sendiri menjawab dulu siapa yang membantu. */
export function stafDitanya(jawaban) {
  if (jawaban.ukuran !== 'sendiri') return ['dokter', 'perawat', 'resepsionis'];
  return ['dokter', 'perawat', 'resepsionis'].filter((s) => (jawaban.tim || []).includes(s));
}

/** Layar isian satu bagian, menyesuaikan ukuran klinik. Layar terakhir adalah tempat menyimpan. */
export function layarBagian(bagian, jawaban) {
  const gaji = [
    ...(jawaban.ukuran === 'sendiri' ? ['keuangan.tim'] : []),
    ...stafDitanya(jawaban).map((s) => `keuangan.${s}`),
  ];
  return {
    profil: ['profil.alamat', 'profil.jam', 'profil.ukuran', 'profil.pasien'],
    layanan: ['layanan.pilih', 'layanan.harga'],
    keuangan: ['keuangan.biaya', ...gaji],
    stok: ['stok.pilih', 'stok.jumlah', 'stok.alur', 'stok.takaran'],
  }[bagian] || [];
}

export const layarAwalBagian = (bagian) => layarBagian(bagian, JAWABAN_AWAL)[0];

/** Bagian berikutnya yang belum selesai atau dilewati; null bila semuanya sudah dijawab. */
export function bagianBerikut(status, sesudah = null) {
  const mulai = sesudah ? BAGIAN.findIndex((b) => b.id === sesudah) + 1 : 0;
  return BAGIAN.slice(mulai).find((b) => !status?.[b.id])?.id || null;
}

/** Layar tersimpan masih sah untuk jawaban ini? Bila tidak, mulai dari bagian yang belum dijawab. */
export function layarLanjutan(layar, jawaban, status) {
  const b = LAYAR[layar]?.bagian;
  if (b && (LAYAR[layar].hasil || layarBagian(b, jawaban).includes(layar))) return layar;
  if (['ringkasan', 'siap', 'kenalan.manajer', 'kenalan.pilih'].includes(layar)) return layar;
  const berikut = bagianBerikut(status);
  if (!Object.keys(status || {}).length) return 'kenalan.peran';
  return berikut ? layarAwalBagian(berikut) : 'ringkasan';
}

/* ───────────── Bagian 1: profil ───────────── */

/** Baris jadwal per hari dari jawaban jam buka. */
export function jadwalMingguan(jam) {
  return URUTAN_HARI.filter((h) => jam.hari.includes(h)).map((h) => ({
    hari: h,
    jam_mulai: jam.beda?.[h]?.mulai || jam.mulai,
    jam_selesai: jam.beda?.[h]?.selesai || jam.selesai,
  }));
}

/** "Senin–Sabtu, 09.00–17.00" */
export function ringkasJam(jam) {
  const hari = URUTAN_HARI.filter((h) => jam.hari.includes(h));
  if (!hari.length) return 'Belum ada hari buka';
  const pos = hari.map((h) => URUTAN_HARI.indexOf(h));
  const urut = pos.every((p, i) => i === 0 || p === pos[i - 1] + 1);
  const teksHari = hari.length === 1 ? HARI_PANJANG[hari[0]]
    : urut && hari.length > 2 ? `${HARI_PANJANG[hari[0]]}–${HARI_PANJANG[hari[hari.length - 1]]}`
      : hari.map((h) => HARI_PANJANG[h]).join(', ');
  const t = (s) => String(s).replace(':', '.');
  const beda = hari.filter((h) => jam.beda?.[h]).length;
  return `${teksHari}, ${t(jam.mulai)}–${t(jam.selesai)}${beda ? ` (${beda} hari jamnya berbeda)` : ''}`;
}

export function galatJam(jam) {
  if (!jam.hari.length) return 'Pilih paling sedikit satu hari buka.';
  const salah = jadwalMingguan(jam).find((j) => !j.jam_mulai || !j.jam_selesai || j.jam_mulai >= j.jam_selesai);
  return salah ? `Jam tutup hari ${HARI_PANJANG[salah.hari]} harus sesudah jam buka.` : null;
}

/* ───────────── Bagian 2: layanan ───────────── */

const kecil = (s) => String(s || '').trim().toLowerCase();

/** Tindakan bawaan per layanan yang dipilih. Tindakan yang sama hanya muncul sekali; yang sudah ada di klinik ditandai. */
export function tindakanTampil(jawaban, ada = {}) {
  const terpakai = new Set();
  const kodeAda = new Set((ada.tindakan || []).map((t) => kecil(t.kode)));
  const namaAda = new Set((ada.tindakan || []).map((t) => kecil(t.nama)));
  const baris = (kode, sering, alat) => {
    if (terpakai.has(kode)) return null;
    terpakai.add(kode);
    const t = TINDAKAN_PER_KODE[kode];
    const j = jawaban.tindakan?.[kode] || {};
    return {
      ...t,
      kode,
      sering,
      sudahAda: kodeAda.has(kecil(kode)) || namaAda.has(kecil(t.nama_treatment)),
      pakai: j.pakai ?? !alat,
      harga: j.harga === undefined ? t.harga_dasar : j.harga,
      hargaContoh: !j.diperiksa,
      perluAlat: alat,
    };
  };
  return LAYANAN.filter((l) => jawaban.layanan.includes(l.id)).map((l) => {
    const d = TINDAKAN_LAYANAN[l.id];
    return {
      ...l,
      sering: d.sering.map((k) => baris(k, true, false)).filter(Boolean),
      lain: [...d.lain.map((k) => baris(k, false, false)), ...d.alat.map((k) => baris(k, false, true))].filter(Boolean),
    };
  });
}

export const tindakanDipilih = (jawaban, ada) => tindakanTampil(jawaban, ada).flatMap((g) => [...g.sering, ...g.lain]).filter((t) => t.pakai && !t.sudahAda);

/* ───────────── Bagian 3: keuangan ───────────── */

/** Semua baris biaya yang dicentang atau diketik, dengan nilai per bulan (null = belum diisi). */
export function barisBiaya(jawaban) {
  const pos = POS_BIAYA.filter((p) => jawaban.biaya?.[p.id]?.pakai).map((p) => ({ ...p, ...jawaban.biaya[p.id], id: p.id }));
  const lain = (jawaban.biayaLain || []).map((l) => ({ ...l, kategori: KATEGORI_BIAYA_LAIN, lain: true }));
  return [...pos, ...lain].map((x) => ({ ...x, periode: x.periode || 'bulan', perBulan: biayaPerBulan(x.nominal ?? null, x.periode) }));
}

export function ringkasBiaya(jawaban) {
  const baris = barisBiaya(jawaban);
  const terisi = baris.filter((x) => x.perBulan !== null);
  return { baris, terisi, kosong: baris.filter((x) => x.perBulan === null), total: terisi.reduce((s, x) => s + x.perBulan, 0) };
}

/** Contoh untuk memperlihatkan hitungan. Bukan angka klinik. */
export const CONTOH = { harga: 500000, bahan: 50000, lab: 0, tindakanSebulan: 100 };

/**
 * Aturan gaji bawaan satu peran dalam bentuk kolom Penggajian (staff_compensation_profiles).
 * null = belum diisi. Nilai yang belum diketik tetap null di dalamnya, tidak pernah 0.
 */
export function aturanGaji(peran, isian) {
  if (peran === 'dokter') {
    if (!isian?.skema) return null;
    const pakaiFee = isian.skema !== 'tetap';
    const pakaiGaji = isian.skema !== 'persen';
    return {
      compensation_scheme: { persen: 'fee_saja', tetap: 'gaji_saja', keduanya: 'fee_plus_gaji' }[isian.skema],
      base_salary_idr: pakaiGaji ? isian.gaji ?? null : null,
      default_fee_type: pakaiFee ? 'persen_net' : null,
      default_fee_value: pakaiFee ? isian.persen ?? null : null,
      modal_deduction_mode: pakaiFee ? (isian.potong === false ? 'bruto' : 'bahan_dan_lab') : null,
      lengkap: (!pakaiFee || (isian.persen ?? null) !== null) && (!pakaiGaji || (isian.gaji ?? null) !== null),
    };
  }
  if (!isian?.ada || isian.ada === 'tidak') return null;
  const tambahan = ['tindakan', 'pasien'].includes(isian.tambahan) ? isian.tambahan : null;
  return {
    compensation_scheme: tambahan ? 'fee_plus_gaji' : 'gaji_saja',
    base_salary_idr: isian.gaji ?? null,
    default_fee_type: tambahan ? `nominal_per_${tambahan}` : null,
    default_fee_value: tambahan ? isian.nominal ?? null : null,
    modal_deduction_mode: null,
    lengkap: (isian.gaji ?? null) !== null && (!tambahan || (isian.nominal ?? null) !== null),
  };
}

/** Contoh fee dokter dari satu tindakan, dihitung dengan rumus Penggajian yang sama (pratinjauFee). */
export function contohFeeDokter(isian) {
  const a = aturanGaji('dokter', isian);
  if (!a || a.default_fee_type !== 'persen_net' || a.default_fee_value === null) return null;
  const p = pratinjauFee(
    [{ visit_id: 'contoh', subtotal: CONTOH.harga, quantity: 1, biaya_bahan_idr: CONTOH.bahan, biaya_lab_idr: CONTOH.lab }],
    { ...a, base_salary_idr: a.base_salary_idr || 0 },
  );
  return {
    harga: CONTOH.harga,
    potongan: a.modal_deduction_mode === 'bruto' ? 0 : CONTOH.bahan + CONTOH.lab,
    dasar: p.net_fee_basis_idr,
    persen: a.default_fee_value,
    fee: p.total_fee_idr,
  };
}

/** Contoh pendapatan sebulan perawat/resepsionis. `kali` = jumlah pasien atau tindakan sebulan. */
export function contohGajiStaf(isian, kali = CONTOH.tindakanSebulan) {
  const a = aturanGaji('perawat', isian);
  if (!a || !a.lengkap) return null;
  const baris = Array.from({ length: kali }, (_, i) => ({ visit_id: `c${i}`, subtotal: CONTOH.harga, quantity: 1 }));
  const p = pratinjauFee(a.default_fee_type ? baris : [], a);
  return { gaji: a.base_salary_idr, tambahan: p.total_fee_idr, total: p.net_payout_idr, kali, jenis: a.default_fee_type ? isian.tambahan : null, nominal: a.default_fee_value };
}

/* ───────────── Bagian 4: bahan ───────────── */

export const bahanCocok = (bahan, layanan) => bahan.layanan.includes('semua') || bahan.layanan.some((l) => layanan.includes(l));

/** Bahan per kelompok, hanya yang cocok dengan layanan klinik. */
export function bahanTampil(jawaban, ada = {}) {
  const kodeAda = new Set((ada.bahan || []).map((x) => kecil(x.kode)));
  const namaAda = new Set((ada.bahan || []).map((x) => kecil(x.nama)));
  const isi = (x) => {
    const j = jawaban.bahan?.[x.kode] || {};
    return {
      ...x,
      sudahAda: kodeAda.has(kecil(x.kode)) || namaAda.has(kecil(x.nama)),
      pakai: j.pakai ?? x.awal,
      stok: j.stok ?? null,
      harga: j.harga ?? null,
      minimal: j.minimal === undefined ? x.minimal : j.minimal,
      minimalBawaan: j.minimal === undefined,
    };
  };
  return KELOMPOK_BAHAN.map((k) => ({
    ...k,
    bahan: BAHAN_BAWAAN.filter((x) => x.kelompok === k.id && bahanCocok(x, jawaban.layanan)).map(isi),
  })).filter((k) => k.bahan.length);
}

export const kelompokLain = { id: 'lain', nama: 'Tambahan Anda', ket: 'Bahan yang Anda ketik sendiri', kategori: 'Consumable' };

/** Bahan yang dipilih, dikelompokkan, termasuk yang diketik sendiri. */
export function bahanDipilih(jawaban, ada) {
  const grup = bahanTampil(jawaban, ada).map((k) => ({ ...k, bahan: k.bahan.filter((x) => x.pakai && !x.sudahAda) }));
  const lain = (jawaban.bahanLain || []).map((x) => ({ ...x, kelompok: 'lain', kategori: 'Consumable', minimalBawaan: false }));
  return [...grup, { ...kelompokLain, bahan: lain }].filter((k) => k.bahan.length);
}

/** Alasan nama bahan ketikan tidak bisa ditambahkan, atau null bila boleh. */
export function galatBahanKetik(nama, jawaban, ada = {}) {
  const n = kecil(nama);
  if (n.length < 2) return 'Tulis nama bahannya dulu.';
  if ((jawaban.bahanLain || []).some((x) => kecil(x.nama) === n)) return `${String(nama).trim()} sudah Anda tambahkan.`;
  if ((ada.bahan || []).some((x) => kecil(x.nama) === n)) return `${String(nama).trim()} sudah ada di gudang klinik.`;
  return null;
}

/** Bahan bawaan yang namanya sama dengan ketikan (tinggal dicentang, tidak dibuat dua kali). */
export const bahanSenama = (nama, layanan) => BAHAN_BAWAAN.find((x) => kecil(x.nama) === kecil(nama) && bahanCocok(x, layanan)) || null;

/** Takaran bawaan untuk tindakan dan bahan yang benar-benar dipilih klinik. */
export function takaranUntuk(kodeTindakan, kodeBahan) {
  const punya = new Set(kodeBahan);
  return kodeTindakan
    .map((kode) => ({ kode, nama: TINDAKAN_PER_KODE[kode]?.nama_treatment, isi: (TAKARAN_BAWAAN[kode] || []).filter(([b]) => punya.has(b)).map(([b, jumlah]) => ({ kode: b, nama: BAHAN_PER_KODE[b].nama, satuan: BAHAN_PER_KODE[b].satuan, jumlah })) }))
    .filter((t) => t.isi.length);
}

/** Kode yang sama bisa dipakai klinik untuk hal lain; takaran bawaan hanya cocok bila namanya juga sama. */
const namaSama = (a, b) => Boolean(a) && String(a).trim().toLowerCase() === String(b || '').trim().toLowerCase();

/** Kode tindakan dan bahan bawaan yang akan/sudah ada di klinik, untuk mencocokkan takaran. */
export function takaranKlinik(jawaban, ada = {}) {
  const tindakan = [...new Set([...tindakanDipilih(jawaban, ada).map((t) => t.kode), ...(ada.tindakan || []).filter((t) => namaSama(TINDAKAN_PER_KODE[t.kode]?.nama_treatment, t.nama)).map((t) => t.kode)])];
  const bahan = [...new Set([...bahanDipilih(jawaban, ada).flatMap((k) => k.bahan.map((x) => x.kode)), ...(ada.bahan || []).filter((x) => namaSama(BAHAN_PER_KODE[x.kode]?.nama, x.nama)).map((x) => x.kode)])];
  return takaranUntuk(tindakan, bahan);
}

/* ───────────── Isi yang dikirim per bagian ───────────── */

export function isiBagian(bagian, jawaban, ada = {}) {
  if (bagian === 'profil') {
    return {
      alamat: jawaban.alamat.trim() || null,
      telepon: jawaban.telepon.trim() || null,
      ukuran: jawaban.ukuran,
      pasien_per_hari: jawaban.pasien ?? null,
      jadwal: jadwalMingguan(jawaban.jam),
    };
  }
  if (bagian === 'layanan') {
    return {
      layanan: jawaban.layanan,
      tindakan: tindakanDipilih(jawaban, ada).map((t) => ({
        kode_treatment: t.kode, nama_treatment: t.nama_treatment, kategori: t.kategori, harga_dasar: t.harga,
        durasi_menit: t.durasi_menit, tier: t.tier, kode_icd9cm: t.kode_icd9cm, harga_contoh: t.hargaContoh,
      })),
    };
  }
  if (bagian === 'keuangan') {
    const { baris } = ringkasBiaya(jawaban);
    const ditanya = stafDitanya(jawaban);
    const aturan = (p) => (ditanya.includes(p) ? aturanGaji(p, jawaban.gaji[p]) : null);
    return {
      biaya: baris.map((x) => ({
        nama_biaya: x.nama, kategori: x.kategori, jumlah_bulanan: x.perBulan,
        catatan: x.periode === 'tahun' && x.perBulan !== null ? `${rupiah(x.nominal).replace('\u00a0', ' ')} per tahun, dibagi 12` : null,
      })),
      bobot_estimasi: perkiraanBobot(jawaban.pasien, jawaban.jam.hari.length),
      gaji: { dokter: aturan('dokter'), perawat: aturan('perawat'), resepsionis: aturan('resepsionis') },
    };
  }
  if (bagian === 'stok') {
    return {
      bahan: bahanDipilih(jawaban, ada).flatMap((k) => k.bahan.map((x) => ({
        kode_bahan: x.kode, nama_bahan: x.nama, kategori: k.kategori, satuan_dasar: x.satuan,
        stok_awal: x.stok ?? null, stok_minimum: x.minimal ?? null, harga_beli: x.harga ?? null, ...(x.aturan || {}),
      }))),
      takaran: takaranKlinik(jawaban, ada).flatMap((t) => t.isi.map((b) => ({ kode_treatment: t.kode, kode_bahan: b.kode, qty_rata2: b.jumlah }))),
    };
  }
  throw new Error(`Bagian tidak dikenal: ${bagian}`);
}

/* ───────────── Ringkasan ───────────── */

const SKEMA_TEKS = { persen: 'persentase', tetap: 'gaji tetap', keduanya: 'gaji tetap dan persentase' };

/** Satu kalimat pendek per bagian untuk layar ringkasan. */
export function ringkasBagian(bagian, jawaban, ada = {}) {
  if (bagian === 'profil') return [ringkasJam(jawaban.jam), jawaban.pasien ? `sekitar ${jawaban.pasien} pasien per hari` : null].filter(Boolean).join(', ');
  if (bagian === 'layanan') {
    const nama = LAYANAN.filter((l) => jawaban.layanan.includes(l.id)).map((l) => l.nama).join(', ');
    return `${nama}. ${tindakanDipilih(jawaban, ada).length || (ada.tindakan || []).length} tindakan`;
  }
  if (bagian === 'keuangan') {
    const { total } = ringkasBiaya(jawaban);
    const skema = stafDitanya(jawaban).includes('dokter') && jawaban.gaji.dokter.skema;
    return [total ? `Biaya ${rupiah(total)} per bulan` : 'Biaya bulanan belum ada nominalnya', skema ? `dokter dibayar ${SKEMA_TEKS[skema]}` : null].filter(Boolean).join(', ');
  }
  const semua = bahanDipilih(jawaban, ada).flatMap((k) => k.bahan);
  return `${semua.length} bahan, ${semua.filter((x) => (x.stok ?? null) !== null).length} sudah dihitung`;
}

/* ───────────── Perlu diperiksa ───────────── */

/** Hal yang masih bawaan, kosong, atau dilewati. `ke` = layar untuk melengkapinya, `halaman` = tempatnya di aplikasi. */
export function perluDiperiksa(jawaban, status = {}, ada = {}) {
  const daftar = [];
  const tambah = (id, judul, ket, ke, halaman) => daftar.push({ id, judul, ket, ke, halaman });
  for (const b of BAGIAN) {
    if (status[b.id] !== 'selesai') tambah(`lewat-${b.id}`, `${b.nama} belum diisi`, 'Bagian ini dilewati. Bisa dilanjutkan kapan saja.', layarAwalBagian(b.id));
  }
  const beres = (b) => status[b] === 'selesai';
  if (beres('profil')) {
    if (!jawaban.alamat.trim() && !ada.alamat) tambah('alamat', 'Alamat klinik belum diisi', 'Alamat tampil di kwitansi, resep, dan surat.', 'profil.alamat', PENGATURAN);
    if (!jawaban.pasien) tambah('pasien', 'Perkiraan pasien per hari belum diisi', 'Dipakai untuk membagi biaya bulanan ke tiap tindakan.', 'profil.pasien', BIAYA);
  }
  if (beres('layanan')) {
    const contoh = tindakanDipilih(jawaban, ada).filter((t) => t.hargaContoh).length;
    if (contoh) tambah('harga-contoh', `${contoh} harga tindakan masih contoh`, 'Cocokkan dengan harga klinik Anda sebelum kasir dipakai.', 'layanan.harga', TARIF);
  }
  if (beres('keuangan')) {
    const { baris, kosong } = ringkasBiaya(jawaban);
    if (!baris.length) tambah('biaya-kosong', 'Biaya bulanan belum diisi', 'Tanpa biaya bulanan, untung per tindakan terlihat lebih besar dari sebenarnya.', 'keuangan.biaya', BIAYA);
    else if (kosong.length) tambah('biaya-nominal', `${kosong.map((k) => k.nama).join(', ')} belum ada nominalnya`, 'Biaya yang kosong belum ikut dihitung.', 'keuangan.biaya', BIAYA);
    for (const p of stafDitanya(jawaban)) {
      const isian = jawaban.gaji[p];
      if (p !== 'dokter' && isian.ada === 'tidak') continue;
      if (!aturanGaji(p, isian)?.lengkap) tambah(`gaji-${p}`, `Gaji ${p} belum lengkap`, 'Selama kosong, gaji peran ini belum bisa dihitung.', `keuangan.${p}`, GAJI);
    }
  }
  if (beres('stok')) {
    const semua = bahanDipilih(jawaban, ada).flatMap((k) => k.bahan);
    const tanpaStok = semua.filter((x) => (x.stok ?? null) === null).length;
    const tanpaHarga = semua.filter((x) => (x.harga ?? null) === null).length;
    if (tanpaStok) tambah('stok-kosong', `${tanpaStok} bahan belum dihitung jumlahnya`, 'Hitung di rak, lalu isi lewat Gudang, Stok Opname.', 'stok.jumlah', '/admin/costing?tab=gudang&sub=opname');
    if (tanpaHarga) tambah('harga-beli', `${tanpaHarga} bahan belum ada harga belinya`, 'Selama kosong, modal dan laba per tindakan belum lengkap.', 'stok.jumlah', GUDANG);
    if (semua.length) tambah('takaran', 'Takaran bahan masih bawaan', 'Cocokkan dengan kebiasaan di klinik Anda.', 'stok.takaran', RESEP);
  }
  return daftar;
}

/** Yang selalu diisi klinik sendiri; Eira tidak pernah mengisinya. */
export const TUGAS_SENDIRI = [
  { id: 'satusehat', judul: 'Sambungkan SATUSEHAT', ket: 'Kunci dari Kemenkes, NIK dan STR dokter', halaman: '/admin/pengaturan?tab=satusehat' },
  { id: 'qris', judul: 'Pasang QRIS dan rekening', ket: 'Supaya pasien bisa bayar tanpa tunai', halaman: '/admin/pengaturan?tab=payments' },
];
