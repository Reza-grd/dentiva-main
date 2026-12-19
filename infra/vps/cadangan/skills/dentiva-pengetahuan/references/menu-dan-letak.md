# Letak menu & tab Dentiva per peran

Sumber: pemandu Eira di aplikasi (selalu sesuai rilis). Kolom "Dibuka" = alamat di app.dentiva.id.
Bila peran tidak berhak, alasannya tercantum — sampaikan alasan itu, jangan arahkan ke menu yang tidak bisa dibuka.

## Dashboard
- Letak: Menu samping → Dashboard
- Kata yang dipakai pengguna: dashboard, beranda, home, halaman utama, halaman depan, dasbor
- Admin (Manajer Klinik): bisa — dibuka di `/admin`
- Dokter: bisa — dibuka di `/dokter`
- Resepsionis: bisa — dibuka di `/resepsionis`

## Profil Dokter
- Letak: Menu samping (dokter) → Profil Dokter
- Kata yang dipakai pengguna: profil dokter, data dokter, biodata dokter, profil praktik
- Admin (Manajer Klinik): tidak bisa — Profil dokter diisi oleh dokter yang bersangkutan.
- Dokter: bisa — dibuka di `/dokter/profil-dokter`
- Resepsionis: tidak bisa — Profil dokter diisi oleh dokter yang bersangkutan.

## Data Pasien
- Letak: Menu samping → Data Pasien
- Kata yang dipakai pengguna: pasien, data pasien, daftar pasien, patients, list pasien, semua pasien, database pasien
- Admin (Manajer Klinik): tidak bisa — Data pasien hanya bisa dibuka dokter dan resepsionis. Admin sengaja hanya melihat angka ringkas demi privasi pasien. 🔒
- Dokter: bisa — dibuka di `/pasien`
- Resepsionis: bisa — dibuka di `/pasien`

## Pendaftaran Pasien
- Letak: Menu samping (resepsionis) → Daftar Pasien
- Kata yang dipakai pengguna: pendaftaran pasien, registrasi pasien, tambah pasien, pasien baru, daftarkan pasien
- Admin (Manajer Klinik): tidak bisa — Pendaftaran pasien dikerjakan resepsionis. Admin tidak mengelola data pasien. 🔒
- Dokter: tidak bisa — Pendaftaran pasien dikerjakan resepsionis.
- Resepsionis: bisa — dibuka di `/pasien/daftar`

## Rekam Medis
- Letak: Menu samping (dokter) → Rekam Medis
- Kata yang dipakai pengguna: rekam medis, rekam medik, catatan medis, emr, rm pasien, soap
- Admin (Manajer Klinik): tidak bisa — Rekam medis hanya untuk dokter yang menangani. Admin tidak bisa membukanya. 🔒
- Dokter: bisa — dibuka di `/dokter/rekam-medis`
- Resepsionis: tidak bisa — Rekam medis hanya untuk dokter yang menangani. 🔒

## Pembayaran
- Letak: Menu samping (resepsionis) → Pembayaran
- Kata yang dipakai pengguna: pembayaran, kasir, transaksi, payments, kwitansi
- Admin (Manajer Klinik): tidak bisa — Penerimaan pembayaran hanya dilakukan resepsionis (kasir). Admin cukup melihat laporan keuangan. 💳
- Dokter: tidak bisa — Penerimaan pembayaran dilakukan resepsionis (kasir).
- Resepsionis: bisa — dibuka di `/resepsionis/pembayaran`

## Jadwal Kunjungan
- Letak: Menu samping → Jadwal
- Kata yang dipakai pengguna: jadwal, kalender, jadwal kunjungan, janji temu, schedule, agenda, appointment, jadwal hari ini, jadwal harian
- Admin (Manajer Klinik): tidak bisa — Jadwal kunjungan dikelola resepsionis dan dokter. Untuk jam praktik dokter, buka Jadwal Dokter. 📅
- Dokter: bisa — dibuka di `/dokter/jadwal`
- Resepsionis: bisa — dibuka di `/resepsionis/jadwal`

## Riwayat Kunjungan
- Letak: Menu samping → Riwayat Kunjungan
- Kata yang dipakai pengguna: riwayat kunjungan, riwayat, history kunjungan, daftar kunjungan
- Admin (Manajer Klinik): tidak bisa — Riwayat kunjungan berisi data pasien, jadi hanya untuk dokter dan resepsionis. 🔒
- Dokter: bisa — dibuka di `/dokter/kunjungan`
- Resepsionis: bisa — dibuka di `/resepsionis/kunjungan`

