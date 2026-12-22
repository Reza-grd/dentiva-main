# LAPORAN UJI PEMULIHAN BENCANA (DISASTER RECOVERY) — GLADI DARI BACKUP OFFSITE
**PT DENTIVA TEKNOLOGI NUSANTARA**
Nomor: [ISI]/LDR/DTN/XII/2026 · Tanggal uji: 22 Desember 2026

---

## 1. Ringkasan
Pada 22 Desember 2026, Dentiva menjalankan gladi pemulihan basis data produksi dari **backup harian terenkripsi yang diambil dari server cadangan offsite**. Server cadangan berada di penyedia lain di Indonesia. Pemulihan dilakukan ke PostgreSQL bersih yang terisolasi.

Gladi **lolos**:
- tidak ada galat pemulihan;
- jumlah tabel dan baris **identik** dengan saat backup dibuat;
- hak akses (ACL) dan kebijakan RLS **utuh**;
- **seluruh** nilai terenkripsi (data pasien, rekam medis, NIK tenaga kesehatan) **berhasil dibuka** di salinan pulih.

Gladi ini menindaklanjuti temuan 1 dan 2 laporan uji DR 11 Oktober 2026: backup offsite belum ada, dan pemulihan dari backup harian belum pernah diuji penuh.

## 2. Lingkup dan tujuan
- **Sistem:** basis data PostgreSQL produksi, yaitu skema `public`, `private`, `platform`, `supabase_migrations`, serta tabel `auth` dan `storage` yang dicadangkan.
- **Tujuan:**
  - membuktikan backup offsite bisa diunduh, dibuka dengan kunci pemilik, dan dipulihkan;
  - memastikan keutuhan data, hak akses, dan kunci enkripsi ikut pulih;
  - mengukur waktu pemulihan basis data.
- **Di luar lingkup:** pemasangan ulang layanan lengkap (Auth, Storage, fungsi edge, DNS). Jalur ini sudah terbukti pada gladi 11 Oktober 2026 (dua kali dari nol, RTO ±40 menit) memakai `pulihkan-ke-vps.sh`.

## 3. Lingkungan
| | |
|---|---|
| Server produksi | VPS Hostinger (pusat data Indonesia), Supabase self-hosted, PostgreSQL `supabase/postgres:17.6.1.136` |
| Server cadangan offsite | Jagoan Hosting (Indonesia, penyedia berbeda); menarik backup setiap hari pukul 02.30, retensi 60 hari |
| Kunci pembuka backup | Kunci age milik pemilik, hanya ada di laptop pemilik; server tidak bisa membuka backup-nya sendiri |
| Target pemulihan | Kontainer PostgreSQL bersih dengan image yang sama, **tanpa jaringan** (`--network none`), data di tmpfs, dihapus setelah uji |
| Skrip | `backup-harian.sh` → `tarik-backup.sh` (server cadangan) → buka di laptop → `uji-pulih-db.sh` |

## 4. Pelaksanaan
| No | Tahap | Hasil |
|---|---|---|
| 1 | Backup harian dijalankan (19.57 WIB) dengan skrip produksi yang sama seperti jadwal malam | `dentiva-20261222-1957.tar.age`, 3,8 MB, 116 tabel / 673 baris |
| 2 | Server cadangan menarik backup dengan skrip terjadwalnya | 14 backup database tersimpan; hash SHA-256 sama di server cadangan dan laptop |
| 3 | Backup diunduh dari **server cadangan** (bukan dari produksi) lalu dibuka di laptop pemilik | Dekripsi berhasil, 11 berkas utuh |
| 4 | Pemulihan `lengkap.dump` ke PostgreSQL bersih terisolasi | **0 galat**, ±2 detik |
| 5 | Cocokkan jumlah baris per tabel dengan `hitungan.tsv` (kueri yang sama dengan saat backup) | **116/116 tabel, 673/673 baris, selisih 0** |
| 6 | Cocokkan sidik hak akses (`acl-sidik.sql`) dengan `sidik-acl.tsv` | **Identik** |
| 7 | Periksa kebijakan RLS | 347 kebijakan; 0 tabel `public` tanpa RLS; migrasi terakhir `20261229090000` |
| 8 | Buka semua nilai terenkripsi tanpa menampilkan isinya | **35 dari 35 nilai terbuka** (pasien, kunjungan, versi rekam medis, NIK tenaga kesehatan) |
| 9 | Pembersihan | Kontainer dihapus; berkas uji di server di-*shred*; salinan di laptop dihapus |

Gladi pertama memakai backup pukul 01.30. Hasilnya juga lolos (116 tabel / 397 baris identik), tetapi backup itu belum berisi data terenkripsi karena pasien uji baru dibuat sore hari. Karena itu backup 19.57 dibuat dan gladi diulang, agar kunci enkripsi ikut teruji.

## 5. Hasil terhadap target
| Ukuran | Target | Hasil |
|---|---|---|
| RPO (data hilang) | ≤ 24 jam | Backup harian 01.30 + salinan offsite 02.30 → maksimal ±24 jam |
| Waktu pulih basis data (unduh offsite → terverifikasi) | — | **±35 detik** (ukuran data saat ini) |
| RTO layanan lengkap (bencana nyata) | ≤ 6 jam | Diperkirakan 1–3 jam: VPS baru + `pulihkan-ke-vps.sh` (±40 menit pada gladi Okt) + DNS |
| Keutuhan | Baris, hak akses, enkripsi cocok | **Cocok seluruhnya** |

## 6. Temuan dan tindak lanjut
| No | Temuan | Tindakan | Penanggung jawab | Target |
|---|---|---|---|---|
| 1 | Pemulihan basis data ke image Supabase polos memerlukan dua peran bawaan (`supabase_realtime_admin`, `supabase_functions_admin`). Pada server lengkap, keduanya dibuat oleh kontainer realtime dan functions | Peran dibuat otomatis di `uji-pulih-db.sh` | PIC Keamanan | Selesai |
| 2 | `/dev/shm` milik akun server dikosongkan systemd saat sesi SSH terakhir ditutup (RemoveIPC), sehingga gladi manual yang memakai `/dev/shm` gagal | Gladi memakai folder `~/dr-uji` (izin 700) yang di-*shred* setelah uji. Backup terjadwal tidak terdampak | PIC Keamanan | Selesai |
| 3 | Kunci age hanya dipegang pemilik (temuan 4 laporan Okt) | Simpan salinan kunci di dua tempat aman terpisah dan tunjuk pemegang cadangan | Direktur Utama | [TANGGAL] |
| 4 | RPO masih ≤ 24 jam | Pertimbangkan arsip WAL ke server cadangan (target ≤ 15 menit) | PIC Keamanan | Q1 2027 |

## 7. Kesimpulan
Backup harian Dentiva **terbukti dapat dipulihkan dari lokasi offsite** dengan data, hak akses, dan kunci enkripsi yang utuh. Gladi berikutnya dijadwalkan bulanan (Januari 2027) dengan `infra/vps/bin/uji-pulih-db.sh` dan dicatat di `docs/backup-dr.md` §4.

Rujukan: `docs/backup-dr.md`, `06-laporan-uji-dr-2026-10-11.md`, `infra/vps/bin/uji-pulih-db.sh`.

---

| Pelaksana | Mengetahui |
|---|---|
| &nbsp;<br>&nbsp;<br>[NAMA]<br>PIC Keamanan Informasi | &nbsp;<br>&nbsp;<br>[NAMA]<br>Direktur Utama |
