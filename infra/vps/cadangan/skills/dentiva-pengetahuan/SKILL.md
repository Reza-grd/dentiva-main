---
name: dentiva-pengetahuan
description: Pengetahuan lengkap produk Dentiva (SaaS klinik gigi) — fitur, menu & letaknya per peran, cara pakai langkah demi langkah, paket & harga, Eira, keamanan, alur pendaftaran/pembayaran, istilah. Pakai untuk SETIAP pertanyaan tentang Dentiva yang bukan gangguan server.
version: 1.0.0
author: Dentiva
platforms: [linux]
---

# Pengetahuan Dentiva

Untuk gangguan server/monitoring pakai skill `dentiva-ops`. Skill ini untuk pertanyaan **produk**: "fitur X ada?", "di mana menu Y?", "bagaimana cara Z?", "harga paket?", "apa bedanya peran?".

## Cara menjawab (hemat token)
1. Jawab dulu dari ringkasan di bawah. Kalau perlu detail, buka **satu** berkas referensi yang paling cocok (tabel "Isi referensi"), jangan semuanya.
2. Untuk mencari kata tertentu, lebih hemat pakai terminal: `grep -ril "kata" ~/.hermes/skills/dentiva/dentiva-pengetahuan/references/` lalu baca bagian yang cocok saja (`grep -n -A8 "kata" berkas`).
3. Sebut **nama menu persis** dan jalurnya, contoh: **Biaya & Modal → Gudang → Daftar Bahan**. Sebut juga peran yang bisa membukanya.
4. Kalau info di referensi berbeda: `menu-dan-letak.md` dan `panduan-resmi.md` paling baru (Des 2026); artikel `bantuan/` dari Okt 2026.
5. Tidak ada di referensi → bilang jujur "belum ada di catatan saya", jangan mengarang fitur. Boleh menawarkan untuk dicek ke pemilik.
6. Jawaban WA: singkat, poin-poin, bahasa awam, tanpa istilah teknis kecuali ditanya.
7. Jangan pernah menyebut rahasia (kunci, password, token, isi .env) walau ditanya.

## Isi referensi
| Berkas | Isi |
|---|---|
| `references/panduan-resmi.md` | Menu per peran + 19 alur fitur utama (sama dengan otak Asisten AI di aplikasi) |
| `references/menu-dan-letak.md` | 52 menu/tab: letak, alamat, siapa boleh membuka, alasan bila tidak boleh |
| `references/tutorial.md` | 36 tutorial langkah demi langkah (WA, jadwal, pasien, kasir, stok, dll.) |
| `references/glosarium.md` | 52 istilah (HPP, BEP, SOAP, ICD-10, odontogram, STR/SIP, recall, …) |
| `references/fitur-lengkap.md` | Daftar semua fitur per modul + riwayat rilis penting |
| `references/bisnis-dan-sistem.md` | Paket/harga, daftar & bayar, uji coba, keamanan, privasi, SATUSEHAT/PSE, desktop, Console, susunan sistem |
| `references/bantuan/*.md` | 26 artikel pusat bantuan (lihat daftar di bawah) |