## Permintaan Booking
- Letak: Menu samping (resepsionis) → Booking Online
- Kata yang dipakai pengguna: booking, permintaan booking, booking masuk, reservasi
- Admin (Manajer Klinik): tidak bisa — Permintaan booking diproses resepsionis karena berisi data calon pasien. Pengaturan booking online ada di Pengaturan → Booking Online.
- Dokter: tidak bisa — Permintaan booking diproses resepsionis.
- Resepsionis: bisa — dibuka di `/booking-requests`

## Recall Pasien
- Letak: Menu samping → Recall Pasien
- Kata yang dipakai pengguna: recall, recall pasien, kontrol ulang, pasien kontrol
- Admin (Manajer Klinik): tidak bisa — Recall pasien dikerjakan dokter dan resepsionis. Untuk menyusun SOP recall klinik, buka Pengaturan → SOP Recall. 🔒
- Dokter: bisa — dibuka di `/dokter/recall`
- Resepsionis: bisa — dibuka di `/resepsionis/recall`

## Layar Antrean
- Letak: Menu samping → Layar Antrean
- Kata yang dipakai pengguna: layar antrean, layar antrian, antrean tv, antrian tv, layar tv, tv antrean, tv antrian, antrean, antrian, layar ruang tunggu, tv ruang tunggu, monitor antrean
- Admin (Manajer Klinik): bisa — dibuka di `/layar-antrean`
- Dokter: tidak bisa — Layar antrean dikelola admin dan resepsionis.
- Resepsionis: bisa — dibuka di `/layar-antrean`

## Jadwal Dokter
- Letak: Menu samping (admin) → Jadwal Dokter
- Kata yang dipakai pengguna: jadwal dokter, jadwal praktik, jadwal praktek, jam praktik, jam praktek, jadwal praktik dokter, shift dokter, kalender dokter
- Admin (Manajer Klinik): bisa — dibuka di `/admin/jadwal-dokter`
- Dokter: tidak bisa — Jadwal praktik diatur admin. Jadwal harian Anda ada di Jadwal.
- Resepsionis: tidak bisa — Jadwal praktik diatur admin.

## Keuangan
- Letak: Menu samping (admin) → Laporan → tab Keuangan
- Kata yang dipakai pengguna: keuangan, dashboard keuangan, finance, lap keuangan, laporan keuangan
- Admin (Manajer Klinik): bisa — dibuka di `/admin/laporan?tab=keuangan`
- Dokter: tidak bisa — Laporan keuangan dilihat admin.
- Resepsionis: tidak bisa — Laporan keuangan dilihat admin.

## Master Tindakan
- Letak: Menu samping (admin) → Master Treatment
- Kata yang dipakai pengguna: tindakan, master tindakan, daftar tindakan, treatment, treatments, harga tindakan, daftar harga, price list
- Admin (Manajer Klinik): bisa — dibuka di `/admin/treatments`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Biaya & Modal
- Letak: Menu samping (admin) → Biaya & Modal
- Kata yang dipakai pengguna: biaya dan modal, biaya modal, costing, modal, hpp, hp, harga pokok
- Admin (Manajer Klinik): bisa — dibuka di `/admin/costing`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Gudang › Daftar Bahan
- Letak: Menu samping (admin) → Biaya & Modal → Gudang → Daftar Bahan
- Kata yang dipakai pengguna: bahan, daftar bahan, data bahan, master bahan, bahan baku, bahan habis pakai, gudang, stok bahan, persediaan bahan, inventori, inventory, fitur bahan
- Admin (Manajer Klinik): bisa — dibuka di `/admin/costing?tab=gudang&sub=bahan`
- Dokter: tidak bisa — Gudang bahan dikelola admin di Biaya & Modal.
- Resepsionis: tidak bisa — Gudang bahan dikelola admin di Biaya & Modal.

