# Daftar fitur Dentiva per modul (status Des 2026)

Nama menu persis & letaknya: lihat menu-dan-letak.md. Cara pakai: tutorial.md.

## 1. Pasien & pendaftaran (resepsionis)
- Daftar Pasien: identitas lengkap sesuai KMK (NIK, kontak, alamat disimpan **terenkripsi**), nama ibu kandung, RT/RW, kode pos, wilayah Kemendagri (provinsi → kab/kota → kecamatan → desa).
- Izin dihubungi via WhatsApp (centang bila pasien setuju; WA otomatis hanya untuk yang mengizinkan).
- **General Consent** setelah pasien baru tersimpan (7 butir Ya/Tidak, keluarga yang boleh diberi info, tanda tangan); status "sudah/belum" di detail pasien; badge status consent untuk resepsionis & dokter.
- Impor data pasien lama dari file; **migrasi data dari aplikasi lama** dibantu tim Dentiva lewat Console (pengenal kolom otomatis).
- Cari pasien (kolom "Cari pasien…"), Data Pasien, Riwayat Kunjungan.

## 2. Jadwal, antrean, booking
- Jadwal kunjungan (resepsionis) / Jadwal Hari Ini (dokter): status Terjadwal → Selesai / Dibatalkan.
- Jadwal Dokter (admin): hari & jam praktik, kapasitas pasien per hari.
- **Booking Online**: halaman publik `/booking/nama-klinik` (atur di Pengaturan → Booking Online); permintaan dikonfirmasi/ditolak di menu Booking Online, kabari via tombol WA.
- **Layar Antrean** untuk TV ruang tunggu (nama pasien disamarkan).

## 3. Rekam medis elektronik (dokter saja)
- SOAP + Template SOAP, odontogram, pemeriksaan ekstra & intra oral.
- Tanda vital (TD, nadi, napas, suhu, kesadaran/EWS) tersimpan sebagai riwayat.
- Diagnosis ICD-10 terstruktur (Awal, satu Primer, Sekunder); tindakan ICD-9-CM dengan petugas, jam mulai–selesai, alat.
- Resep terstruktur (sediaan, dosis, rute, aturan pakai, status diberikan; nomor resep otomatis).
- Foto klinis/radiologi (maks 10 MB, fase/sudut/kasus), pembanding **before–after** (slider, berdampingan, ekspor kolase berizin).
- **Informed Consent** v3: Setuju atau Menolak (wajib isi konsekuensi), petugas pendamping, hingga 2 saksi, tanda tangan digital; terkunci & bisa diverifikasi keasliannya (hash SHA-256), cetak PDF. Templat consent diatur di Pengaturan.
- Riwayat versi, rekam medis bisa dikunci; kartu ringkasan kunjungan terakhir; semua akses (buka/cetak/ekspor/unduh) tercatat di Log Aktivitas.
- **Rencana perawatan bertahap & cicilan**: dokter menyusun tahap; linimasa progres + galeri foto; kasir menerima cicilan.
- **Recall berbasis SOP**: dokter memutuskan kontrol ulang sesuai SOP Recall klinik.

## 4. Kasir & pembayaran (resepsionis)
- Pembayaran dari kunjungan selesai: tindakan, biaya tambahan, diskon; metode Tunai, Debit, Transfer, QRIS (gambar QRIS klinik di Pengaturan → Pembayaran & QRIS).
- Kwitansi cetak/PDF (nama & alamat klinik dari pengaturan), konfirmasi bayar via WA.
- Panel **cicilan** pasien di kasir (alokasi ulang, baris di kuitansi), widget cicilan jatuh tempo 7 hari + tautan WA manual.
- **Tutup kasir harian** (shift kasir), tab **Piutang** dengan umur piutang (0–30 hari dst.).

## 5. Keuangan & laporan (admin)
- Pengeluaran per kategori + foto nota; **Pindai nota (AI)** jadi draf; peringatan nota ganda.
- Laporan: Keuangan (laba rugi ringkas), **Laba Rugi & KPI** (laba kotor, total beban klinik, laba bersih owner; KPI: rasio uang masuk, rasio biaya bahan, rasio biaya dokter & tim, rasio biaya lab, rasio total beban, piutang lancar 0–30 hari, tingkat persetujuan paket — status Sehat/Waspada/Perlu Perhatian), Piutang (AR), Tahunan & Kunjungan.
- **Ekspor Lengkap Klinik**: satu Excel 11 sheet (keuangan, bahan, laporan) dengan pilihan periode; ekspor PDF/Excel per laporan.
- Simulator keuangan; kartu piutang rencana perawatan di dasbor.

