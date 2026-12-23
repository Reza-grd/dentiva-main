// Aturan pakai bawaan per obat (revisi pemilik 23 Des 2026).
// Diatur di Inventori → Master Bahan (kategori Obat); dipakai form resep dokter & form kasir
// agar dosis, aturan minum, dll. langsung terisi saat obat dipilih, dan tetap bisa diubah.

export const SEDIAAN_OPTIONS = ['tablet', 'kapsul', 'sirup', 'salep', 'obat kumur', 'gel', 'lainnya'];
export const RUTE_OPTIONS = ['oral', 'topikal', 'kumur', 'sublingual', 'injeksi', 'lainnya'];
export const UNIT_DOSIS_OPTIONS = ['mg', 'ml', 'tablet', 'tetes', 'oles', 'lainnya'];

// Nilai yang dipakai form resep bila obat belum punya pengaturan bawaan.
export const ATURAN_PAKAI_KOSONG = {
  dosis: '',
  unit_dosis: 'mg',
  sediaan: 'tablet',
  rute: 'oral',
  frekuensi: '',
  aturan_tambahan: '',
  qty: '',
};

export const KOLOM_ATURAN_PAKAI_BAWAAN = [
  'dosis_default',
  'unit_dosis_default',
  'sediaan_default',
  'rute_default',
  'frekuensi_default',
  'aturan_tambahan_default',
  'qty_default',
];

const teks = (v) => (v === null || v === undefined ? '' : String(v).trim());

/** Isian form resep dari pengaturan bawaan obat; kolom kosong memakai nilai standar form. */
export function aturanPakaiBawaan(obat) {
  if (!obat) return { ...ATURAN_PAKAI_KOSONG };
  const qty = Number.parseInt(obat.qty_default, 10);
  return {
    dosis: teks(obat.dosis_default),
    unit_dosis: teks(obat.unit_dosis_default) || ATURAN_PAKAI_KOSONG.unit_dosis,
    sediaan: teks(obat.sediaan_default) || ATURAN_PAKAI_KOSONG.sediaan,
    rute: teks(obat.rute_default) || ATURAN_PAKAI_KOSONG.rute,
    frekuensi: teks(obat.frekuensi_default),
    aturan_tambahan: teks(obat.aturan_tambahan_default),
    qty: Number.isFinite(qty) && qty > 0 ? String(qty) : '',
  };
}

/** Ringkasan singkat untuk daftar pilihan obat, mis. "500 mg · 3×1 · Sesudah makan". */
export function ringkasanAturanPakai(obat) {
  if (!obat) return '';
  const dosis = [teks(obat.dosis_default), teks(obat.dosis_default) ? teks(obat.unit_dosis_default) : '']
    .filter(Boolean)
    .join(' ');
  return [dosis, teks(obat.frekuensi_default), teks(obat.aturan_tambahan_default)].filter(Boolean).join(' · ');
}

/** Payload kolom bawaan untuk master_bahan: '' → NULL, jumlah → bilangan bulat 1–999 atau NULL. */
export function normalisasiAturanPakaiBawaan(form) {
  const hasil = {};
  for (const kolom of KOLOM_ATURAN_PAKAI_BAWAAN) {
    if (kolom === 'qty_default') continue;
    hasil[kolom] = teks(form?.[kolom]) || null;
  }
  const qty = Number.parseInt(form?.qty_default, 10);
  hasil.qty_default = Number.isFinite(qty) && qty >= 1 && qty <= 999 ? qty : null;
  return hasil;
}

/** Pesan galat (nama kolom jelas) bila isian bawaan tidak valid; null bila valid. */
export function validasiAturanPakaiBawaan(form) {
  const qtyMentah = teks(form?.qty_default);
  if (qtyMentah) {
    const qty = Number(qtyMentah);
    if (!Number.isInteger(qty) || qty < 1 || qty > 999) return 'Jumlah bawaan harus bilangan bulat 1–999, atau kosongkan.';
  }
  if (teks(form?.dosis_default).length > 50) return 'Dosis bawaan terlalu panjang (maks. 50 karakter).';
  if (teks(form?.frekuensi_default).length > 50) return 'Aturan minum bawaan terlalu panjang (maks. 50 karakter).';
  if (teks(form?.aturan_tambahan_default).length > 200) return 'Aturan tambahan bawaan terlalu panjang (maks. 200 karakter).';
  return null;
}
