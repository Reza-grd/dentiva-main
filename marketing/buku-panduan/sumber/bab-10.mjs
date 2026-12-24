import { t, langkah, gambar, hasil, salah, eira, topik, rp, tabel, h3, par, lihat, periksa } from "./komponen.mjs";

const pesan = (a) => tabel(["Pesan di layar", "Yang perlu dilakukan"], a, "46%");
export const BAB10 = {
  no: 10, judul: "Bila ada kendala",
  lead: "Cari kalimat yang muncul di layar Anda, lalu ikuti langkahnya. Kebanyakan kendala bisa selesai dalam satu atau dua menit.",
  topik: [
    topik("kendala-masuk", "10.1", "Tidak bisa masuk", "Membuka kembali akun Anda.", [
      gambar("u-masuk-galat", "Halaman masuk dengan pesan merah Email atau password salah.", "Contoh pesan di halaman masuk", [], { sempit: true }),
      pesan([
        ["Email atau password salah.", "Periksa huruf besar dan kecil, lalu coba lagi. Bila lupa, klik Lupa password?"],
        ["Terlalu banyak percobaan masuk. Coba lagi dalam … menit.", "Tunggu sesuai angkanya. Kuncinya 1 menit setelah 5 kali salah, lalu makin lama. Mengganti password lewat Lupa password? juga membuka kunci."],
        ["Verifikasi keamanan gagal. Muat ulang halaman lalu coba lagi.", "Muat ulang halaman. Bila tetap gagal, coba browser lain."],
        ["Tidak dapat terhubung ke server. Periksa koneksi Anda.", `Periksa internet. Lihat ${lihat("kendala-internet", "10.2")}.`],
        ["Tautan tidak valid atau kedaluwarsa", "Minta tautan baru lewat Lupa password?, lalu buka email yang paling baru."],
        ["Akun Anda tidak aktif. Hubungi admin klinik.", "Minta manajer mengaktifkannya di Pengguna & Akses."],
        ["Pendaftaran sedang diverifikasi", "Klinik baru diperiksa dulu, 1 sampai 24 jam kerja."],
      ]),
      hasil("Dashboard terbuka seperti biasa."),
      salah([["Terus mencoba password yang sama", "Setiap kesalahan memperpanjang waktu tunggu. Setelah tiga kali, pakai Lupa password?"]]),
    ]),
    topik("kendala-internet", "10.2", "Internet putus atau halaman bermasalah", "Menyelamatkan pekerjaan yang sedang diisi.", [
      langkah([`Jangan menutup halaman.`, `Buka situs lain untuk memastikan internetnya hidup.`, `Setelah internet kembali, klik simpan sekali lagi.`, `Bila halaman kosong atau muncul ${t("Aplikasi Mengalami Kendala")}, klik ${t("Muat Ulang Halaman")}.`, `Bila sedang mengisi rekam medis, buka pasien yang sama di perangkat itu. Klik ${t("Pulihkan Draf")} bila ditawarkan.`]),
      hasil("Data yang baru disimpan tetap ada setelah halaman dimuat ulang."),
      salah([["Menekan simpan berkali-kali saat internet lambat", "Tunggu tulisan berhasil atau pesan kesalahan sebelum menekan lagi."], ["Tidak yakin datanya sudah tersimpan", "Muat ulang halaman, lalu periksa. Jangan langsung mengisi ulang."]]),
    ]),
    topik("pesan-simpan", "10.3", "Pesan saat menyimpan", "Memahami pesan yang muncul ketika data ditolak.", [
      h3("Jadwal dan pasien"),
      pesan([["Dokter sudah punya pasien pada jam itu. Pilih jam lain.", "Lihat jam yang masih hijau di menu Jadwal."], ["Dokter sudah punya jadwal pada hari dan jam itu.", "Ubah jadwal praktik yang sudah ada, bukan membuat yang baru."], ["Nomor RM sudah dipakai. Muat ulang halaman lalu simpan lagi.", "Muat ulang, lalu cek dulu apakah pasiennya sudah terdaftar."], ["Pasien sudah terdaftar?", "Kembali, lalu cari pasien lamanya."]]),
      h3("Tarif, bahan, dan fee"),
      pesan([["Kode bahan sudah dipakai. Gunakan kode lain.", "Bahannya mungkin sudah ada. Cari dulu di Daftar Bahan."], ["Kode tindakan sudah dipakai. Gunakan kode lain.", "Cari kodenya di Master Treatment."], ["Kategori ini sudah punya aturan fee untuk staf tersebut. Ubah aturan yang ada.", "Buka Override pada staf itu, lalu ubah aturannya."], ["Tindakan ini sudah punya aturan fee untuk staf tersebut. Ubah aturan yang ada.", "Sama seperti di atas."], ["Data ini masih dipakai di bagian lain, jadi tidak bisa dihapus.", "Nonaktifkan saja bila tidak dipakai lagi."]]),
      h3("Isian dan akun"),
      pesan([["Isian “…” wajib diisi.", "Lengkapi kolom yang disebut."], ["Ada isian yang nilainya tidak diperbolehkan.", "Periksa angka minus, tanggal, dan pilihan yang kosong."], ["Ada isian dengan format yang salah.", "Periksa email, tanggal, dan angka."], ["Isian terlalu panjang", "Persingkat sampai batas yang tertulis."], ["Angka terlalu besar.", "Periksa jumlah nolnya."], ["Email sudah dipakai pengguna lain.", "Pakai email lain, atau cari akun lamanya di Pengguna & Akses."], ["Data yang sama sudah ada. Periksa kode atau namanya.", "Cari datanya dulu. Mungkin sudah pernah dibuat."], ["Data terkait tidak ditemukan. Muat ulang halaman lalu coba lagi.", "Data itu baru saja diubah atau dihapus rekan Anda."], ["Akun Anda tidak berhak melakukan ini.", "Minta manajer memeriksa peran akun Anda."], ["Sesi Anda sudah berakhir. Silakan masuk lagi.", "Masuk lagi, lalu ulangi langkah terakhir."]]),
      hasil("Pesan hilang dan data tersimpan."),
      salah([["Menutup pesan tanpa membacanya", "Pesannya menyebutkan apa yang perlu diperbaiki. Bila tidak jelas, foto layarnya tanpa data pasien."]]),
    ]),
    topik("kendala-kasir", "10.4", "Kendala di kasir", "Menyelesaikan pembayaran tanpa membuat tagihan ganda.", [
      pesan([["Tagihan belum muncul di Siap Ditagih", "Minta dokter menyimpan rekam medis. Setelah itu klik muat ulang."], ["Kunjungan ini sudah diselesaikan dokter. Daftar tindakan … tidak dapat diubah di kasir.", "Ini bukan kesalahan. Bila tindakannya keliru, minta dokter memperbaikinya."], ["Pembayaran lunas harus mencukupi total tagihan", "Jumlah uangnya kurang. Perbaiki, atau pilih Bayar Sebagian."], ["Isi jumlah uang yang diterima untuk pembayaran sebagian", "Kolom Uang Diterima masih nol."], ["Uang yang diterima sudah menutup seluruh tagihan. Ubah status menjadi Lunas.", "Ganti statusnya menjadi Lunas."], ["Sudah ada uang yang diterima. Pilih Bayar Sebagian atau Lunas.", "Status Belum lunas hanya untuk uang nol."], ["Pembayaran Telah Dikunci", "Tagihan sudah lunas dan tidak bisa diubah kasir. Beri tahu manajer bila ada yang keliru."]]),
      hasil("Status tagihan sama dengan uang yang benar-benar diterima."),
      salah([["Membuat tagihan kedua karena yang pertama salah", "Buka tagihan yang sudah ada dari Daftar Pembayaran."]]),
    ]),
    topik("bantuan", "10.5", "Menghubungi bantuan", "Mendapat jawaban lebih cepat dengan keterangan yang lengkap.", [
      langkah([`Tanyakan dulu ke Eira, atau cari kata kuncinya di buku ini.`, `Bila belum selesai, tulis email ke <a href="mailto:info@dentiva.id">info@dentiva.id</a>.`, `Sebutkan nama klinik, peran Anda, halaman yang dibuka, kalimat pesan yang muncul, dan jam kejadiannya.`, `Lampirkan foto layar bila perlu. Tutupi nama, NIK, nomor telepon, dan isi rekam medis pasien.`]),
      periksa("Sebelum mengirim", ["Sudah mencoba memuat ulang halaman.", "Sudah mencoba di browser atau perangkat lain.", "Data pasien di foto layar sudah ditutupi.", "Tidak menuliskan password atau kode 6 angka."]),
      hasil("Tim bantuan bisa memahami kendalanya tanpa bertanya ulang."),
      salah([["Memberikan password kepada orang yang mengaku dari Dentiva", "Password dan kode 6 angka hanya untuk Anda. Jangan diberikan kepada siapa pun."]]),
    ]),
  ],
};
