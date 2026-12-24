/**
 * Layanan klinik gigi dan tindakan bawaannya untuk penyiapan klinik baru.
 * - Tindakan yang sudah ada diambil apa adanya dari data/treatmentTemplates.js; di sini hanya ditambah yang belum ada.
 * - Kode ICD-9-CM hanya dari data/icd9cmDental.js. Tindakan tanpa kode yang cocok dibiarkan null (tidak dikarang).
 * - Harga hanya CONTOH. Manajer memeriksa dan mengubahnya sebelum dipakai di kasir.
 */
import { TREATMENT_TEMPLATES } from '../treatmentTemplates';

export const LAYANAN = [
  { id: 'umum', nama: 'Gigi umum', ket: 'Periksa, karang gigi, tambal, cabut, saluran akar, gigi tiruan' },
  { id: 'anak', nama: 'Gigi anak', ket: 'Cabut gigi susu, fluor, pelapis gigi' },
  { id: 'behel', nama: 'Behel', ket: 'Pasang, kontrol, lepas, retainer' },
  { id: 'implan', nama: 'Implan', ket: 'Rencana, pasang implan, mahkota implan' },
  { id: 'estetik', nama: 'Estetik', ket: 'Pemutihan gigi dan veneer' },
  { id: 'bedah', nama: 'Bedah mulut', ket: 'Gigi bungsu, sisa akar, abses' },
];

export const TINDAKAN_TAMBAHAN = [
  { kode_treatment: 'ANK-001', nama_treatment: 'Fluor Topikal (Aplikasi Fluoride)', kategori: 'Perawatan', harga_dasar: 200000, durasi_menit: 20, tier: 'ringan', kode_icd9cm: null },
  { kode_treatment: 'ANK-002', nama_treatment: 'Fissure Sealant (per gigi)', kategori: 'Perawatan', harga_dasar: 150000, durasi_menit: 20, tier: 'ringan', kode_icd9cm: null },
  { kode_treatment: 'ANK-003', nama_treatment: 'Tambal Gigi Sulung (GIC)', kategori: 'Perawatan', harga_dasar: 200000, durasi_menit: 30, tier: 'ringan', kode_icd9cm: '23.2' },
  { kode_treatment: 'PER-002', nama_treatment: 'Kuretase Gusi (per regio)', kategori: 'Perawatan', harga_dasar: 300000, durasi_menit: 30, tier: 'sedang', kode_icd9cm: '24.39' },
  { kode_treatment: 'ORT-001', nama_treatment: 'Pasang Behel Metal (dua rahang)', kategori: 'Ortodonti', harga_dasar: 7000000, durasi_menit: 90, tier: 'berat', kode_icd9cm: '24.7' },
  { kode_treatment: 'ORT-002', nama_treatment: 'Kontrol Behel', kategori: 'Ortodonti', harga_dasar: 200000, durasi_menit: 20, tier: 'ringan', kode_icd9cm: '24.8' },
  { kode_treatment: 'ORT-003', nama_treatment: 'Lepas Behel & Pembersihan', kategori: 'Ortodonti', harga_dasar: 500000, durasi_menit: 45, tier: 'sedang', kode_icd9cm: '24.8' },
  { kode_treatment: 'ORT-004', nama_treatment: 'Retainer (per rahang)', kategori: 'Ortodonti', harga_dasar: 800000, durasi_menit: 30, tier: 'sedang', kode_icd9cm: '24.7' },
  { kode_treatment: 'ORT-005', nama_treatment: 'Pasang Ulang Bracket Lepas (per gigi)', kategori: 'Ortodonti', harga_dasar: 100000, durasi_menit: 15, tier: 'ringan', kode_icd9cm: '24.8' },
  { kode_treatment: 'IMP-001', nama_treatment: 'Konsultasi & Rencana Implan', kategori: 'Pemeriksaan', harga_dasar: 250000, durasi_menit: 30, tier: 'ringan', kode_icd9cm: '89.31' },
  { kode_treatment: 'IMP-002', nama_treatment: 'Pemasangan Implan (per gigi)', kategori: 'Bedah', harga_dasar: 12000000, durasi_menit: 90, tier: 'berat', kode_icd9cm: '23.6' },
  { kode_treatment: 'IMP-003', nama_treatment: 'Mahkota di Atas Implan', kategori: 'Prostodonti', harga_dasar: 5000000, durasi_menit: 60, tier: 'berat', kode_icd9cm: '23.41' },
  { kode_treatment: 'EST-003', nama_treatment: 'Veneer Porselen (per gigi)', kategori: 'Estetik', harga_dasar: 3000000, durasi_menit: 60, tier: 'berat', kode_icd9cm: '23.49' },
];

/** Semua tindakan bawaan (yang lama + tambahan), dicari lewat kode. */
export const TINDAKAN_BAWAAN = [...TREATMENT_TEMPLATES, ...TINDAKAN_TAMBAHAN];
export const TINDAKAN_PER_KODE = Object.fromEntries(TINDAKAN_BAWAAN.map((t) => [t.kode_treatment, t]));

/**
 * Tindakan per layanan. `sering` tampil langsung untuk diperiksa harganya; `lain` ikut ditambahkan tetapi dilipat;
 * `alat` butuh alat khusus sehingga awalnya tidak dicentang.
 */
export const TINDAKAN_LAYANAN = {
  umum: {
    sering: ['PMR-001', 'PRV-001', 'RST-001', 'RST-002', 'EKS-002', 'END-001'],
    lain: ['RST-003', 'RST-004', 'RAD-001', 'END-003', 'PER-001', 'PER-002', 'BDH-003', 'PRS-001', 'PRS-002', 'PRS-003', 'PRS-004'],
    alat: ['RAD-002'],
  },
  anak: { sering: ['EKS-001', 'ANK-001', 'ANK-002', 'ANK-003'], lain: ['END-002'], alat: [] },
  behel: { sering: ['ORT-001', 'ORT-002'], lain: ['ORT-003', 'ORT-004', 'ORT-005'], alat: [] },
  implan: { sering: ['IMP-001', 'IMP-002', 'IMP-003'], lain: [], alat: [] },
  estetik: { sering: ['EST-001', 'EST-002'], lain: ['EST-003'], alat: [] },
  bedah: { sering: ['BDH-002', 'BDH-001'], lain: ['BDH-003', 'BDH-004', 'BDH-005'], alat: [] },
};
