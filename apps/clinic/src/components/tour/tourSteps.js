/**
 * Isi tur pengenalan Eira per peran: singkat, hanya tempat yang dipakai setiap hari (paling banyak 8 langkah).
 *
 * Bidang setiap langkah:
 *   bab    : nama bagian (dipakai untuk lompat bab & label kecil di kartu)
 *   judul, isi (markdown ringan)
 *   ke     : halaman yang dibuka sebelum langkah tampil (boleh berisi ?query)
 *   target : pemilih CSS elemen yang disorot (menu samping memakai data-tur="<path>")
 *   teks   : alternatif target — elemen pertama (dari `tag`) yang teksnya diawali kalimat ini
 *   naik   : setelah ketemu, naik ke induk terdekat yang cocok dengan pemilih ini
 *   klik   : klik elemen yang disorot dulu (mis. membuka tab di halaman itu)
 *   coba   : pengguna boleh langsung mengisi/klik area yang disorot (tirai tidak menghalangi)
 *   pose   : gerakan Eira; tanya: contoh pertanyaan yang dijawab Eira di langkah itu
 * Bila elemen tidak ditemukan (mis. di ponsel), kartu tampil di tengah tanpa sorotan.
 */
export { TUR_VERSI } from './eiraTourState';

const EIRA = '.denti-widget__launch';
const CARI = '[data-tur="cari"]';

export const PERAN_LABEL = { admin: 'Manajer Klinik', dokter: 'Dokter', resepsionis: 'Resepsionis' };

export const PEMBUKA = {
  admin: 'Saya tunjukkan enam tempat yang paling sering Anda buka. Setelah itu klinik siap dijalankan.',
  dokter: 'Saya tunjukkan antrean Anda, lalu kita coba mengisi rekam medis pada pasien latihan. Isinya **tidak disimpan**.',
  resepsionis: 'Saya tunjukkan alur meja depan: pasien datang, dijadwalkan, lalu membayar.',
};

/* Batas tur: paling banyak 8 langkah per peran, sudah termasuk penutup (LANGKAH_EIRA). Rincian tiap menu ada di
   buku panduan dan di obrolan Eira. Tur manajer tidak mengulang yang sudah diisi saat penyiapan klinik. */
export const MAKS_LANGKAH = 8;

/* ═════════════════════════════ DOKTER ═════════════════════════════ */
const DOKTER = [
  { bab: 'Antrean', judul: 'Pasien Anda hari ini', isi: 'Tekan **Mulai** saat pasien masuk, lalu **Selesai** setelah tindakan. Pasien yang selesai langsung siap dibayar di kasir.', ke: '/dokter', teks: 'Jadwal Hari Ini', tag: 'h2', naik: '.glass-panel, [class*="rounded"]', pose: 'point', tanya: 'Bagaimana memulai pemeriksaan?' },
  { bab: 'Antrean', judul: 'Cari pasien', isi: 'Ketik nama atau nomor rekam medis di bilah atas, dari halaman mana pun. Di ponsel, buka menu **Pasien** di bawah.', target: `${CARI}, nav[aria-label="Navigasi bawah seluler"] a[href="/pasien"]`, pose: 'nod', tanya: 'Bagaimana mencari pasien?' },
  { bab: 'Rekam medis', judul: 'Rekam medis latihan', isi: 'Ini formulir yang sama dengan pasien sungguhan, tetapi **tidak ada yang disimpan**. Aman untuk dicoba.', ke: '/rekam-medis/simulasi', target: '[data-tur="rm-simulasi"]', pose: 'welcome' },
  { bab: 'Rekam medis', judul: 'Tulis keluhan', isi: 'Pakai kata-kata pasien, misalnya *“gigi belakang ngilu saat minum dingin”*. Bagian ini wajib diisi. **Coba ketik sekarang.**', ke: '/rekam-medis/simulasi', teks: 'Keluhan Utama', tag: 'h3', naik: '.glass-panel', coba: true, pose: 'idea' },
  { bab: 'Rekam medis', judul: 'Tandai gigi', isi: '**Klik satu gigi**, lalu pilih keadaannya: karies, tambalan, sisa akar, dan lainnya. Gigi anak juga tersedia.', ke: '/rekam-medis/simulasi', teks: 'Odontogram Anak', tag: 'h3', naik: '.glass-panel', coba: true, pose: 'point', tanya: 'Apa itu odontogram?' },
  { bab: 'Rekam medis', judul: 'Pilih diagnosis dan tindakan', isi: 'Tindakan yang Anda pilih menjadi tagihan di kasir dan mengurangi stok bahan. Anda tidak perlu menulis dua kali.', ke: '/rekam-medis/simulasi', teks: 'Diagnosis & Perawatan', tag: 'h3', naik: '.glass-panel, [class*="rounded"]', coba: true, pose: 'nod' },
  { bab: 'Rekam medis', judul: 'Simpan', isi: 'Dentiva menandai isian wajib yang terlewat. Setelah tersimpan, Anda bisa mencetak resep, surat rujukan, dan persetujuan tindakan. **Coba tekan Simpan.**', ke: '/rekam-medis/simulasi', target: '[data-tur="rm-aksi"]', coba: true, pose: 'thumbsup' },
];

