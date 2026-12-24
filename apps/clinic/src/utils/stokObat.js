import { stokBelumDihitung } from './stokBahan';

/** Sisa stok obat klinik; null untuk resep luar atau stok yang tidak diketahui. */
export const sisaStokObat = (obat) => {
  const n = obat?.stok_saat_ini;
  return !obat?.id || stokBelumDihitung(obat) || n === null || n === undefined || Number.isNaN(Number(n)) ? null : Number(n);
};
const satuanObat = (obat) => obat?.satuan || obat?.satuan_dasar || '';

export const teksStokObat = (obat) => {
  const sisa = sisaStokObat(obat);
  return sisa === null ? '' : `Stok ${sisa.toLocaleString('id-ID')} ${satuanObat(obat)}`.trim();
};

/** Peringatan bila jumlah (ditambah obat yang sama di daftar) melebihi stok; null bila cukup. */
export function cekStokObat(obat, jumlah, daftar = []) {
  const sisa = sisaStokObat(obat);
  if (sisa === null) return null;
  const total = Number(jumlah || 0) + daftar
    .filter((p) => (p.master_bahan_id || p.obat_id) === obat.id && p.status !== 'diberikan')
    .reduce((s, p) => s + Number(p.qty || 0), 0);
  if (total <= sisa) return null;
  return sisa <= 0
    ? `Stok ${obat.nama_obat} habis.`
    : `Jumlah ${total.toLocaleString('id-ID')} melebihi stok ${obat.nama_obat} (sisa ${sisa.toLocaleString('id-ID')} ${satuanObat(obat)}).`.replace(/ \)/, ')');
}
