/**
 * Terjemahan galat database yang umum ke Bahasa Indonesia, dipakai semua notifikasi (M1; F2, F3, F17).
 * Pesan yang tidak dikenal dibiarkan apa adanya.
 */
const KENDALA = [
  [/visits_unique_slot_idx/, 'Dokter sudah punya pasien pada jam itu. Pilih jam lain.'],
  [/kode_bahan/, 'Kode bahan sudah dipakai. Gunakan kode lain.'],
  [/kode_treatment/, 'Kode tindakan sudah dipakai. Gunakan kode lain.'],
  [/no_rm/, 'Nomor RM sudah dipakai. Muat ulang halaman lalu simpan lagi.'],
  [/invoice/, 'Nomor tagihan sudah dipakai. Muat ulang halaman lalu simpan lagi.'],
  [/doctor_schedules/, 'Dokter sudah punya jadwal pada hari dan jam itu.'],
  [/stfr_kategori_unik/, 'Kategori ini sudah punya aturan fee untuk staf tersebut. Ubah aturan yang ada.'],
  [/staff_treatment_fee_rules/, 'Tindakan ini sudah punya aturan fee untuk staf tersebut. Ubah aturan yang ada.'],
  [/email/, 'Email sudah dipakai pengguna lain.'],
];
const POLA = [
  [/duplicate key value violates unique constraint\s*"?([\w-]*)"?/i, (m) => KENDALA.find(([r]) => r.test(m[1] || ''))?.[1] || 'Data yang sama sudah ada. Periksa kode atau namanya.'],
  [/update or delete on table "[^"]*" violates (?:RESTRICT setting of )?foreign key constraint(?: "[^"]*")?(?: on table "[^"]*")?/i, () => 'Data ini masih dipakai di bagian lain, jadi tidak bisa dihapus. Nonaktifkan saja bila tidak dipakai lagi.'],
  [/insert or update on table "[^"]*" violates foreign key constraint(?: "[^"]*")?/i, () => 'Data terkait tidak ditemukan. Muat ulang halaman lalu coba lagi.'],
  [/new row violates row-level security policy(?: "[^"]*")?(?: for table "[^"]*")?|new row for relation "[^"]*" violates row-level security policy|permission denied for (?:table|function|schema|view) \S+/i, () => 'Akun Anda tidak berhak melakukan ini. Minta Manajer memeriksa hak akses akun Anda.'],
  [/null value in column "([^"]*)"(?: of relation "[^"]*")? violates not-null constraint/i, (m) => `Isian "${m[1].replace(/_/g, ' ')}" wajib diisi.`],
  [/new row for relation "[^"]*" violates check constraint(?: "[^"]*")?/i, () => 'Ada isian yang nilainya tidak diperbolehkan. Periksa kembali formulirnya.'],
  [/value too long for type character varying\((\d+)\)/i, (m) => `Isian terlalu panjang (maksimal ${m[1]} huruf).`],
  [/numeric field overflow/i, () => 'Angka terlalu besar.'],
  [/invalid input syntax for type \w+(?: \w+)*(?:: "[^"]*")?/i, () => 'Ada isian dengan format yang salah.'],
  [/JWT expired/i, () => 'Sesi Anda sudah berakhir. Silakan masuk lagi.'],
  [/(?:TypeError: )?(?:Failed to fetch|NetworkError when attempting to fetch resource\.?|Load failed)/i, () => 'Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.'],
];

export function terjemahkanGalat(pesan) {
  if (typeof pesan !== 'string') return pesan;
  for (const [pola, ganti] of POLA) {
    const m = pesan.match(pola);
    if (m) return pesan.replace(pola, () => ganti(m)).replace(/\.\.(?!\.)/g, '.').trim();
  }
  return pesan;
}