/* ═══════════════════════════ RESEPSIONIS ═══════════════════════════ */
const RESEPSIONIS = [
  { bab: 'Antrean', judul: 'Antrean hari ini', isi: 'Pasien tampil berurutan. Dari barisnya Anda bisa memulai pemeriksaan dan menerima pembayaran.', ke: '/resepsionis', teks: 'Antrean Langsung', tag: 'h3', naik: '.rounded-2xl, [class*="rounded"]', pose: 'point' },
  { bab: 'Pendaftaran', judul: 'Pasien baru', isi: 'Isi data diri, alamat, lalu jadwalnya. Nomor rekam medis dibuat otomatis.', ke: '/pasien/daftar', teks: 'Pasien Baru', tag: 'button', klik: true, pose: 'nod', tanya: 'Ajarkan cara mendaftarkan pasien' },
  { bab: 'Pendaftaran', judul: 'Pasien lama', isi: 'Cari namanya, lalu buat jadwal baru. Datanya tidak perlu diketik ulang.', ke: '/pasien/daftar', teks: 'Pasien Lama', tag: 'button', klik: true, pose: 'point' },
  { bab: 'Janji temu', judul: 'Jadwal kunjungan', isi: 'Pindah tanggal untuk melihat siapa yang akan datang. Janji yang batal juga diubah di sini.', ke: '/resepsionis/jadwal', target: '[aria-label="Pilih tanggal kunjungan"]', pose: 'nod' },
  { bab: 'Janji temu', judul: 'Booking online', isi: 'Permintaan janji dari internet masuk ke sini. Tekan **Konfirmasi** atau **Tolak**, lalu kabari pasien lewat WhatsApp.', ke: '/booking-requests', teks: 'Booking Online', tag: 'h1', naik: 'div', pose: 'idea', tanya: 'Apa itu booking online?' },
  { bab: 'Janji temu', judul: 'Ingatkan pasien kontrol', isi: 'Daftar pasien yang sudah waktunya kembali, lengkap dengan pesan WhatsApp siap kirim.', ke: '/resepsionis/recall', teks: 'Jatuh tempo', tag: '[role="tab"]', naik: '[role="tablist"]', pose: 'point', tanya: 'Apa itu recall?' },
  { bab: 'Kasir', judul: 'Terima pembayaran', isi: 'Tindakan dari dokter sudah menjadi tagihan. Periksa, pilih tunai, transfer, atau QRIS, lalu cetak kwitansinya.', ke: '/resepsionis/pembayaran', target: '[aria-label="Cari nama pasien atau nomor invoice"]', pose: 'money', tanya: 'Ajarkan cara menerima pembayaran QRIS' },
];

