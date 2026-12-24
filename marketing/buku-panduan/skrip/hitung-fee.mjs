/**
 * Rumus fee dokter — cerminan public.payroll_rincian (basis "uang masuk", mode potong bahan & lab)
 * di supabase/migrations/20261222120000_kv2_penggajian_cash_basis.sql. Dipakai contoh angka di buku dan data layar contoh.
 */
const r = Math.round;
export function feeTindakan({ harga, diskon = 0, dibayar, bahan = 0, lab = 0, persen }) {
  const tagihan = harga - diskon;
  const rasio = Math.min(dibayar / tagihan, 1);
  const net = r(tagihan * rasio), ptBahan = r(bahan * rasio), ptLab = r(lab * rasio);
  const dasar = Math.max(0, net - ptBahan - ptLab);
  return { tagihan, rasio, net, bahan: ptBahan, lab: ptLab, dasar, fee: r((dasar * persen) / 100) };
}
export function feeCicilan({ cicilan, nilaiPaket, labPaket = 0, persen }) {
  const lab = r(labPaket * (cicilan / nilaiPaket));
  const dasar = Math.max(0, cicilan - lab);
  return { net: cicilan, lab, dasar, fee: r((dasar * persen) / 100) };
}
/** Contoh di buku (angka karangan). */
export const CONTOH = {
  persen: 40,
  a: { harga: 550000, diskon: 50000, dibayar: 250000, bahan: 40000 },
  b: { cicilan: 1500000, nilaiPaket: 4500000, labPaket: 900000 },
};
export const HASIL_A = feeTindakan({ ...CONTOH.a, persen: CONTOH.persen });
export const HASIL_B = feeCicilan({ ...CONTOH.b, persen: CONTOH.persen });
if (process.argv[1]?.endsWith("hitung-fee.mjs")) console.log({ HASIL_A, HASIL_B, total: HASIL_A.fee + HASIL_B.fee });