## 6. Biaya & Modal / stok (admin)
- **Gudang**: Daftar Bahan, Stok Masuk, Kartu Stok, Stok Opname (peringatan stok menipis & kadaluarsa).
- **Resep & HPP**: Resep Bahan (bahan per tindakan), Profitabilitas (HPP & margin per tindakan).
- **Biaya Operasional**: overhead bulanan & target alokasi → HPP, margin, titik impas (BEP).

## 7. Penggajian & fee
- Admin: Penggajian & Fee (hitung, rincian, finalisasi; cash-basis), tier fee dokter progresif, aturan bonus klinik & bonus otomatis, dokter PJ medis, asisten pendamping, pengaturan kompensasi staf & override fee, tab **Simulator**.
- Slip gaji PDF (tanpa data pasien). Dokter & resepsionis melihat milik sendiri di **Fee & Slip Gaji**.

## 8. Lab gigi
- Master laboratorium (Pengaturan → Lab Gigi), Order Lab Gigi (dokter & resepsionis) dari EMR/detail pasien/tahap rencana.
- Surat Order Lab PDF anonim + tautan WA manual ke lab; status order; badge di jadwal kontrol; widget peringatan di dasbor.
- Biaya lab otomatis tercatat ke Pengeluaran.

## 9. Mutu
- **Audit Klinis 5 RM** (admin & dokter PJ medis): audit acak 5 rekam medis per bulan, skor checklist, kepatuhan dokumentasi & consent (admin hanya melihat hasil tanpa data pasien).

## 10. WhatsApp
- Pengingat jadwal H-1 hari & H-1 jam, konfirmasi pembayaran (invoice), edukasi pasca tindakan (Pengaturan → Edukasi Perawatan), teks bisa diubah dengan kode {nama} {tanggal} {jam} {dokter} {klinik} {telepon}, uji kirim.
- **Recall WA otomatis H-7** dengan jawaban pasien 1/2/3 (mis. konfirmasi/ubah jadwal/tidak).
- Pesan memuat identitas (kode klinik · No. RM · nama), tanpa emoji. Fitur WA otomatis: paket Pro/Enterprise.

## 11. Pengguna, akun & keamanan
- Pengguna & Akses (admin): undang dokter/resepsionis via email, atur peran, nonaktifkan, atur ulang password staf tanpa email; tab Log Aktivitas.
- MFA (verifikasi dua langkah) ditegakkan di database, daftar perangkat, ganti email dengan konfirmasi ke email lama & baru, CAPTCHA Cloudflare Turnstile di login/daftar/lupa password.
- Notifikasi lonceng; tur pengenalan bersama Eira untuk pengguna baru; tema warna & mode gelap; tampilan halus (animasi) bawaan sejak 13 Des 2026.

## 12. Eira (lihat SKILL.md ringkasan)
- Dashboard admin "Catatan hari ini" & resepsionis "Tugas meja depan hari ini" diperbarui otomatis 00.00 & 12.00 WIB (tombol ⟳ manual).

## 13. Yang BELUM tersedia / ditunda
- Dikte suara: tombol ada tapi menampilkan "belum tersedia untuk versi ini".
- Integrasi SATUSEHAT: fitur ada (Pengaturan → SATUSEHAT, Organization ID, ruangan/Location), pengiriman produksi masih ditunda pemilik.

## Riwayat rilis penting
- Okt 2026: pusat bantuan, Eira (dulu Denti), desktop v1.
- 11–18 Nov: tur Eira, fondasi desain v3, invoice langganan PDF, checkout Midtrans Snap (bayar = langsung aktif), MFA, Eira lewat WA, Organization ID SATUSEHAT.
- 22–24 Nov: domain app.dentiva.id/console.dentiva.id, CAPTCHA, Ekspor Lengkap, migrasi data via Console, penguatan keamanan.
- 28–30 Nov: Recall Fase 1–3 (WA H-7), Consent v2 & foto before-after, rencana bertahap & cicilan, lab gigi, penggajian, tutup kasir & piutang, Laba Rugi & KPI, audit 5 RM.
- 5–6 Des: menu ditata ulang (L9), rekam medis sesuai KMK 1423 (identitas, General Consent, tanda vital, diagnosis, consent v3, resep).
- 11 Des: server pindah ke VPS sendiri (Hostinger) + server cadangan.
- 13 Des: tampilan halus/premium untuk semua klinik.
- 17 Des: alamat cadangan app2/console2.dentiva.id.
- 19 Des: Eira AI dokter & resepsionis (tanpa akses data pasien), Eira selalu menawarkan tombol "Buka …".