## Gudang › Stok Masuk
- Letak: Biaya & Modal → Gudang → Stok Masuk
- Kata yang dipakai pengguna: stok masuk, catat stok masuk, pembelian bahan, beli bahan, belanja bahan, penerimaan bahan, tambah stok, restock, restok
- Admin (Manajer Klinik): bisa — dibuka di `/admin/costing?tab=gudang&sub=masuk`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Gudang › Kartu Stok
- Letak: Biaya & Modal → Gudang → Kartu Stok
- Kata yang dipakai pengguna: kartu stok, riwayat stok, pergerakan stok, mutasi stok, keluar masuk bahan, riwayat bahan
- Admin (Manajer Klinik): bisa — dibuka di `/admin/costing?tab=gudang&sub=kartu`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Gudang › Stok Opname
- Letak: Biaya & Modal → Gudang → Stok Opname
- Kata yang dipakai pengguna: stok opname, opname, opname stok, hitung stok, cek stok fisik, stock opname
- Admin (Manajer Klinik): bisa — dibuka di `/admin/costing?tab=gudang&sub=opname`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Resep & HPP › Resep Bahan
- Letak: Biaya & Modal → Resep & HPP → Resep Bahan
- Kata yang dipakai pengguna: resep bahan, resep, resep dan hpp, resep hpp, bom, bahan per tindakan, hpp per tindakan, hpp tindakan
- Admin (Manajer Klinik): bisa — dibuka di `/admin/costing?tab=resep&sub=bom`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Resep & HPP › Profitabilitas
- Letak: Biaya & Modal → Resep & HPP → Profitabilitas
- Kata yang dipakai pengguna: profitabilitas, laporan profitabilitas, margin tindakan, laba per tindakan, untung per tindakan, keuntungan per tindakan
- Admin (Manajer Klinik): bisa — dibuka di `/admin/costing?tab=resep&sub=profit`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Biaya Operasional
- Letak: Biaya & Modal → Biaya Operasional
- Kata yang dipakai pengguna: biaya operasional, overhead, biaya overhead, biaya tetap, biaya bulanan, sewa listrik
- Admin (Manajer Klinik): bisa — dibuka di `/admin/costing?tab=operasional`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Pengeluaran
- Letak: Menu samping (admin) → Pengeluaran
- Kata yang dipakai pengguna: pengeluaran, expenses, biaya keluar, catat pengeluaran
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengeluaran`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Laporan
- Letak: Menu samping (admin) → Laporan (tab Keuangan, Piutang, Laba Rugi & KPI, Tahunan & Kunjungan)
- Kata yang dipakai pengguna: laporan, report, reports, laporan bulanan
- Admin (Manajer Klinik): bisa — dibuka di `/admin/laporan`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Piutang
- Letak: Admin: Laporan → tab Piutang (AR). Resepsionis: Pembayaran → tab Piutang
- Kata yang dipakai pengguna: piutang, piutang ar, umur piutang, ar aging, aging piutang, tunggakan, tagihan belum lunas, belum lunas, piutang pasien, cicilan menunggak, termin menunggak, tagihan menunggak
- Admin (Manajer Klinik): bisa — dibuka di `/admin/laporan?tab=piutang`
- Dokter: tidak bisa — Piutang dipantau admin (Laporan) dan resepsionis (Pembayaran → Piutang).
- Resepsionis: bisa — dibuka di `/resepsionis/pembayaran?tab=piutang`

## Rencana Perawatan & Cicilan
- Letak: Dokter: Data Pasien → pilih pasien → tab Rencana Perawatan (menyusun paket & jadwal cicilan). Resepsionis: Pembayaran → panel cicilan saat menerima bayar. Admin: Laporan → tab Piutang
- Kata yang dipakai pengguna: cicilan, angsuran, termin, termin pembayaran, bayar cicilan, rencana perawatan, perawatan bertahap, paket perawatan, treatment plan, jadwal cicilan
- Admin (Manajer Klinik): bisa — dibuka di `/admin/laporan?tab=piutang`
- Dokter: bisa — dibuka di `/pasien`
- Resepsionis: bisa — dibuka di `/resepsionis/pembayaran`

## Laporan › Laba Rugi & KPI
- Letak: Laporan → tab Laba Rugi & KPI
- Kata yang dipakai pengguna: laba rugi, laporan laba rugi, laba rugi dan kpi, kpi, kpi klinik, indikator klinik, kesehatan klinik, profit and loss
- Admin (Manajer Klinik): bisa — dibuka di `/admin/laporan?tab=laba-rugi-kpi`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Laporan › Tahunan & Kunjungan
- Letak: Laporan → tab Tahunan & Kunjungan
- Kata yang dipakai pengguna: laporan tahunan, tahunan, tahunan dan kunjungan, laporan kunjungan, statistik kunjungan, tindakan terpopuler, laporan pdf
- Admin (Manajer Klinik): bisa — dibuka di `/admin/laporan?tab=tahunan`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Asisten AI
- Letak: Menu samping (admin) → Asisten AI
- Kata yang dipakai pengguna: asisten ai, asisten, chat ai, ngobrol dengan ai
- Admin (Manajer Klinik): bisa — dibuka di `/admin/asisten-ai`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Penggajian & Fee
- Letak: Menu samping → Penggajian & Fee (atau Fee & Slip Gaji untuk staf)
- Kata yang dipakai pengguna: penggajian, gaji, fee dokter, slip gaji, penggajian dan fee, payroll
- Admin (Manajer Klinik): bisa — dibuka di `/admin/penggajian`
- Dokter: bisa — dibuka di `/dokter/slip-gaji`
- Resepsionis: bisa — dibuka di `/resepsionis/slip-gaji`

## Simulator Gaji
- Letak: Menu samping (admin) → Penggajian & Fee → tab Simulator
- Kata yang dipakai pengguna: simulator, simulator gaji, simulasi gaji, simulator keuangan
- Admin (Manajer Klinik): bisa — dibuka di `/admin/penggajian?tab=simulator`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Penggajian › Kompensasi Staf
- Letak: Penggajian & Fee → tab Pengaturan Kompensasi Staf
- Kata yang dipakai pengguna: kompensasi, kompensasi staf, pengaturan kompensasi, gaji pokok, atur gaji, persen fee, fee per tindakan
- Admin (Manajer Klinik): bisa — dibuka di `/admin/penggajian?tab=kompensasi`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Penggajian › Aturan Bonus
- Letak: Penggajian & Fee → tab Aturan Bonus Klinik
- Kata yang dipakai pengguna: bonus, aturan bonus, bonus klinik, bonus staf, insentif
- Admin (Manajer Klinik): bisa — dibuka di `/admin/penggajian?tab=bonus`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Order Lab Gigi
- Letak: Dokter/resepsionis: Menu samping → Order Lab Gigi. Admin: Pengaturan → tab Laboratorium Gigi
- Kata yang dipakai pengguna: lab gigi, order lab, order lab gigi, pesanan lab, laboratorium, kirim ke lab, lab
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengaturan?tab=dental-labs`
- Dokter: bisa — dibuka di `/dokter/lab-gigi`
- Resepsionis: bisa — dibuka di `/resepsionis/lab-gigi`

