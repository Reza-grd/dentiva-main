import { t, langkah, gambar, hasil, salah, eira, topik, rp, tabel, h3, par, lihat, periksa } from "./komponen.mjs";

const istilah = (a) => `<dl class="istilah">${a.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
/** Kartu ringkas satu halaman per peran; dicetak juga sebagai PDF tersendiri. */
export const KARTU = [
  { id: "kartu-resepsionis", peran: "Resepsionis", kolom: [
    ["Pagi hari", "ol", ["Hitung laci, lalu Buka Kasir", "Periksa menu Jadwal", "Jawab Booking Online", "Nyalakan Layar Antrean", "Hubungi Recall yang jatuh tempo"]],
    ["Pasien datang", "ol", ["Cari namanya di pencarian atas", "Belum ada: Daftar Pasien, Pasien Baru", "Sudah ada: Daftar Pasien, Pasien Lama", "Tanyakan izin WhatsApp", "Isi General Consent bila belum ada"]],
    ["Pasien selesai", "ol", ["Pembayaran, lalu Siap Ditagih", "Klik Buat Tagihan", "Periksa tindakan, obat, dan total", "Isi metode, uang, dan status", "Simpan, lalu berikan bukti bayar"]],
    ["Sebelum pulang", "cek", ["Siap Ditagih sudah kosong", "QRIS, transfer, dan kartu sudah dicocokkan", "Uang laci sudah dihitung", "Tutup & Kunci Shift", "Keluar dari akun"]],
    ["Membuka menu yang tepat", "menu", [["Data Pasien", "ubah data, general consent, impor Excel"], ["Riwayat Kunjungan", "kunjungan lama dan status bayar"], ["Order Lab Gigi", "pekerjaan lab yang ditunggu"], ["Fee & Slip Gaji", "slip gaji Anda"]]],
    ["Ingat", "ul", ["Tindakan keliru diperbaiki dokter, bukan kasir.", "Simpan QRIS setelah uangnya masuk.", "Tulis selisih kas apa adanya."]],
  ] },
  { id: "kartu-dokter", peran: "Dokter", kolom: [
    ["Sebelum tindakan", "ol", ["Buka pasien dari Jadwal Hari Ini", "Cocokkan nama dan nomor RM", "Baca alergi dan obat rutin", "Ukur dan isi tanda vital", "Selesaikan consent bila diperlukan"]],
    ["Mengisi rekam medis", "ol", ["Keluhan Utama", "Odontogram", "Diagnosis ICD-10, jenis Primer", "Tindakan dari daftar tarif", "Terapi/Tindakan (P)", "Resep, bila perlu"]],
    ["Menutup kunjungan", "ol", ["Simpan Rekam Medis", "Putuskan recall", "Cetak resep", "Buat order lab bila ada", "Baca ulang, lalu Kunci Catatan"]],
    ["Sebelum pulang", "cek", ["Semua rekam medis hari ini tersimpan", "Catatan yang sudah benar dikunci", "Tab Belum ditentukan di Recall kosong", "Order lab baru sudah dikirim", "Keluar dari akun"]],
    ["Membuka menu yang tepat", "menu", [["Riwayat Kunjungan", "kunjungan lama"], ["Order Lab Gigi", "status pekerjaan lab"], ["Audit Klinis 5 RM", "khusus Dokter PJ Medis"], ["Fee & Slip Gaji", "perkiraan fee dan slip"], ["Profil Dokter", "STR dan SIP"]]],
    ["Ingat", "ul", ["Menyimpan membuat kunjungan selesai.", "Tindakan tidak bisa diganti setelah selesai.", "Catatan terkunci dibuka lagi dengan alasan."]],
  ] },
  { id: "kartu-manajer", peran: "Manajer", kolom: [
    ["Setiap hari", "ol", ["Buka Dashboard, lihat pendapatan", "Baca pemberitahuan di lonceng", "Catat pengeluaran hari itu", "Periksa bahan yang menipis", "Periksa selisih Shift Kasir"]],
    ["Setiap minggu", "ol", ["Lihat Piutang (AR)", "Catat stok yang datang", "Periksa SATUSEHAT: Gagal Permanen", "Lihat Log Aktivitas berisiko tinggi"]],
    ["Setiap akhir bulan", "ol", ["Lengkapi semua Pengeluaran", "Lakukan Stok Opname", "Hitung Gaji & Fee, periksa Rincian", "Setujui & Kunci", "Bayar, lalu Catat ke Pengeluaran", "Baca Laba Rugi & KPI"]],
    ["Saat staf berganti", "cek", ["Akun baru dibuat dengan peran yang benar", "Kompensasi staf baru diatur", "Jadwal dokter baru dibuat", "Akun staf yang keluar dinonaktifkan"]],
    ["Membuka menu yang tepat", "menu", [["Master Treatment", "tindakan dan harga"], ["Biaya & Modal", "stok, resep bahan, biaya tetap"], ["Penggajian & Fee", "gaji, fee, bonus, simulator"], ["Pengaturan", "profil klinik, QRIS, WhatsApp, booking"], ["Asisten AI", "tanya angka klinik"]]],
    ["Ingat", "ul", ["Penggajian yang dikunci tidak dihitung ulang.", "Jangan mencatat gaji di dua tempat.", "Akun manajer tidak membuka data pasien."]],
  ] },
];
const isiKolom = (jenis, a) => jenis === "ol" ? `<ol>${a.map((x) => `<li>${x}</li>`).join("")}</ol>` : `<ul class="${jenis === "cek" ? "cek" : jenis === "menu" ? "menu-k" : ""}">${a.map((x) => `<li>${Array.isArray(x) ? `<b>${x[0]}</b><span>${x[1]}</span>` : x}</li>`).join("")}</ul>`;
export const kartu = (k) => `<article class="kartu" id="${k.id}"><header><h3>${k.peran}</h3><p>Kartu ringkas Dentiva</p></header><div class="kk">${k.kolom.map(([j, jenis, a]) => `<section><h4>${j}</h4>${isiKolom(jenis, a)}</section>`).join("")}</div><footer>Pesan yang tidak Anda pahami ada di Bab 10 buku panduan. Bantuan: info@dentiva.id</footer></article>`;

export const LAMPIRAN = {
  no: "L", judul: "Lampiran",
  lead: "Arti istilah dan singkatan yang dipakai di aplikasi, serta kartu ringkas untuk ditempel di meja kerja.",
  topik: [
    topik("istilah", "L.1", "Istilah di aplikasi", "Mencari arti kata yang belum Anda kenal.", [
      istilah([
        ["Booking online", "Halaman tempat pasien meminta jadwal sendiri. Klinik tetap perlu mengonfirmasi."],
        ["Draf", "Tersimpan, tetapi belum disetujui atau dikirim. Masih bisa diubah."],
        ["General consent", "Persetujuan umum pasien untuk dilayani di klinik."],
        ["Harga rata-rata", "Harga bahan yang dihitung dari semua belanja, dibagi jumlah stoknya."],
        ["Informed consent", "Persetujuan pasien untuk satu tindakan, setelah mendapat penjelasan."],
        ["Kartu stok", "Catatan setiap penambahan dan pengurangan bahan."],
        ["Kas awal", "Uang tunai di laci sebelum pembayaran pertama."],
        ["Kunci catatan", "Membuat rekam medis hanya bisa dibaca."],
        ["Laba bersih owner", "Uang yang tersisa setelah bahan, lab, gaji, fee, dan biaya tetap."],
        ["Stok menipis", "Stok bahan sudah di bawah batas minimum."],
        ["Odontogram", "Gambar gigi untuk mencatat keadaan setiap gigi."],
        ["Override", "Aturan fee khusus untuk tindakan atau kategori tertentu."],
        ["Overhead", "Biaya tetap bulanan, seperti sewa, listrik, dan internet."],
        ["Paket perawatan", "Rencana beberapa kunjungan dengan satu harga, bisa dicicil."],
        ["Piutang", "Tagihan yang belum dibayar pasien."],
        ["Recall", "Mengingatkan pasien untuk datang kontrol."],
        ["Resep bahan", "Daftar bahan yang dipakai untuk satu tindakan. Bukan resep obat."],
        ["Shift kasir", "Masa sejak kasir dibuka sampai ditutup."],
        ["Sinkron", "Data di Dentiva dan di layanan lain sudah sama."],
        ["Stok opname", "Menghitung isi lemari dan mencocokkannya dengan aplikasi."],
        ["Termin", "Satu bagian cicilan."],
        ["Tier progresif", "Persentase fee yang naik saat pendapatan melewati batas."],
        ["Try-in", "Mencoba hasil sementara dari lab ke pasien."],
      ]),
    ]),
    topik("singkatan", "L.2", "Singkatan", "Kepanjangan huruf yang sering muncul di layar.", [
      istilah([
        ["AI", "Kecerdasan buatan, teknologi yang dipakai Eira untuk menjawab."],
        ["AR", "Piutang, dari bahasa Inggris accounts receivable."],
        ["HPP", "Harga pokok, yaitu modal untuk satu tindakan."],
        ["ICD-10", "Daftar kode diagnosis yang dipakai secara internasional."],
        ["ICD-9-CM", "Daftar kode tindakan medis."],
        ["KPI", "Indikator, yaitu angka yang dipantau untuk menilai kinerja."],
        ["NIK", "Nomor Induk Kependudukan, 16 angka."],
        ["OHIS", "Skor kebersihan mulut."],
        ["PDP", "Pelindungan data pribadi."],
        ["PJ Medis", "Penanggung jawab medis."],
        ["QRIS", "Kode QR standar untuk pembayaran di Indonesia."],
        ["RM", "Rekam medis. Nomor RM berbeda untuk setiap pasien."],
        ["SIP", "Surat Izin Praktik."],
        ["SOAP", "Susunan catatan: keluhan, pemeriksaan, diagnosis, dan terapi."],
        ["SOP", "Aturan kerja yang disepakati klinik."],
        ["STR", "Surat Tanda Registrasi."],
        ["WIB", "Waktu Indonesia Barat. Jam di laporan memakai waktu ini."],
      ]),
    ]),
    { ...topik("kartu", "L.3", "Kartu ringkas per peran", "Satu halaman untuk ditempel di meja kerja. Setiap kartu juga tersedia sebagai PDF sendiri.", ["<!--UNDUH-->", ...KARTU.map(kartu)]) },
  ],
};
