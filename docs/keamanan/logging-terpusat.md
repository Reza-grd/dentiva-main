# Logging Terpusat Dentiva (Asesmen Keamanan #21)

> Berlaku sejak 23 Desember 2026. Retensi minimum **120 hari** di server cadangan, melebihi syarat 90 hari.

## 1. Lapisan log

| Lapisan | Isi | Tempat | Retensi |
|---|---|---|---|
| Log aplikasi (DB) | `audit_logs` (berantai hash): akses rekam medis, perubahan data, login | PostgreSQL produksi | 365 hari |
| Log integrasi | `satusehat_api_logs`, outbox SATUSEHAT | PostgreSQL produksi | 365 hari |
| Log sistem & API | Semua kontainer (Envoy/akses API, Auth, REST, Storage, fungsi edge, DB, Realtime, WA), journal systemd (sshd, sudo, cron, UFW), fail2ban, pantau, backup | Arsip harian terenkripsi → **server cadangan** 101.50.2.184 | **120 hari** (`SIMPAN_LOG_HARI`) |

Di server produksi, log mentah tetap dirotasi (Docker 5 × 20 MB per kontainer, journal 7 hari, arsip harian 14 hari). Salinan terpusat yang menjadi rujukan audit ada di server cadangan.

## 2. Alur

1. **00:20 WIB**: `infra/vps/bin/log-harian.sh` di produksi mengumpulkan log hari sebelumnya (00:00–24:00 WIB).
   - Isinya dikemas, diberi manifest SHA-256 dan ringkasan jumlah baris per sumber.
   - Arsip dienkripsi age ke kunci publik pemilik menjadi `/opt/dentiva/backup/log-YYYYMMDD.tar.age`.
   - Teks polos hanya ada di RAM (`/dev/shm`) selama proses.
2. **02:30 WIB**: `infra/vps/cadangan/tarik-backup.sh` di server cadangan menarik arsip itu ke `/opt/dentiva/cadangan/log/`.
   - Arah tarik dipakai, dengan kunci `rrsync -ro`. Jadi bila server produksi dibobol, penyerang tidak bisa menghapus atau mengubah log yang sudah tersalin.
   - Status gagal bila arsip log terbaru berumur lebih dari 30 jam. `penjaga.sh` membaca status ini dan mengirim WA ke PIC.
3. Log memuat data pribadi (IP, email login), maka selalu terenkripsi. **Kunci pembuka hanya ada di laptop pemilik** (`~/.ssh/dentiva_backup`).

## 3. Membuka arsip untuk investigasi

Lakukan di laptop pemilik, lalu hapus salinan teks polos setelah selesai:

```bash
scp -i ~/.ssh/dentiva_vps dentiva@101.50.2.184:/opt/dentiva/cadangan/log/log-20261222.tar.age .
age -d -i ~/.ssh/dentiva_backup log-20261222.tar.age | tar -xz
cd log-20261222 && sha256sum -c manifest.sha256 && cat ringkasan.tsv
grep -h "Failed password\|Invalid user" sistem/journal.log      # contoh: percobaan SSH
```

## 4. Bukti pemasangan (23 Des 2026)

- Arsip 16–22 Des 2026 dibuat: 7 arsip, 1,1–1,7 MB per hari, 64–100 ribu baris dari 17 sumber.
- Semua arsip sudah tertarik ke server cadangan. Sidik SHA-256 di produksi dan di server cadangan identik.
- Uji buka arsip 22 Des dengan kunci pemilik: manifest cocok 17/17, tanpa galat pengumpulan.
- Cron: produksi `20 0 * * * log-harian.sh`; server cadangan `30 2 * * * tarik-backup.sh`.
