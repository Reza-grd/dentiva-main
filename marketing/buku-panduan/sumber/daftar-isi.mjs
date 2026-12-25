export const DAFTAR = [
  [1, "Mengenal Dentiva", "Alur pasien dari datang sampai pulang, peran, dan cara masuk", "Semua"],
  [2, "Menyiapkan klinik", "Profil, jam buka, harga, gaji, dan stok awal bersama Eira", "Manajer"],
  [3, "Hari pertama buka", "Daftar periksa untuk hari pertama", "Semua"],
  [4, "Panduan resepsionis", "Pendaftaran, jadwal, booking, antrean, kasir, dan tutup shift", "Resepsionis"],
  [5, "Panduan dokter", "Rekam medis, odontogram, consent, resep, order lab, recall, dan fee", "Dokter"],
  [6, "Panduan manajer", "Tim, tarif, stok dan modal, pengeluaran, penggajian, laporan, dan audit", "Manajer"],
  [7, "SATUSEHAT", "Menghubungkan klinik dan memeriksa pengiriman data", "Manajer, dokter"],
  [8, "Eira dan WhatsApp", "Bertanya kepada Eira dan mengirim pesan ke pasien", "Semua"],
  [9, "Keamanan data pasien", "Kebiasaan aman saat memakai aplikasi", "Semua"],
  [10, "Bila ada kendala", "Masalah yang umum dan cara mengatasinya", "Semua"],
  ["L", "Lampiran", "Istilah, singkatan, dan kartu ringkas tiap peran", "Semua"],
];
/** Tiga pintu masuk di halaman pembuka. topik = id topik yang paling sering dicari peran itu, atau [id, tulisan tautan]. */
export const PERAN = [
  { nama: "Resepsionis", ikon: "<circle cx='12' cy='7.5' r='4'/><path d='M4.5 20.5c.6-4 3.6-6 7.5-6s6.9 2 7.5 6'/>", bab: 4, ket: "Mendaftarkan pasien, mengatur jadwal, dan menerima pembayaran.", topik: ["pasien-baru", "jadwal-depan", "tagihan", "tutup-kasir"] },
  { nama: "Dokter", ikon: "<path d='M12 5.2C10.4 4 8.7 3.3 7.1 3.5 4.7 3.8 3.5 5.9 3.6 8.5c.1 2.7 1.2 4 1.7 6.5.5 2.3.5 5.7 2.3 5.9 2 .2 1.7-5.9 4.4-5.9s2.4 6.1 4.4 5.9c1.8-.2 1.8-3.6 2.3-5.9.5-2.5 1.6-3.8 1.7-6.5.1-2.6-1.1-4.7-3.5-5-1.6-.2-3.3.5-4.9 1.7z'/>", bab: 5, ket: "Mengisi rekam medis, meminta persetujuan, dan menulis resep.", topik: ["rekam-medis", "odontogram", "consent", "resep"] },
  { nama: "Manajer", ikon: "<path d='M5 20v-5M10 20v-8M15 20v-11M20 20V4'/>", bab: 6, ket: "Menyiapkan klinik, mengatur tim, dan membaca laporan.", topik: [["sebelum-siap", "Menyiapkan klinik baru"], "pengguna", "stok", "laporan"] },
];
