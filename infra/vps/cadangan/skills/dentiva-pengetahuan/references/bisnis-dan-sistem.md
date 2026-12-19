# Bisnis, langganan, keamanan & susunan sistem Dentiva

## Paket & harga (katalog database, Des 2026)
| Paket | Bulanan | Tahunan | Pengguna | Pasien | Asisten AI | WA otomatis | Laporan kustom | Dukungan prioritas |
|---|---|---|---|---|---|---|---|---|
| Starter | Rp299.000 | Rp2.990.000 | 3 | 1.000 | tidak | tidak | tidak | tidak |
| Pro | Rp599.000 | Rp5.990.000 | 10 | 5.000 | ya (300/bln) | ya | ya | tidak |
| Enterprise | Rp1.499.000 | Rp14.990.000 | tak terbatas | tak terbatas | ya (1.000/bln) | ya | ya | ya |
Tahunan = harga 10 bulan (hemat 2 bulan).

## Daftar & bayar
1. Di dentiva.id pilih paket → `app.dentiva.id/daftar?paket=…&siklus=…`.
2. Buat akun (email + kata sandi) → verifikasi email → isi data klinik (status menunggu).
3. Layar "Aktifkan klinik Anda" → **Bayar** lewat Midtrans Snap (VA bank, QRIS, e-wallet, kartu kredit); batas bayar 24 jam.
4. Pembayaran terkonfirmasi → **klinik langsung aktif**. Tanpa bayar → menunggu persetujuan operator Dentiva.
5. Perpanjang/ganti paket dari menu **Paket** (`/pricing`). Invoice langganan resmi (PDF). Pembayaran manual/transfer sudah dihapus (sejak 18 Nov 2026), semua lewat Midtrans.
- Ada status uji coba (trial) dengan pengingat di dashboard & sidebar; popup paket saat trial.
- Kebijakan refund tersedia di situs (refund-policy).

## Keamanan & privasi
- Data pribadi pasien (NIK, kontak, alamat) terenkripsi; tiap klinik terisolasi ketat di database (RLS restriktif per klinik).
- Isi rekam medis hanya dokter; admin & Console Dentiva tidak membaca rekam medis (Console hanya angka agregat).
- MFA, CAPTCHA, batas sesi, log aktivitas (termasuk akses rekam medis), audit keamanan.
- Asisten AI: perlu persetujuan pemrosesan data oleh admin; dokter/resepsionis tanpa akses data pasien; percakapan staf tidak disimpan.
- Backup harian otomatis di server utama + salinan ditarik ke server cadangan (02.30); alamat cadangan app2/console2 bila Vercel bermasalah.
- Terdaftar PSE (Penyelenggara Sistem Elektronik) Kominfo/Komdigi: TD PSE 030664.01/DJAI.PSE/11/2026.
- SATUSEHAT Kemenkes: uji sandbox (Postman 01–11) lulus 6 Des 2026; aktivasi produksi ditunda.

## Aplikasi & alamat
- Aplikasi klinik: app.dentiva.id (cadangan app2.dentiva.id) · Console operator Dentiva: console.dentiva.id (cadangan console2) · API: api.dentiva.id.
- Booking publik pasien: `app.dentiva.id/booking/<nama-klinik>`.
- Desktop Windows & macOS (Tauri) di dentiva.id/unduh, pembaruan otomatis; data tetap online (tidak ada server lokal).
- Bisa dipakai di HP lewat browser (tampilan menyesuaikan, bisa dipasang sebagai PWA).

## Console Dentiva (untuk tim/operator Dentiva, bukan klinik)
- Kelola klinik (aktif/tangguhkan, catatan), pengguna, tagihan & invoice, pemakaian, audit, operator (wajib MFA), pengumuman, migrasi data pasien lama.
- Tidak menulis langsung ke database; semua aksi lewat fungsi `console-api` dan tercatat di audit.

## Susunan sistem (ringkas)
- Frontend React (Vite) di Vercel; push ke cabang `main` = rilis.
- Backend Supabase self-host (Postgres, Auth, Storage, Edge Functions) di VPS server utama; server cadangan memantau & menyimpan backup (detail operasional: skill dentiva-ops).
- AI: Claude (Anthropic). Pembayaran: Midtrans. Email: SMTP. WA: WhatsApp notifikasi klinik (sidecar) + WhatsApp Cloud API Meta untuk Eira.
