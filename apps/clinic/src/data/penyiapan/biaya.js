/**
 * Pos biaya bulanan untuk penyiapan klinik. Kategori sama dengan Biaya & Modal → Biaya Operasional.
 * Gaji sengaja TIDAK ada di sini: gaji dihitung lewat Penggajian & Fee, jadi bila ikut dimasukkan ke biaya bulanan
 * nilainya terhitung dua kali. Tidak ada nominal bawaan: kosong berarti belum diisi.
 */
export const POS_BIAYA = [
  { id: 'sewa', nama: 'Sewa tempat', kategori: 'Sewa', ket: 'Boleh per bulan atau per tahun', bolehTahunan: true },
  { id: 'listrik', nama: 'Listrik', kategori: 'Utilitas', ket: 'Rata-rata tagihan sebulan' },
  { id: 'air', nama: 'Air', kategori: 'Utilitas', ket: 'PDAM atau air galon' },
  { id: 'internet', nama: 'Internet dan telepon', kategori: 'Utilitas', ket: 'Termasuk pulsa klinik' },
  { id: 'kebersihan', nama: 'Kebersihan', kategori: 'Kebersihan', ket: 'Termasuk angkut limbah medis' },
  { id: 'pemeliharaan', nama: 'Servis alat', kategori: 'Pemeliharaan', ket: 'Kursi gigi, kompresor, AC', bolehTahunan: true },
  { id: 'pemasaran', nama: 'Promosi', kategori: 'Marketing', ket: 'Iklan, brosur, media sosial' },
  { id: 'asuransi', nama: 'Asuransi', kategori: 'Asuransi', ket: 'Tempat, alat, atau profesi', bolehTahunan: true },
  { id: 'administrasi', nama: 'Administrasi', kategori: 'Administrasi', ket: 'Izin, alat tulis, biaya bank', bolehTahunan: true },
];

/** Kategori untuk biaya yang diketik sendiri. */
export const KATEGORI_BIAYA_LAIN = 'Administrasi';
