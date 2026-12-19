---
name: dentiva-ops
description: Panduan diagnosis server Dentiva — arti angka status, perintah ssh utama, dan langkah per jenis gangguan (situs, API, WhatsApp klinik, backup, disk, keamanan login).
version: 1.0.0
author: Dentiva
platforms: [linux]
---

# Operasional server Dentiva

## Susunan
- **Server utama 177.202.255.171** (Hostinger): Supabase self-host di Docker. Layanan: db (Postgres), auth (login), rest (API data), realtime, storage (berkas), functions (fungsi server: Eira, Midtrans, WhatsApp), api-gw (gerbang API), caddy (HTTPS), wa-sidecar (WhatsApp notifikasi klinik), supavisor, meta, studio.
- **Frontend** app.dentiva.id (klinik) dan console.dentiva.id (operator) ada di Vercel, bukan di server utama.
- **Server cadangan 101.50.2.184** (Jagoan, tempatmu): menarik backup tiap 02:30, penjaga cek tiap 5 menit.
- Backup di server utama: database 01:30, konfigurasi 01:40, terenkripsi; kunci pembuka hanya di laptop pemilik.

## Arti angka di `ssh utama status` (baris `info:`)
- `api=401` atau `api=200` → API sehat (401 normal, karena tanpa kunci).
- `disk=19%`, `mem=34%` → pemakaian; waspada ≥ 85% disk / ≥ 92% memori.
- `backup_lokal=12j` → backup terakhir 12 **jam** lalu (normal ≤ 30j).
- `sertifikat=89h` → sertifikat HTTPS berlaku 89 **hari** lagi (`h` = hari). Waspada < 14 hari; Caddy memperpanjang otomatis.
- `reboot_tertunda=3h` → pembaruan kernel menunggu reboot 3 hari.
- `cadangan=hidup` → server utama bisa menjangkau server cadangan.
- `login_gagal10m`, `akun_terkunci10m` → percobaan login gagal / akun terkunci dalam 10 menit.
- Baris `✓ tidak ada masalah` atau daftar `✗ …` adalah kesimpulan pemantau server utama.
- Status penjaga (`/opt/dentiva/penjaga/status.txt`): baris pertama `… | N masalah`, lalu daftar masalah.
- Peringatan `pg_dump: circular foreign-key` di log backup itu NORMAL.

## Langkah per gangguan
1. **app/console.dentiva.id tidak bisa dibuka** → itu Vercel; kamu tidak bisa memperbaiki. Pastikan API sehat lewat `ssh utama status`, lalu beri tahu pemilik alamat cadangan di server sendiri: https://app2.dentiva.id (klinik) dan https://console2.dentiva.id (operator) — akun dan data sama, cukup login ulang. Sebab umum: gangguan Vercel (vercel-status.com).
2. **API error / HTTP 000 / 5xx** → `ssh utama status`; lihat layanan yang tidak `healthy` (api-gw, caddy, auth, rest). Ambil log layanan itu 50 baris, saring error. Tawarkan `restart <layanan>` — jalankan hanya setelah "ya", lalu cek ulang status.
3. **wa-sidecar unhealthy** → notifikasi WA ke pasien/klinik berhenti. `ssh utama "log wa-sidecar 60"`. Tawarkan restart. Bila log menyebut QR/penautan ulang/logged out → tidak bisa lewat kamu; pemilik harus menautkan ulang dari laptop.
4. **functions error** (Eira, pembayaran, WA) → `ssh utama "log functions 80" | grep -iE "error|fail" | tail -15`; rangkum nama fungsi & pesan. Restart functions hanya bila banyak galat beruntun dan pemilik setuju.
5. **db unhealthy** → JANGAN coba apa pun. Kirim ringkasan ke pemilik dan sarankan menghubungi tim lewat laptop segera.
6. **Disk ≥ 85%** → laporkan angka dan sarankan tim membersihkan lewat laptop; kamu tidak bisa menghapus.
7. **Backup terlambat/gagal** → `ssh utama backup-status`; tawarkan `backup-sekarang` (butuh ±1 menit) setelah "ya".
8. **Tarik backup ke server cadangan gagal** (penjaga: `tarik backup: …`) → kamu tidak punya akses; laporkan agar tim memeriksa lewat laptop.
9. **Lonjakan login gagal / akun terkunci** → `ssh utama keamanan`; laporkan angka tanpa email/IP. Bukan untuk ditindak olehmu.
10. **Server utama tidak menjawab ssh** → kemungkinan server mati atau jaringan; sarankan pemilik cek panel Hostinger (status VPS) dan coba lagi 5 menit kemudian.

## Format laporan ke pemilik
Baris 1: ✅ normal / ⚠️ perlu dicek / 🔴 gangguan. Lalu 2–5 poin singkat dan, bila perlu, satu pertanyaan izin ("Boleh saya restart functions?").
