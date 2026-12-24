import { t, langkah, gambar, hasil, salah, eira, topik, rp, tabel, h3, par, lihat, periksa } from "./komponen.mjs";
import { baganPasien } from "./bagan.mjs";

export const BAB1 = {
  no: 1, judul: "Mengenal Dentiva",
  lead: "Mulai dari sini. Bab ini menjelaskan jalan satu pasien di dalam aplikasi, siapa mengerjakan apa, dan cara masuk ke akun Anda.",
  topik: [
    topik("alur-pasien", "1.1", "Perjalanan pasien di Dentiva", "Melihat gambaran besarnya sebelum mempelajari satu per satu.", [
      baganPasien,
      par(`Setiap langkah punya penjelasannya sendiri: ${lihat("pasien-baru", "pendaftaran")}, ${lihat("jadwal-depan", "jadwal")}, ${lihat("rekam-medis", "rekam medis")}, ${lihat("tagihan", "tagihan")}, dan ${lihat("recall-depan", "recall")}.`),
      hasil(`Kunjungan berstatus Selesai, tagihannya Lunas, dan keputusan recall sudah diisi dokter.`),
      salah([["Pasien selesai dirawat, tetapi tidak muncul di kasir", `Rekam medisnya belum disimpan dokter. Kasir baru bisa membuat tagihan setelah kunjungan berstatus Selesai.`], ["Data pasien lama didaftarkan ulang", `Cari dulu namanya. Satu pasien cukup punya satu nomor RM.`]]),
    ]),
    topik("peran", "1.2", "Tiga peran di klinik", "Mengetahui menu apa yang Anda lihat, dan mengapa berbeda dari rekan Anda.", [
      par("Setiap orang masuk dengan akunnya sendiri. Peran akun menentukan menu yang tampil dan data yang boleh dibuka."),
      tabel(["Peran", "Mengerjakan", "Tidak bisa membuka"], [
        ["Resepsionis", "Pendaftaran, jadwal, booking online, antrean, kasir, recall, dan order lab", "Rekam medis dan laporan keuangan klinik"],
        ["Dokter", "Rekam medis, consent, resep, rencana perawatan, order lab, dan recall", "Kasir, laporan, dan data gaji orang lain"],
        ["Manajer", "Staf, tarif, stok, pengeluaran, penggajian, laporan, dan pengaturan klinik", "Data pasien dan isi rekam medis"],
      ], "20%"),
      hasil("Menu di sisi kiri sesuai dengan pekerjaan Anda."),
      salah([["Satu akun dipakai bersama", "Catatan aktivitas menjadi tidak bisa dibedakan. Minta manajer membuatkan akun untuk setiap orang."], ["Muncul “Akses Ditolak”", "Halaman itu bukan untuk peran Anda. Kembali ke Dashboard, atau minta manajer memeriksa peran akun."]]),
    ]),
    topik("masuk", "1.3", "Masuk dan keluar", "Membuka akun Anda dengan aman, di komputer klinik maupun di ponsel.", [
      langkah([`Buka ${t("app.dentiva.id")} di browser, atau buka aplikasi desktop Dentiva.`, `Isi email dan password yang diberikan manajer.`, `Klik ${t("Masuk")} (B). Bila akun memakai verifikasi dua langkah, masukkan 6 angka dari aplikasi di HP Anda.`, `Setelah selesai bekerja, klik nama Anda di kanan atas, lalu ${t("Keluar")}.`]),
      gambar("u-masuk", "Halaman Masuk ke Dentiva dengan isian email dan password.", "Halaman masuk", [`${t("Lupa password?")} mengirim tautan ke email Anda. Isi email dulu.`, `${t("Masuk")}.`, "Aplikasi desktop untuk Windows dan macOS."], { sempit: true }),
      hasil("Dashboard terbuka dan nama Anda tampil di kanan atas."),
      salah([["Lupa password", `Isi email, klik ${t("Lupa password?")}, buka tautan di email, tulis password baru, lalu klik ${t("Simpan & masuk")}. Tautan yang sudah lama tidak berlaku lagi, jadi minta yang baru.`], ["Salah password berkali-kali", `Masuk dikunci sementara, mulai dari 1 menit setelah 5 kali salah. Lihat ${lihat("kendala-masuk", "kendala saat masuk")}.`], ["Lupa keluar di komputer bersama", `Masuk dari perangkat lain, buka ${t("Profil Saya")}, lalu keluarkan ${lihat("perangkat", "perangkat lain")}.`]]),
    ]),
    topik("layar", "1.4", "Mengenal bagian layar", "Menemukan menu, pencarian, dan pemberitahuan di halaman mana pun.", [
      gambar("u-atas", "Dashboard resepsionis dengan menu di kiri, kolom pencarian, lonceng, dan nama pengguna di atas.", "Bagian yang selalu ada", ["Menu utama, sesuai peran Anda.", `Pencarian pasien untuk resepsionis dan dokter. Tekan ${t("Ctrl")} dan ${t("K")} untuk membukanya cepat.`, "Tampilan terang, gelap, dan pilihan warna.", "Lonceng pemberitahuan.", "Profil, tur pengenalan, dan keluar.", "Eira, pemandu Dentiva."], { letak: [[17.6, 49], [52.5, 4.4], [66, 4.4], [81.2, 9.6], [97, 4.4], [92, 92]] }),
      gambar("u-menu", "Menu yang terbuka dari nama pengguna: Profil Saya, Pengaturan, Tur pengenalan, dan Keluar.", "Menu dari nama Anda", [], { sempit: true }),
      h3("Mengirim pesan ke rekan satu klinik"),
      langkah([`Klik lonceng, lalu ${t("Kirim pesan")}.`, `Pilih penerimanya: ${t("Semua")}, ${t("Peran")}, atau ${t("Orang")}.`, `Tulis judul singkat, lalu kirim. Pesan muncul di lonceng penerima.`]),
      hasil("Titik merah di lonceng hilang setelah pemberitahuan dibaca."),
      salah([["Menu tidak tampak di ponsel", "Di ponsel, menu yang sering dipakai ada di bagian bawah layar. Menu lainnya dibuka dari tombol tiga garis di kiri atas."], ["Menulis keluhan atau diagnosis pasien di pesan staf", "Simpan hal medis di rekam medis. Pesan cukup berisi “pasien pukul 10.00 sudah datang”."]]),
      eira(`Baru pertama memakai Dentiva? Klik nama Anda, lalu ${t("Tur pengenalan")}.`),
    ]),
  ],
};
