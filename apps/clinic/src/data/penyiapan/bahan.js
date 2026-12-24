/**
 * Daftar bahan umum klinik gigi per kelompok untuk penyiapan klinik baru.
 * - `satuan` = satuan dasar yang dikurangi saat tindakan; `minimal` = batas stok bawaan (boleh diubah).
 * - `layanan` menyaring bahan menurut layanan yang dipilih ('semua' = selalu tampil).
 * - `awal: true` = sudah tercentang saat daftar dibuka.
 * - Harga beli dan jumlah stok TIDAK diisi di sini: kosong berarti belum diisi, bukan 0.
 * - Kode KFA dibiarkan kosong. Kode itu harus dicocokkan klinik lewat Gudang → Daftar Bahan.
 * - Aturan pakai obat diambil dari data/resepGigiBawaan.js (yang sudah dipakai form resep), tidak ditulis ulang.
 */
import { DENTAL_PRESCRIPTION_PRESETS } from '../resepGigiBawaan';
import { normalisasiAturanPakaiBawaan } from '../../utils/aturanPakaiObat';

export const KELOMPOK_BAHAN = [
  { id: 'sekali_pakai', nama: 'Sekali pakai', ket: 'Terpakai di hampir setiap pasien', kategori: 'Consumable' },
  { id: 'tambal', nama: 'Tambal', ket: 'Tambal, pelapis, dan pemutihan gigi', kategori: 'Consumable' },
  { id: 'saluran_akar', nama: 'Saluran akar', ket: 'Perawatan saluran akar', kategori: 'Consumable' },
  { id: 'bedah', nama: 'Bedah', ket: 'Cabut gigi, bius, dan bedah kecil', kategori: 'Consumable' },
  { id: 'cetak', nama: 'Cetak', ket: 'Cetak gigi dan pasang mahkota', kategori: 'Consumable' },
  { id: 'behel', nama: 'Behel', ket: 'Pasang dan kontrol behel', kategori: 'Consumable' },
  { id: 'obat', nama: 'Obat', ket: 'Yang paling sering diresepkan', kategori: 'Obat' },
  { id: 'alat', nama: 'Alat', ket: 'Alat kecil yang perlu diganti berkala', kategori: 'Alat' },
];

const b = (kode, nama, satuan, minimal, kelompok, layanan, awal = true) => ({ kode, nama, satuan, minimal, kelompok, layanan, awal });