## Audit Klinis 5 RM
- Letak: Menu samping → Audit Klinis 5 RM
- Kata yang dipakai pengguna: audit klinis, audit rekam medis, audit rm, audit 5 rm, kelengkapan rekam medis, mutu klinis, mutu rekam medis
- Admin (Manajer Klinik): bisa — dibuka di `/admin/audit-klinis`
- Dokter: bisa — dibuka di `/dokter/audit-klinis`
- Resepsionis: tidak bisa — Audit klinis dikerjakan admin dan dokter.

## Pengguna & Akses
- Letak: Menu samping (admin) → Pengguna & Akses
- Kata yang dipakai pengguna: pengguna, user, users, staf, karyawan, akun pengguna, kelola pengguna, pengguna dan akses, kelola staf, daftar staf, pegawai
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengguna`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Log Aktivitas
- Letak: Menu samping (admin) → Pengguna & Akses → tab Log Aktivitas
- Kata yang dipakai pengguna: audit, log audit, audit log, riwayat aktivitas, jejak audit, log aktivitas
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengguna?tab=log`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Pengaturan
- Letak: Menu samping → Pengaturan
- Kata yang dipakai pengguna: pengaturan, setting, settings, setelan, konfigurasi
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengaturan`
- Dokter: bisa — dibuka di `/pengaturan`
- Resepsionis: bisa — dibuka di `/pengaturan`

## Profil Saya
- Letak: Klik nama Anda di kanan atas → Profil
- Kata yang dipakai pengguna: profil, profil saya, profile, akun saya, akunku
- Admin (Manajer Klinik): bisa — dibuka di `/profil`
- Dokter: bisa — dibuka di `/profil`
- Resepsionis: bisa — dibuka di `/profil`

## Pengaturan › Tampilan Tema
- Letak: Pengaturan → tab Tampilan Tema
- Kata yang dipakai pengguna: tema, tampilan, tema tampilan, tampilan tema, warna, mode gelap tab
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengaturan?tab=appearance`
- Dokter: bisa — dibuka di `/pengaturan?tab=appearance`
- Resepsionis: bisa — dibuka di `/pengaturan?tab=appearance`

