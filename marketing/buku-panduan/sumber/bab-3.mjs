import { t, langkah, gambar, hasil, salah, eira, topik, rp, tabel, h3, par, lihat, periksa } from "./komponen.mjs";

export const BAB3 = {
  no: 3, judul: "Hari pertama buka",
  lead: "Daftar periksa singkat untuk hari pertama memakai Dentiva. Cetak halaman ini, lalu centang satu per satu.",
  topik: [
    topik("cek-manajer", "3.1", "Manajer: sebelum pasien pertama", "Memastikan staf, jadwal, dan tarif sudah ada sebelum klinik dibuka.", [
      periksa("Sehari sebelumnya", [`Profil klinik terisi: nama, alamat, telepon. ${lihat("pengaturan", "Pengaturan")}`, `Setiap staf punya akun sendiri dan sudah mencoba masuk. ${lihat("pengguna", "Pengguna & Akses")}`, `Hari dan jam praktik dokter sudah dibuat. ${lihat("jadwal-dokter", "Jadwal Dokter")}`, `Daftar tindakan dan harganya benar. ${lihat("tarif", "Master Treatment")}`, `Gambar QRIS klinik sudah diunggah, bila klinik menerima QRIS. ${lihat("pengaturan", "Pembayaran & QRIS")}`, `Stok bahan dan obat awal sudah dicatat. ${lihat("stok", "Biaya & Modal")}`]),
      periksa("Bisa menyusul minggu ini", [`Skema gaji dan fee setiap staf. ${lihat("kompensasi", "Kompensasi staf")}`, `Resep bahan untuk tindakan yang sering dikerjakan. ${lihat("hpp", "Resep bahan")}`, `Pengingat WhatsApp untuk pasien. ${lihat("wa-pasien", "Pesan WhatsApp")}`, `Hubungan ke SATUSEHAT. ${lihat("hubungkan", "Bab 7")}`]),
      hasil("Resepsionis bisa memilih dokter dan jam saat mendaftarkan pasien, dan kasir melihat harga tindakan yang benar."),
      salah([["Dokter tidak muncul atau jamnya kosong", `Jadwal praktiknya belum dibuat atau tidak aktif. Periksa ${lihat("jadwal-dokter", "Jadwal Dokter")}.`]]),
    ]),
    topik("cek-resepsionis", "3.2", "Resepsionis: pagi hari", "Menyiapkan meja depan dalam beberapa menit.", [
      periksa("Sebelum pasien pertama", [`Masuk dengan akun sendiri. ${lihat("masuk", "Cara masuk")}`, `Hitung uang di laci, lalu buka kasir. ${lihat("buka-kasir", "Buka kasir")}`, `Periksa jadwal hari ini. ${lihat("jadwal-depan", "Jadwal")}`, `Jawab permintaan booking yang menunggu. ${lihat("booking", "Booking online")}`, `Nyalakan layar antrean di TV, bila dipakai. ${lihat("antrean", "Layar antrean")}`]),
      periksa("Untuk setiap pasien", [`Cari namanya dulu. Bila belum ada, daftarkan. ${lihat("pasien-baru", "Pasien baru")}`, `Minta persetujuan umum bila belum ada. ${lihat("data-pasien", "General consent")}`, `Setelah selesai dirawat, buat tagihan dan terima pembayaran. ${lihat("tagihan", "Tagihan")}`]),
      hasil(`Tombol di Dashboard bertuliskan ${t("Tutup Kasir")}. Artinya kasir sudah dibuka.`),
      salah([["Menerima uang tunai sebelum membuka kasir", "Hitungan laci di akhir hari menjadi tidak cocok. Buka kasir lebih dulu."]]),
    ]),
    topik("cek-dokter", "3.3", "Dokter: sebelum dan sesudah pasien", "Menjaga catatan lengkap tanpa menambah pekerjaan di akhir hari.", [
      periksa("Sebelum praktik", [`Lengkapi profil, termasuk nomor STR dan SIP. ${lihat("profil", "Profil dokter")}`, `Coba formulir lewat ${t("Latihan isi rekam medis")}. ${lihat("rekam-medis", "Rekam medis")}`, `Lihat jadwal hari ini. ${lihat("mulai", "Dashboard dokter")}`]),
      periksa("Untuk setiap pasien", ["Cocokkan nama dan nomor RM.", "Baca alergi dan obat yang sedang diminum.", "Ukur tanda vital dan isi angkanya.", `Selesaikan consent sebelum tindakan yang memerlukannya. ${lihat("consent", "Informed consent")}`, "Pilih diagnosis dan tindakan dari daftar, lalu simpan.", `Putuskan recall, baca ulang, lalu kunci. ${lihat("simpan-kunci", "Simpan dan kunci")}`]),
      hasil("Kunjungan berstatus Selesai dan tagihannya bisa dibuat di meja depan."),
      salah([["Menunda mengisi rekam medis sampai sore", "Kasir tidak bisa menagih selama rekam medis belum disimpan. Isi sebelum pasien keluar ruangan."]]),
    ]),
    topik("cek-tutup", "3.4", "Semua: sebelum pulang", "Menutup hari dengan angka dan catatan yang lengkap.", [
      periksa("Penutupan", [`Resepsionis: tidak ada lagi pasien di ${t("Siap Ditagih")}.`, `Resepsionis: hitung laci, lalu tutup kasir. ${lihat("tutup-kasir", "Tutup kasir")}`, "Dokter: semua rekam medis hari ini sudah disimpan dan dikunci.", `Manajer: periksa selisih kasir, bila ada. ${lihat("shift", "Shift Kasir")}`, "Semua: keluar dari akun di komputer bersama."]),
      hasil(`Shift hari ini tercatat di ${t("Riwayat Shift Ditutup")}, dengan selisih nol atau dengan alasan yang jelas.`),
      salah([["Pulang tanpa menutup kasir", `Tutup shift itu besok pagi sebelum membuka yang baru.`]]),
    ]),
  ],
};