/* ═══════════════════════════ MANAJER (ADMIN) ═══════════════════════════ */
const ADMIN = [
  { bab: 'Setiap hari', judul: 'Keadaan klinik hari ini', isi: 'Pasien, kunjungan, dan uang masuk. Angkanya bergerak sendiri begitu dokter dan resepsionis mulai bekerja.', ke: '/admin', teks: 'Total Pasien', tag: 'span', naik: '.grid', pose: 'point' },
  { bab: 'Setiap hari', judul: 'Catat pengeluaran', isi: 'Belanja harian dicatat di sini supaya laba di laporan benar. Biaya bulanan seperti sewa sudah punya tempat sendiri.', ke: '/admin/pengeluaran', teks: 'Tambah', tag: '#main-content button', naik: 'div', pose: 'nod', tanya: 'Ajarkan cara mencatat pengeluaran' },
  { bab: 'Setiap bulan', judul: 'Hitung gaji', isi: 'Pilih bulannya, lalu Dentiva menghitung gaji dan fee setiap orang dari pasien yang sudah membayar. Anda tinggal memeriksa dan menyetujui.', ke: '/admin/penggajian?tab=hitung', teks: 'Hitung & Slip Gaji', tag: 'button,[role="tab"]', pose: 'money' },
  { bab: 'Setiap bulan', judul: 'Laporan', isi: 'Pendapatan, pengeluaran, dan laba bersih per bulan. Bisa disimpan sebagai PDF.', ke: '/admin/laporan', teks: 'Keuangan', tag: '[role="tab"]', klik: true, pose: 'chart', tanya: 'Apa itu margin?' },
  { bab: 'Tim', judul: 'Tambah dokter dan resepsionis', isi: 'Setiap orang masuk dengan akunnya sendiri dan hanya melihat menu tugasnya. Rekam medis hanya bisa dibuka dokter.', ke: '/admin/pengguna', teks: 'Tambah Staf', tag: 'button', naik: 'button', pose: 'idea', tanya: 'Bagaimana cara mengundang staf?' },
  { bab: 'Pengaturan', judul: 'Yang diisi sendiri', isi: 'SATUSEHAT, QRIS, WhatsApp, dan booking online ada di sini. Kuncinya milik klinik, jadi hanya Anda yang mengisinya.', ke: '/admin/pengaturan?tab=satusehat', teks: 'SATUSEHAT', tag: '#main-content button', pose: 'lock', tanya: 'Ajarkan cara memasang QRIS' },
];

export const LANGKAH = { admin: ADMIN, dokter: DOKTER, resepsionis: RESEPSIONIS };

/** Langkah penutup yang sama untuk semua peran: Eira selalu ada di pojok layar. */
export const LANGKAH_EIRA = { bab: 'Penutup', judul: 'Eira selalu di sini', isi: 'Klik saya kapan saja untuk membuka menu, belajar fitur langkah demi langkah, atau bertanya istilah. Ketik **“mulai tur”** bila ingin mengulang perkenalan ini.', target: EIRA, pose: 'welcome', tanya: 'Apa saja yang bisa kamu bantu?' };

/** Saran langkah pertama setelah tur selesai. */
export const LANJUTAN = {
  admin: [['Undang tim', '/admin/pengguna'], ['Periksa tarif tindakan', '/admin/treatments'], ['Sambungkan SATUSEHAT', '/admin/pengaturan?tab=satusehat']],
  dokter: [['Lanjut latihan rekam medis', '/rekam-medis/simulasi'], ['Lengkapi profil dokter', '/dokter/profil-dokter'], ['Lihat jadwal hari ini', '/dokter/jadwal']],
  resepsionis: [['Daftarkan pasien', '/pasien/daftar'], ['Cek booking online', '/booking-requests'], ['Buka jadwal', '/resepsionis/jadwal']],
};

export const langkahUntuk = (peran) => [...(LANGKAH[peran] || LANGKAH.admin), LANGKAH_EIRA];

/** Daftar bab (urutan tampil) beserta indeks langkah pertamanya. */
export const babUntuk = (langkah) => langkah.reduce((acc, s, i) => {
  if (!acc.length || acc[acc.length - 1].nama !== s.bab) acc.push({ nama: s.bab, mulai: i, jumlah: 0 });
  acc[acc.length - 1].jumlah += 1;
  return acc;
}, []);

