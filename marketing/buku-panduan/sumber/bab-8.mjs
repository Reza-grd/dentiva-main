import { t, langkah, gambar, hasil, salah, eira, topik, rp, tabel, h3, par, lihat, periksa } from "./komponen.mjs";

export const BAB8 = {
  no: 8, judul: "Eira dan WhatsApp",
  lead: "Eira adalah asisten di dalam Dentiva. Bab ini menjelaskan apa yang bisa ditanyakan, apa yang tidak bisa, dan cara mengirim pesan WhatsApp kepada pasien.",
  topik: [
    topik("eira-apa", "8.1", "Yang bisa dilakukan Eira", "Mengetahui batas Eira sesuai peran dan paket klinik.", [
      tabel(["Untuk siapa", "Bisa", "Tidak bisa"], [
        ["Semua orang, semua paket", "Menunjukkan menu, mengajarkan langkah, dan menjelaskan istilah", "Menjawab pertanyaan bebas"],
        ["Dokter dan resepsionis, paket Pro atau Enterprise", "Menjawab pertanyaan bebas tentang cara memakai aplikasi, paling banyak 30 per orang per hari", "Membuka rekam medis atau data pribadi pasien"],
        ["Manajer, paket Pro atau Enterprise", "Membaca angka ringkasan klinik dan menyiapkan usulan perubahan", "Mengubah data tanpa persetujuan Anda, atau membuka identitas dan rekam medis pasien"],
      ], "27%"),
      par("Jatah pertanyaan dihitung untuk seluruh klinik setiap bulan: 300 pada paket Pro dan 1.000 pada paket Enterprise. Paket Starter tidak mencakup Asisten AI, tetapi pemandu Eira tetap ada."),
      hasil("Anda tahu kapan bertanya ke Eira, dan kapan membuka menunya langsung."),
      salah([["Menulis nama atau keluhan pasien di percakapan", "Eira menolak pertanyaan yang memuat data pasien. Buka datanya langsung di menu."], ["Meminta diagnosis atau dosis", "Eira membantu memakai aplikasi. Keputusan perawatan tetap pada dokter."]]),
    ]),
    topik("eira-manajer", "8.2", "Asisten AI untuk manajer", "Bertanya tentang keuangan klinik dan menyetujui usulan Eira.", [
      langkah([`Buka menu ${t("Asisten AI")}.`, `Pilih contoh pertanyaan, atau tulis sendiri dengan bahasa sehari-hari. Misalnya “Berapa pendapatan bulan ini dibanding bulan lalu?”`, `Bila Eira diminta mencatat sesuatu, muncul kartu usulan. Periksa kategori, tanggal, dan jumlahnya.`, `Klik ${t("Setujui")} (B) atau ${t("Tolak")} (C).`]),
      gambar("e-usulan", "Eira menyiapkan usulan catatan listrik Rp 1.250.000 dengan tombol Setujui dan Tolak.", "Kartu usulan Eira", ["Tingkat risiko perubahan.", "Data baru berubah setelah ini diklik.", "Usulan dibatalkan."]),
      hasil(`Setelah disetujui, catatan muncul di menu tujuannya, misalnya ${t("Pengeluaran")}.`),
      salah([["Menyetujui tanpa membaca", "Eira bisa salah memahami. Cocokkan jumlah dan tanggalnya sebelum menyetujui."], ["“Tersedia di paket Pro dan Enterprise”", `Paket klinik belum mencakup Asisten AI. Lihat ${t("Pengaturan")}, lalu ${t("Langganan")}.`], ["Jatah bulan ini habis", "Jatah baru tersedia bulan berikutnya. Pemandu menu dan istilah tetap bisa dipakai."]]),
    ]),
    topik("eira-staf", "8.3", "Eira untuk dokter dan resepsionis", "Menemukan langkah tanpa meninggalkan pekerjaan.", [
      langkah([`Klik gambar Eira di kanan bawah layar.`, `Tulis yang ingin dilakukan, misalnya “Bagaimana cara membuat tagihan?” atau “apa itu recall?”.`, `Klik tombol yang ditawarkan Eira untuk langsung membuka halamannya.`]),
      gambar("e-staf", "Percakapan Eira dengan resepsionis tentang cara membuat tagihan, lengkap dengan tombol Buka Pembayaran.", "Eira menjawab dan menawarkan halamannya", [], { sempit: true }),
      hasil("Halaman yang tepat terbuka."),
      salah([["Eira tidak paham pertanyaannya", "Tulis lebih pendek dan sebut nama menunya. Contoh: “cara tutup kasir”."], ["Bertanya “apa alergi pasien Siti?”", `Eira tidak membuka data pasien untuk siapa pun. Dokter melihatnya di ${lihat("rekam-medis", "rekam medis")}.`]]),
    ]),
    topik("wa-pasien", "8.4", "Pesan WhatsApp untuk pasien", "Mengirim pengingat jadwal, bukti bayar, dan petunjuk setelah tindakan.", [
      par("Pesan otomatis memerlukan dua hal: paket yang mencakup pengingat WhatsApp (Pro atau Enterprise), dan izin pasien yang dicentang saat pendaftaran."),
      langkah([`Buka ${t("Pengaturan")}, lalu ${t("Pengaturan WhatsApp")}.`, `Isi kode klinik, 3 sampai 5 huruf, lalu klik ${t("Simpan kode")}. Kode ini mengawali setiap pesan supaya pasien tahu pengirimnya.`, `Nyalakan pesan yang diinginkan, lalu klik ${t("Simpan Perubahan")}.`]),
      gambar("e-wa", "Pengaturan WhatsApp: kode klinik KGSS dan empat pilihan pesan otomatis.", "Pilihan pesan otomatis"),
      tabel(["Pesan", "Dikirim"], [["WA Konfirmasi Pembayaran (Lunas)", "Setelah kasir menyimpan pembayaran lunas"], ["WA Edukasi Pasca Tindakan & Obat", "Sesaat setelah bukti bayar"], ["Pengingat Janji Temu H-1 Hari", "Sehari sebelum jadwal, antara pukul 08.00 dan 20.00 WIB"], ["Pengingat Janji Temu H-1 Jam", "Satu jam sebelum jadwal"]], "44%"),
      h3("Mengubah isi pengingat"),
      langkah([`Gulir ke ${t("Isi Pesan Pengingat")}. Tulis kalimat Anda, atau kosongkan untuk memakai kalimat bawaan.`, `Pakai kode seperti ${t("{nama}")} dan ${t("{jam}")}. Dentiva menggantinya dengan data pasien.`, `Periksa ${t("Pratinjau")}, lalu simpan.`]),
      gambar("e-wa-isi", "Kolom isi pengingat H-1 hari dengan daftar kode dan pratinjau.", "Isi pengingat dan kodenya"),
      par("Bila klinik memakai WhatsApp resmi dari Meta, pengingat memakai kalimat yang sudah disetujui Meta. Kalimat di kolom ini tidak dipakai."),
      hasil("Pasien yang memberi izin menerima pesan yang diawali kode klinik."),
      salah([["Pasien tidak menerima pesan", "Periksa tiga hal: izinnya dicentang, nomornya benar, dan pilihan pesannya menyala."], ["Kode tampil apa adanya di pesan", "Kodenya salah tulis. Salin dari daftar kode di atas kolom."]]),
    ]),
    topik("wa-recall", "8.5", "Recall otomatis lewat WhatsApp", "Menanyakan kesediaan pasien untuk kontrol tanpa menelepon satu per satu.", [
      langkah([`Buka ${t("Pengaturan")}, lalu ${t("SOP Recall")}.`, `Belum punya aturan jarak kontrol? Klik ${t("Isi SOP bawaan")}, lalu tinjau angkanya bersama dokter.`, `Nyalakan ${t("Pesan recall otomatis lewat WhatsApp")}.`]),
      gambar("e-recall", "Pengaturan pesan recall otomatis beserta contoh pesan dan pilihan jawaban 1, 2, 3.", "Contoh pesan recall"),
      par("Pesan dikirim tujuh hari sebelum tanggal kontrol, Senin sampai Sabtu pukul 09.00–16.00 WIB. Bila belum dijawab, pesan diulang sekali setelah dua hari."),
      tabel(["Balasan pasien", "Yang terjadi"], [["1, bisa datang", "Resepsionis mendapat pemberitahuan untuk menetapkan jamnya"], ["2, ganti jadwal", "Resepsionis menghubungi pasien untuk mencari waktu lain"], ["3, tidak perlu", "Recall ditutup. Recall wajib tidak ditutup, tetapi diteruskan ke resepsionis dan dokter"]], "30%"),
      hasil(`Jawaban pasien tampil di menu ${t("Recall Pasien")}.`),
      salah([["Pasien menjawab bisa, tetapi tidak ada jadwal", `Jawaban belum membuat jadwal. Resepsionis tetap perlu ${lihat("pasien-lama", "menjadwalkannya")}.`]]),
    ]),
    topik("eira-wa", "8.6", "Bertanya ke Eira lewat WhatsApp", "Melihat angka klinik dari WhatsApp, khusus manajer.", [
      langkah([`Klik nama Anda, buka ${t("Profil Saya")}, lalu cari ${t("WhatsApp untuk Eira")}.`, `Klik ${t("Buat kode tautan")}. Kode berlaku 10 menit dan hanya sekali pakai.`, `Klik ${t("Buka WhatsApp")}, lalu kirim pesan yang sudah tersedia. Halaman berubah sendiri setelah nomor tertaut.`]),
      gambar("e-tautan", "Kotak WhatsApp untuk Eira dengan tombol Buat kode tautan.", "Menautkan nomor WhatsApp"),
      tabel(["Kirim", "Untuk"], [["BANTUAN", "Melihat contoh yang bisa ditanyakan"], ["KLINIK", "Memilih klinik, bila Anda mengurus lebih dari satu"], ["PUTUSKAN", "Melepas nomor WhatsApp dari akun"]], "24%"),
      hasil(`Tertulis ${t("Ditautkan")} beserta nomornya. Usulan berisiko tetap disetujui di aplikasi, bukan di WhatsApp.`),
      salah([["Mengirim kode kepada orang lain", "Siapa pun yang memakainya bisa bertanya tentang angka klinik. Jangan dibagikan."], ["HP hilang", `Klik ${t("Lepas")} di halaman yang sama dari komputer.`]]),
    ]),
  ],
};
