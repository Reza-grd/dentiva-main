# Pembatasan Akses Administratif Berbasis IP (Asesmen Keamanan #4)

> Berlaku sejak 23 Desember 2026.

## 1. Komponen kritikal dan pembatasannya

| Komponen | Pembatasan |
|---|---|
| **SSH server produksi** (177.202.255.171) | Firewall UFW hanya mengizinkan port 22 dari **bastion** = server cadangan 101.50.2.184. Semua IP lain di-drop. SSH hanya dengan kunci, root dimatikan, fail2ban aktif. |
| **Bastion** (server cadangan 101.50.2.184, Indonesia) | SSH hanya dengan kunci, root dan sandi dimatikan, fail2ban aktif. |
| **Database PostgreSQL & Supabase Studio** | Tidak dibuka ke internet. Port-nya hanya di jaringan Docker dan `127.0.0.1`, diakses lewat terowongan SSH melalui bastion. |
| **Console operator** (`console.dentiva.id`) | Wajib MFA (aal2), akun operator aktif, dan pemeriksaan ulang di fungsi `console-api`. |
| **API publik** (`api.dentiva.id`) | Hanya port 80 (→ HTTPS) dan 443 yang terbuka. Endpoint admin Supabase ditolak (404/403, lihat laporan pentest PT-11). |

## 2. Cara masuk (laptop pemilik)

`~/.ssh/config`:

```
Host dentiva-cadangan 101.50.2.184
    HostName 101.50.2.184
    User dentiva
    IdentityFile ~/.ssh/dentiva_vps
    IdentitiesOnly yes

Host dentiva-utama 177.202.255.171
    HostName 177.202.255.171
    User dentiva
    IdentityFile ~/.ssh/dentiva_vps
    IdentitiesOnly yes
    ProxyJump dentiva-cadangan
```

Dengan konfigurasi ini, semua `ssh`/`scp`/`rsync` ke 177.202.255.171 otomatis lewat bastion, termasuk `deploy-functions.sh` dan `terapkan-migrasi.sh`.

**Darurat** (bastion mati): masuk lewat terminal browser di hPanel Hostinger, yang dilindungi login dan 2FA akun Hostinger. Bila perlu, buka sementara `sudo ufw allow from <IP-anda> to any port 22 proto tcp`, lalu hapus lagi setelah selesai.

## 3. Bukti pemasangan (23 Des 2026)

Aturan dipasang dengan pemulih otomatis 10 menit (`systemd-run … ufw allow 22/tcp`). Pemulih dibatalkan setelah semua uji lulus:

- SSH langsung dari laptop → *Connection timed out* (port 22 tertutup).
- SSH dan scp lewat bastion → berhasil (`SSH_CLIENT` = 101.50.2.184).
- Tarik backup + arsip log dari server cadangan → OK; `penjaga.sh` → OK.
- `terapkan-migrasi.sh` lewat bastion → OK.
- `app.dentiva.id`, `console.dentiva.id`, `api.dentiva.id` tetap melayani (80/443).

Log masuk SSH 7 hari sebelumnya hanya berasal dari server cadangan dan laptop pemilik, tanpa sistem otomatis lain yang terdampak.

UFW produksi sekarang:

```
80/tcp, 443/tcp, 443/udp   ALLOW  Anywhere (v4 & v6)
22/tcp                     ALLOW  101.50.2.184   # SSH hanya dari bastion
```