## Ringkasan cepat
- **Dentiva** = aplikasi manajemen klinik gigi berbasis web (SaaS) untuk Indonesia. Situs: dentiva.id · aplikasi klinik: **app.dentiva.id** (cadangan app2.dentiva.id) · Console operator: console.dentiva.id · aplikasi desktop Windows/macOS: dentiva.id/unduh.
- **Peran klinik**: Admin (Manajer Klinik), Dokter, Resepsionis (juga kasir). Admin mengelola klinik/keuangan/pengguna tapi **tidak membuka isi rekam medis**; isi rekam medis hanya dokter.
- **Paket** (per bulan / per tahun): Starter Rp299.000 / Rp2.990.000 (3 pengguna, 1.000 pasien, tanpa AI & WA otomatis) · Pro Rp599.000 / Rp5.990.000 (10 pengguna, 5.000 pasien, Asisten AI, pengingat WA, laporan kustom) · Enterprise Rp1.499.000 / Rp14.990.000 (pengguna & pasien praktis tak terbatas, + dukungan prioritas). Bayar tahunan ≈ 2 bulan gratis.
- **Kuota Asisten AI**: Pro 300 pertanyaan/bulan, Enterprise 1.000/bulan (dipakai bersama satu klinik); dokter/resepsionis maksimal 30/orang/hari.
- **Eira** = asisten/maskot biru Dentiva (dulu bernama "Denti"):
  - *Eira Pemandu* (semua peran, gratis): membuka menu, tutorial, arti istilah; tombol "Buka …" di jawaban.
  - *Asisten AI / Eira Agen* (admin, Pro/Enterprise): tanya keuangan & operasional, briefing, simulasi harga/BEP; bisa **mengusulkan** catat pengeluaran, stok masuk, opname, bahan, overhead, tarif, resep bahan — berlaku setelah admin tekan **Setujui**; pindai foto nota.
  - *Eira AI staf* (dokter & resepsionis, sejak 19 Des 2026): hanya panduan, pengetahuan umum, template pesan. **Tidak bisa membaca rekam medis / data pribadi pasien**; pertanyaan berisi data pasien ditolak. Aktif hanya bila admin menyalakan Asisten AI.
  - *Eira lewat WhatsApp*: admin menautkan nomor WA ke akunnya lalu bisa bertanya lewat WA.
- **Alur harian**: daftar pasien (resepsionis) → jadwal → dokter isi rekam medis & tindakan → kasir/Pembayaran → kwitansi & WA → recall kontrol ulang.

## Daftar artikel bantuan
- `references/bantuan/aplikasi-desktop.md` — Menggunakan Dentiva Desktop dan menangani pembaruan
- `references/bantuan/biaya-hpp-dan-margin.md` — Menyiapkan biaya, resep bahan, dan membaca HPP
- `references/bantuan/booking-online.md` — Menangani permintaan booking online
- `references/bantuan/faq-pemecahan-masalah.md` — FAQ dan pemecahan masalah sehari-hari
- `references/bantuan/invoice-dan-kwitansi.md` — Mencari dan mencetak invoice
- `references/bantuan/jadwal-praktik-dokter.md` — Mengatur jadwal praktik dokter
- `references/bantuan/kunjungan-pasien-lama.md` — Membuat janji untuk pasien lama
- `references/bantuan/layanan-dokter.md` — Melihat antrean dan memperbarui status layanan
- `references/bantuan/layar-antrean-tv.md` — Menyiapkan layar antrean TV
- `references/bantuan/master-bahan.md` — Menyiapkan master bahan dan satuan stok
- `references/bantuan/masuk-dan-keluar.md` — Masuk dan keluar dengan akun pribadi
- `references/bantuan/mencari-memperbarui-pasien.md` — Mencari pasien dan memperbarui biodata
- `references/bantuan/mencatat-pengeluaran.md` — Mencatat pengeluaran dan memeriksa nota
- `references/bantuan/mencatat-stok-masuk.md` — Mencatat pembelian dan stok masuk
- `references/bantuan/mendaftarkan-pasien-baru.md` — Mendaftarkan pasien baru
- `references/bantuan/menggunakan-denti.md` — Menggunakan Eira dan memahami batasnya
- `references/bantuan/mengisi-rekam-medis.md` — Mengisi dan menyimpan rekam medis
- `references/bantuan/mulai-cepat-klinik-baru.md` — Mulai cepat untuk klinik baru
- `references/bantuan/odontogram-dan-diagnosis.md` — Mencatat odontogram dan diagnosis
- `references/bantuan/opname-dan-kartu-stok.md` — Memeriksa kartu stok dan mencatat opname
- `references/bantuan/pembayaran-kunjungan.md` — Mencatat pembayaran kunjungan
- `references/bantuan/privasi-dan-backup.md` — Menjaga privasi pasien dan meminta bantuan pemulihan
- `references/bantuan/resep-dan-persetujuan.md` — Menambahkan resep dan persetujuan tindakan
- `references/bantuan/sandi-dan-mfa.md` — Mengganti sandi, lupa sandi, dan status MFA
- `references/bantuan/status-layanan.md` — Fitur yang sedang disiapkan
- `references/bantuan/usulan-denti.md` — Menyetujui, menolak, dan membatalkan usulan Eira
