import { t, langkah, gambar, hasil, salah, eira, topik, rp, tabel, h3, par, lihat, periksa } from "./komponen.mjs";

export const BAB9 = {
  no: 9, judul: "Keamanan data pasien",
  lead: "Data pasien adalah rahasia. Bab ini berisi kebiasaan dan pengaturan yang membantu menjaganya, tanpa istilah teknis.",
  topik: [
    topik("akun", "9.1", "Akun, email, dan password", "Memastikan hanya Anda yang bisa memakai akun Anda.", [
      h3("Mengganti password"),
      langkah([`Klik nama Anda, buka ${t("Pengaturan")}, lalu ${t("Keamanan")}.`, `Isi password saat ini, lalu password baru dua kali.`, `Klik ${t("Ganti Password")}.`]),
      h3("Mengganti email"),
      langkah([`Klik nama Anda, buka ${t("Profil Saya")}, lalu klik ${t("Ganti email")}.`, `Isi email baru dan password Anda.`, `Klik tautan yang dikirim ke email lama dan ke email baru. Keduanya perlu diklik.`]),
      hasil("Masuk berikutnya memakai email atau password yang baru."),
      salah([["Password dipakai juga untuk akun lain", "Bila akun lain bocor, akun klinik ikut terancam. Pakai password khusus untuk Dentiva."], ["Email baru belum berlaku", "Salah satu tautannya belum diklik. Periksa juga folder spam."]]),
    ]),
    topik("dua-langkah", "9.2", "Verifikasi dua langkah", "Menambah kode dari HP, sehingga password yang bocor saja tidak cukup untuk masuk.", [
      langkah([`Pasang aplikasi autentikator di HP, misalnya Google Authenticator atau Microsoft Authenticator.`, `Di ${t("Profil Saya")}, klik ${t("Aktifkan verifikasi dua langkah")} (B).`, `Pindai kode QR dengan aplikasi itu.`, `Masukkan 6 angka yang muncul, lalu simpan.`]),
      gambar("k-akun", "Bagian Akun dan keamanan: email masuk, verifikasi dua langkah, dan perangkat yang sedang masuk.", "Akun & keamanan di Profil Saya", ["Mengganti email.", "Menyalakan verifikasi dua langkah.", "Perangkat yang sedang Anda pakai.", "Mengeluarkan perangkat lain."]),
      hasil("Setelah mengisi password, aplikasi meminta 6 angka dari HP Anda."),
      salah([["Kode selalu salah", "Jam di HP tidak tepat. Nyalakan pengaturan waktu otomatis, lalu pakai kode terbaru."], ["HP hilang atau diganti", `Minta manajer mengatur ulang lewat ${lihat("pengguna", "Pengguna & Akses")}. Bila Anda satu-satunya manajer, hubungi ${lihat("bantuan", "bantuan Dentiva")}.`]]),
    ]),
    topik("perangkat", "9.3", "Perangkat yang sedang masuk", "Mengeluarkan akun dari komputer yang lupa ditutup.", [
      langkah([`Di ${t("Profil Saya")}, lihat ${t("Perangkat yang sedang masuk")}.`, `Bila ada yang tidak Anda kenali, klik ${t("Keluar dari perangkat lain")}, lalu ${t("Ya, Keluarkan")}.`, `Setelah itu, ganti password Anda.`]),
      hasil("Hanya perangkat yang sedang Anda pakai yang tersisa di daftar."),
      salah([["Hanya mengeluarkan perangkat, tanpa mengganti password", "Orang yang tahu password lama masih bisa masuk lagi."]]),
    ]),
    topik("izin-pasien", "9.4", "Izin pasien dan permintaan data", "Membedakan empat jenis persetujuan, dan melayani pasien yang meminta datanya.", [
      tabel(["Persetujuan", "Untuk", "Diisi di"], [["General consent", "Pelayanan umum di klinik", lihat("data-pasien", "Detail Pasien")], ["Informed consent", "Satu tindakan tertentu", lihat("consent", "Rekam Medis")], ["Izin WhatsApp", "Menerima pesan dari klinik", lihat("pasien-baru", "Pendaftaran")], ["Persetujuan SATUSEHAT", "Berbagi data ke SATUSEHAT", lihat("syarat", "Detail Pasien")]], "28%"),
      h3("Pasien meminta datanya"),
      langkah([`Pastikan yang meminta adalah pasien sendiri atau walinya.`, `Di Detail Pasien, klik ${t("Export PDF PDP")} untuk membuat berkas datanya.`, `Klik ${t("Catat Permintaan")}, lalu tulis permintaannya.`]),
      hasil("Permintaan pasien tercatat di Detail Pasien."),
      salah([["Satu persetujuan dianggap berlaku untuk semuanya", "Setiap persetujuan punya tujuan sendiri. Pasien boleh setuju untuk satu hal dan menolak yang lain."], ["Memfoto layar rekam medis untuk dikirim ke grup", "Foto itu keluar dari perlindungan aplikasi. Bila perlu merujuk, pakai surat rujukan."]]),
    ]),
    topik("log", "9.5", "Catatan aktivitas dan cadangan", "Mengetahui siapa mengerjakan apa, dan apa yang terjadi bila komputer rusak.", [
      langkah([`Buka ${t("Pengguna & Akses")}, lalu ${t("Log Aktivitas")}.`, `Saring menurut tanggal (A) atau tingkat risiko (B).`, `Perhatikan ${t("Akses Rekam Medis")} (C), yaitu siapa membuka atau mencetak rekam medis dan kapan.`]),
      gambar("k-log", "Log Aktivitas dengan lima catatan contoh, termasuk pembukaan rekam medis.", "Log Aktivitas", ["Rentang tanggal.", "Tingkat risiko, dari LOW sampai CRITICAL.", "Rekam medis yang dibuka, tanpa isinya."]),
      par("Data klinik disimpan di server, bukan di komputer Anda. Dentiva membuat cadangan setiap hari. Bila komputer rusak, masuk saja dari komputer lain."),
      hasil("Setiap pembukaan rekam medis bisa ditelusuri ke nama orangnya."),
      salah([["Akun dipakai bergantian", "Log hanya mencatat pemilik akun. Setiap orang perlu akunnya sendiri."]]),
      periksa("Kebiasaan aman setiap hari", ["Kunci layar komputer saat meninggalkan meja.", "Arahkan layar menjauh dari ruang tunggu.", "Keluar dari akun saat jam kerja selesai.", "Jangan menempel password di meja atau monitor.", "Nonaktifkan akun staf pada hari terakhirnya bekerja."]),
    ]),
  ],
};