## Pengaturan › Profil Klinik
- Letak: Pengaturan → tab Profil Klinik
- Kata yang dipakai pengguna: profil klinik, data klinik, identitas klinik, alamat klinik, nama klinik
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengaturan?tab=profile`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Pengaturan › WhatsApp (pengingat)
- Letak: Pengaturan → tab WhatsApp
- Kata yang dipakai pengguna: notifikasi, pengaturan notifikasi, pengaturan whatsapp, pengaturan whatsap, whatsapp, whatsap, wa, pengaturan wa, template pengingat, template pesan, pesan pengingat, isi pesan pengingat
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengaturan?tab=whatsapp`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Pengaturan › Edukasi Perawatan
- Letak: Pengaturan → tab Edukasi Perawatan
- Kata yang dipakai pengguna: edukasi perawatan, edukasi pasien, edukasi tindakan, template edukasi, edukasi pasca tindakan
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengaturan?tab=treatment-education`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Pengaturan › Template SOAP
- Letak: Pengaturan → tab Template SOAP
- Kata yang dipakai pengguna: template soap, soap template, template rekam medis
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengaturan?tab=soap-templates`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Pengaturan › SOP Recall
- Letak: Pengaturan → tab SOP Recall
- Kata yang dipakai pengguna: sop recall, aturan recall, pengaturan recall, jadwal recall, recall otomatis, template recall
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengaturan?tab=sop-recall`
- Dokter: tidak bisa — SOP recall diatur admin. Daftar pasien recall ada di Recall Pasien.
- Resepsionis: tidak bisa — SOP recall diatur admin. Daftar pasien recall ada di Recall Pasien.

## Pengaturan › Templat Consent
- Letak: Pengaturan → tab Templat Consent
- Kata yang dipakai pengguna: templat consent, template consent, consent, informed consent, persetujuan tindakan, surat persetujuan
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengaturan?tab=consent-templates`
- Dokter: bisa — dibuka di `/pengaturan?tab=consent-templates`
- Resepsionis: tidak bisa — Templat consent diatur admin dan dokter.

## Pengaturan › Data & Cadangan
- Letak: Pengaturan → tab Data & Cadangan
- Kata yang dipakai pengguna: data dan cadangan, cadangan, backup, cadangan data, ekspor data, export data, unduh data
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengaturan?tab=database`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Pengaturan › SATUSEHAT
- Letak: Pengaturan → tab SATUSEHAT
- Kata yang dipakai pengguna: satusehat, satu sehat, pengaturan satusehat, integrasi satusehat
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengaturan?tab=satusehat`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Pengaturan › Pembayaran & QRIS
- Letak: Pengaturan → tab Pembayaran & QRIS
- Kata yang dipakai pengguna: qris, pengaturan pembayaran, pembayaran qris, rekening, metode pembayaran
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengaturan?tab=payments`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Pengaturan › Booking Online
- Letak: Pengaturan → tab Booking Online
- Kata yang dipakai pengguna: pengaturan booking, booking online, tautan booking, link booking
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengaturan?tab=booking`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

## Pengaturan › Keamanan
- Letak: Pengaturan → tab Keamanan
- Kata yang dipakai pengguna: keamanan, kata sandi, password, sandi, ganti password, ganti kata sandi, mfa, verifikasi dua langkah
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengaturan?tab=security`
- Dokter: bisa — dibuka di `/pengaturan?tab=security`
- Resepsionis: bisa — dibuka di `/pengaturan?tab=security`

## Pengaturan › Langganan
- Letak: Pengaturan → tab Langganan SaaS
- Kata yang dipakai pengguna: langganan, billing, paket langganan, paket, tagihan dentiva, upgrade
- Admin (Manajer Klinik): bisa — dibuka di `/admin/pengaturan?tab=billing`
- Dokter: tidak bisa
- Resepsionis: tidak bisa