const UMUM = [
  b('SKP-001', 'Sarung tangan periksa', 'pasang', 100, 'sekali_pakai', ['semua']),
  b('SKP-002', 'Masker medis', 'lembar', 100, 'sekali_pakai', ['semua']),
  b('SKP-003', 'Alas dada pasien', 'lembar', 100, 'sekali_pakai', ['semua']),
  b('SKP-004', 'Gelas kumur', 'buah', 100, 'sekali_pakai', ['semua']),
  b('SKP-005', 'Saliva ejector', 'buah', 50, 'sekali_pakai', ['semua']),
  b('SKP-006', 'Cotton roll', 'buah', 200, 'sekali_pakai', ['semua']),
  b('SKP-007', 'Kasa steril', 'lembar', 100, 'sekali_pakai', ['semua']),
  b('SKP-008', 'Microbrush', 'buah', 50, 'sekali_pakai', ['umum', 'anak', 'estetik', 'behel']),
  b('SKP-009', 'Alkohol 70%', 'ml', 500, 'sekali_pakai', ['semua']),
  b('SKP-010', 'Kantong sterilisasi', 'lembar', 100, 'sekali_pakai', ['semua']),
  b('SKP-011', 'Cairan disinfektan permukaan', 'ml', 1000, 'sekali_pakai', ['semua'], false),
  b('SKP-012', 'Pasta poles gigi', 'gram', 50, 'sekali_pakai', ['umum', 'anak', 'estetik', 'behel']),
  b('SKP-013', 'Film rontgen periapikal', 'lembar', 25, 'sekali_pakai', ['umum', 'implan'], false),

  b('TMB-001', 'Komposit', 'gram', 8, 'tambal', ['umum', 'estetik']),
  b('TMB-002', 'Komposit cair (flowable)', 'gram', 4, 'tambal', ['umum', 'anak', 'estetik']),
  b('TMB-003', 'Bonding', 'ml', 5, 'tambal', ['umum', 'anak', 'estetik', 'behel']),
  b('TMB-004', 'Etsa', 'ml', 5, 'tambal', ['umum', 'anak', 'estetik', 'behel']),
  b('TMB-005', 'Semen ionomer kaca (GIC)', 'gram', 15, 'tambal', ['umum', 'anak', 'behel']),
  b('TMB-006', 'Pelapis kalsium hidroksida', 'gram', 10, 'tambal', ['umum', 'anak']),
  b('TMB-007', 'Tambalan sementara', 'gram', 30, 'tambal', ['umum', 'anak']),
  b('TMB-008', 'Matriks', 'lembar', 50, 'tambal', ['umum', 'anak', 'estetik']),
  b('TMB-009', 'Kertas artikulasi', 'lembar', 50, 'tambal', ['umum', 'anak', 'estetik']),
  b('TMB-010', 'Fissure sealant', 'ml', 2, 'tambal', ['anak']),
  b('TMB-011', 'Fluor topikal', 'ml', 20, 'tambal', ['anak']),
  b('TMB-012', 'Gel pemutih gigi', 'ml', 6, 'tambal', ['estetik']),
  b('TMB-013', 'Pelindung gusi', 'ml', 3, 'tambal', ['estetik']),

  b('PSA-001', 'Cairan irigasi saluran akar', 'ml', 500, 'saluran_akar', ['umum', 'anak']),
  b('PSA-002', 'Paper point', 'buah', 100, 'saluran_akar', ['umum']),
  b('PSA-003', 'Gutta percha', 'buah', 100, 'saluran_akar', ['umum']),
  b('PSA-004', 'Semen saluran akar (sealer)', 'gram', 10, 'saluran_akar', ['umum']),
  b('PSA-005', 'Jarum K-file', 'buah', 12, 'saluran_akar', ['umum']),
  b('PSA-006', 'Pasta kalsium hidroksida', 'gram', 5, 'saluran_akar', ['umum']),
  b('PSA-007', 'EDTA', 'ml', 10, 'saluran_akar', ['umum'], false),
  b('PSA-008', 'Obat pulpotomi', 'ml', 10, 'saluran_akar', ['anak'], false),

  b('BDM-001', 'Bius lokal', 'ampul', 20, 'bedah', ['umum', 'anak', 'bedah', 'implan']),
  b('BDM-002', 'Bius oles', 'gram', 15, 'bedah', ['umum', 'anak']),
  b('BDM-003', 'Jarum suntik', 'buah', 30, 'bedah', ['umum', 'anak', 'bedah', 'implan']),
  b('BDM-004', 'Povidone iodine', 'ml', 100, 'bedah', ['umum', 'anak', 'bedah', 'implan']),
  b('BDM-005', 'Benang jahit', 'buah', 10, 'bedah', ['umum', 'bedah', 'implan']),
  b('BDM-006', 'Pisau bedah', 'buah', 10, 'bedah', ['bedah', 'implan']),
  b('BDM-007', 'Cairan NaCl 0,9%', 'ml', 1000, 'bedah', ['bedah', 'implan']),
  b('BDM-008', 'Sarung tangan steril', 'pasang', 20, 'bedah', ['bedah', 'implan']),
  b('BDM-009', 'Spons penghenti darah', 'buah', 10, 'bedah', ['umum', 'bedah'], false),
  b('BDM-010', 'Implan gigi', 'buah', 1, 'bedah', ['implan']),
  b('BDM-011', 'Healing abutment', 'buah', 1, 'bedah', ['implan']),
  b('BDM-012', 'Bahan cangkok tulang', 'gram', 1, 'bedah', ['implan'], false),

  b('CTK-001', 'Alginat', 'gram', 450, 'cetak', ['umum', 'behel', 'estetik', 'implan']),
  b('CTK-002', 'Gips', 'gram', 1000, 'cetak', ['umum', 'behel']),
  b('CTK-003', 'Bahan cetak silikon', 'gram', 100, 'cetak', ['umum', 'estetik', 'implan'], false),
  b('CTK-004', 'Semen pasang mahkota', 'gram', 15, 'cetak', ['umum', 'estetik', 'implan']),
  b('CTK-005', 'Malam merah', 'lembar', 10, 'cetak', ['umum', 'behel'], false),

  b('BHL-001', 'Bracket', 'set', 2, 'behel', ['behel']),
  b('BHL-002', 'Kawat busur', 'buah', 10, 'behel', ['behel']),
  b('BHL-003', 'Karet behel (power O)', 'buah', 100, 'behel', ['behel']),
  b('BHL-004', 'Power chain', 'cm', 100, 'behel', ['behel']),
  b('BHL-005', 'Buccal tube', 'buah', 8, 'behel', ['behel']),
  b('BHL-006', 'Lem bracket', 'gram', 5, 'behel', ['behel']),
  b('BHL-007', 'Kawat ligatur', 'buah', 50, 'behel', ['behel'], false),

  b('ALT-001', 'Bur diamond', 'buah', 10, 'alat', ['umum', 'anak', 'estetik', 'implan']),
  b('ALT-002', 'Tip scaler', 'buah', 2, 'alat', ['umum']),
  b('ALT-003', 'Bur poles', 'buah', 10, 'alat', ['umum', 'estetik', 'behel']),
  b('ALT-004', 'Kaca mulut', 'buah', 10, 'alat', ['semua'], false),
  b('ALT-005', 'Sonde', 'buah', 10, 'alat', ['semua'], false),
  b('ALT-006', 'Pinset gigi', 'buah', 10, 'alat', ['semua'], false),
  b('ALT-007', 'Sendok cetak', 'buah', 6, 'alat', ['umum', 'behel', 'estetik', 'implan'], false),
  b('ALT-008', 'Penahan pipi', 'buah', 2, 'alat', ['estetik', 'behel'], false),
];

/** Obat memakai nama dan aturan pakai yang sudah ada di form resep dokter. */
const OBAT = DENTAL_PRESCRIPTION_PRESETS.map((p, i) => ({
  ...b(`OBT-${String(i + 1).padStart(3, '0')}`, p.nama_obat, p.sediaan === 'obat kumur' ? 'botol' : p.sediaan, p.sediaan === 'obat kumur' ? 10 : 100, 'obat', ['semua']),
  aturan: normalisasiAturanPakaiBawaan({
    dosis_default: p.dosis,
    unit_dosis_default: p.unit_dosis,
    sediaan_default: p.sediaan,
    rute_default: p.rute,
    frekuensi_default: p.frekuensi,
    aturan_tambahan_default: p.aturan_tambahan,
    qty_default: p.qty,
  }),
}));

export const BAHAN_BAWAAN = [...UMUM, ...OBAT];
export const BAHAN_PER_KODE = Object.fromEntries(BAHAN_BAWAAN.map((x) => [x.kode, x]));

/** Satuan yang bisa dipilih untuk bahan yang diketik sendiri. */
export const SATUAN_PILIHAN = ['buah', 'lembar', 'pasang', 'gram', 'ml', 'botol', 'tablet', 'ampul', 'set', 'kotak'];
