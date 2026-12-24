import { t, langkah, gambar, hasil, salah, eira, topik, rp, tabel, h3, par, lihat, periksa } from "./komponen.mjs";
import { baganSatusehat } from "./bagan.mjs";

export const BAB7 = {
  no: 7, judul: "SATUSEHAT",
  lead: "SATUSEHAT adalah platform data kesehatan nasional dari Kementerian Kesehatan. Bab ini menjelaskan cara menghubungkan klinik dan memantau pengiriman data dari Dentiva.",
  topik: [
    topik("cara-kirim", "7.1", "Cara kerja pengiriman data", "Memahami apa yang berjalan sendiri dan apa yang perlu Anda lakukan.", [
      baganSatusehat,
      tabel(["Yang dikirim", "Diambil dari"], [["Kunjungan", "Pasien, dokter, ruangan, dan waktu kunjungan"], ["Diagnosis", "Kode ICD-10 yang dipilih dokter"], ["Tindakan", "Tindakan yang punya kode ICD-9-CM"], ["Resep", "Obat pada resep dokter"], ["Pemeriksaan gigi", "Odontogram dan skor OHIS"], ["Ringkasan", "Rangkuman kunjungan"]], "30%"),
      hasil("Anda bisa menyebutkan tiga syaratnya: klinik terhubung, data dokter lengkap, dan pasien setuju."),
      salah([["Mengira semua kunjungan otomatis terkirim", "Kunjungan pasien yang belum memberi persetujuan tidak dikirim."], ["Mengira data terkirim saat rekam medis dikunci", "Pengiriman dimulai saat rekam medis disimpan dan kunjungan menjadi Selesai."]]),
    ]),
    topik("hubungkan", "7.2", "Menghubungkan klinik", "Memasukkan nomor organisasi dan ruangan klinik, cukup sekali.", [
      par("Dilakukan manajer. Siapkan Organization ID klinik dari portal SATUSEHAT Platform, pada bagian Kode Akses API. Pendaftaran klinik di portal itu dilakukan sendiri oleh klinik."),
      langkah([`Buka ${t("Pengaturan")}, lalu tab ${t("SATUSEHAT")}.`, `Tempel nomor organisasi di ${t("Organization ID SATUSEHAT")} (A), lalu klik ${t("Simpan & Verifikasi")} (B).`, `Setelah tersimpan, klik ${t("Sinkronkan Organisasi")} (C).`, `Tulis nama ruangan, misalnya “Poli Gigi 1”, lalu klik ${t("Tambah & Sinkronkan")} (D). Ruangan pertama menjadi lokasi bawaan kunjungan.`]),
      gambar("s-kosong", "Tab SATUSEHAT sebelum klinik terhubung. Kolom Organization ID masih kosong.", "Sebelum terhubung", ["Nomor organisasi klinik Anda.", "Menyimpan dan memeriksa ke SATUSEHAT.", "Mencocokkan data organisasi.", "Menambah ruangan praktik."]),
      hasil(`Status Integrasi menjadi ${t("Production")}, dan ruangan bertuliskan ${t("Terhubung")}.`),
      salah([["“Format Organization ID tidak valid”", "Salin ulang seluruh nomornya dari portal, tanpa spasi. Jangan mengetiknya dengan tangan."], ["“Organization ID ini sudah dipakai klinik lain di Dentiva”", `Periksa apakah nomornya benar milik klinik Anda. Bila benar, hubungi ${lihat("bantuan", "bantuan Dentiva")}.`], ["Tersimpan, tetapi verifikasinya gagal", "Bisa karena server SATUSEHAT sedang terganggu. Coba lagi beberapa saat kemudian."]]),
    ]),
    topik("syarat", "7.3", "Melengkapi data dokter dan pasien", "Memastikan kunjungan tidak tertahan karena data kurang.", [
      h3("Dokter"),
      langkah([`Dokter membuka ${t("Profil Dokter")} dan melengkapi NIK, nomor STR, dan masa berlakunya. Lihat ${lihat("profil", "5.14")}.`, "Pastikan STR belum kedaluwarsa."]),
      h3("Pasien"),
      langkah([`Buka ${t("Data Pasien")}, lalu detail pasien. Pastikan identitasnya terisi: NIK, NIK ibu untuk bayi baru lahir, atau paspor.`, `Jelaskan kepada pasien bahwa data kunjungannya akan dibagikan ke SATUSEHAT.`, `Bila pasien setuju, centang ${t("Persetujuan SatuSehat")} (B), lalu klik ${t("Sinkronkan ke SatuSehat")} (C).`]),
      gambar("r-satusehat", "Kotak Integrasi SATUSEHAT di Detail Pasien dengan status Belum Sinkron.", "Persetujuan dan sinkronisasi pasien", ["Keadaan data pasien saat ini.", "Centang hanya setelah pasien setuju.", "Aktif setelah persetujuan dicentang."], { sempit: true }),
      hasil("Status Sinkronisasi pasien berubah, dan tombolnya tidak lagi diperlukan."),
      salah([["Persetujuan dicentang tanpa bertanya", "Ini keputusan pasien. Tanyakan dulu, dan hapus centangnya bila pasien berubah pikiran."], ["“Pasien belum memberikan persetujuan (Consent) aktif”", "Persetujuannya belum dicentang. General consent dan informed consent adalah hal yang berbeda."]]),
    ]),
    topik("pantau", "7.4", "Memantau dan memperbaiki pengiriman", "Memeriksa antrean secara berkala dan menyelesaikan yang gagal.", [
      langkah([`Buka ${t("Pengaturan")}, tab ${t("SATUSEHAT")}, lalu gulir ke ${t("Antrian Pengiriman")}.`, `Lihat jumlah ${t("Menunggu / Dicoba ulang")} (B). Biasanya selesai sendiri.`, `Bila ada ${t("Gagal Permanen")} (C), baca ${t("Pesan Error")} pada daftar di bawahnya, lalu perbaiki datanya.`, `Pada baris itu, geser tabel ke kanan dan klik ${t("Kirim ulang")}. Untuk mengirim tanpa menunggu 5 menit, klik ${t("Jalankan Antrean Sekarang")} (A).`]),
      gambar("s-kirim", "Antrean contoh: empat berhasil, satu dicoba ulang, satu gagal permanen. Nomor dari SATUSEHAT disamarkan.", "Antrean pengiriman (data contoh)", ["Memproses antrean sekarang.", "Akan dicoba lagi otomatis.", "Perlu diperbaiki manajer."]),
      tabel(["Pesan", "Yang diperbaiki"], [["Kelengkapan profil dokter kurang atau tidak valid", "Lengkapi NIK, STR, dan masa berlakunya di Profil Dokter"], ["Pasien belum memberikan persetujuan", "Tanyakan kepada pasien, lalu centang persetujuannya"], ["Prasyarat integrasi SatuSehat klinis belum terpenuhi", "Baca lanjutan pesannya: pasien, dokter, atau ruangan belum tersinkron"], ["HTTP 429, 500, atau 503", "Server sedang sibuk. Tunggu, Dentiva mencoba lagi sendiri"]], "44%"),
      hasil(`Tidak ada lagi ${t("Gagal Permanen")}, dan kedua rasio mendekati 1.00. Rasio itu berarti hampir setiap kunjungan punya diagnosis dan ringkasan.`),
      salah([["Menekan Kirim ulang berkali-kali", "Bila datanya belum diperbaiki, hasilnya tetap gagal. Perbaiki dulu, baru kirim ulang."], ["Rasio di bawah 1.00", "Sebagian kunjungan tidak punya diagnosis, atau masih dalam antrean. Periksa kelengkapan rekam medisnya bersama dokter."]]),
    ]),
  ],
};
