# Prompt Antigravity — LANJUTAN 11: Penguatan kontrol asesmen keamanan SATUSEHAT (maks. 4 agen)

> **Urutan:** kerjakan setelah laporan gabungan L8+L9 terkirim. L11 **lebih penting dari L10**: bila agen terbatas, dahulukan L11 AG-1..AG-3, lalu L10.
>
> Aturan LANJUTAN-4 §2 tetap berlaku. **Dilarang:**
> - menyentuh `supabase/**`, `main`, atau worktree Ketua;
> - menjalankan apa pun di VPS. Semua skrip server **dijalankan pemilik**, jadi tugas Anda menulis skrip, uji lokal, dan panduan;
> - menaruh IP, nomor WA, kunci, atau token di berkas mana pun. Semua lewat berkas `.env` di server (izin 600) atau argumen;
> - memakai data pasien produksi.
>
> Cabang: `antigravity/penguatan-asesmen`, dibuat dari `main` terbaru.

## 0. Konteks
Asesmen keamanan "Template Vendor SaaS" SATUSEHAT memiliki 5 kontrol teknis bernilai 1 yang harus naik ke 2. Analisisnya ada di `D:\dentiva\dentiva.co.id-main\marketing\satusehat-rme\06-asesmen-keamanan-ANALISIS.md`.
- Kontrol #22 (database) dikerjakan Ketua di cabang `fitur/keamanan-asesmen-22`, migrasi `20261228090000_pantau_akses_rekam_medis.sql`:
  - `public.catat_akses_rekam_medis(p_patient_id uuid, p_jenis text)`, dengan `p_jenis` ∈ `lihat | cetak | ekspor | unduh`. Bisa dipanggil `authenticated`. Mengembalikan void dan diam bila pasien bukan milik klinik.
  - `private.deteksi_akses_massal(p_menit int=60, p_ambang_pasien int=50, p_ambang_ekspor int=5)` mengembalikan `clinic_id, kode_klinik, user_id, peran, jumlah_pasien, jumlah_ekspor`. Fungsi ini hanya untuk psql di server.
- Infrastruktur VPS ada di `infra/vps/`: README, `docker-compose.dentiva.yml`, `Caddyfile`, dan `bin/pantau.sh`. Pelajari gaya skrip yang sudah ada: bahasa Indonesia, `set -uo pipefail`, mode `--uji`, dan tanpa rahasia.

## 1. Tugas

**AG-1 · #21 Logging terpusat ≥ 90 hari**
- Tambahkan log akses JSON di `Caddyfile` → `/var/log/caddy/akses.log` (volume baru di compose), dengan `roll_size 50MiB`, `roll_keep_for 2160h` (90 hari), dan `roll_keep 1000`.
  - **Wajib saring data:** hapus header `Authorization`, `Apikey`, dan `Cookie`, serta ganti seluruh query string (`request>uri` setelah `?`) dengan `?[disaring]`. Query PostgREST bisa berisi nama pasien atau NIK.
  - Gunakan filter bawaan Caddy (`format filter`), tanpa plugin.
- `infra/vps/bin/simpan-log-harian.sh` (cron 00:15 WIB):
  - setiap kontainer inti (daftar yang sama dengan `pantau.sh`) → `docker logs --since 24h --timestamps` → `/opt/dentiva/log/<kontainer>/<YYYY-MM-DD>.log.gz`;
  - folder berizin 700 dan berkas 600; hapus berkas berumur > 90 hari;
  - tulis status ke `/opt/dentiva/log/terakhir.txt` (`OK …` / `GAGAL …`).
  - Mode `--uji` hanya mencetak rencana.
- Ubah `pantau.sh` agar memberi peringatan bila `terakhir.txt` berumur > 36 jam atau berisi GAGAL.
- Ubah `backup-harian.sh` agar ikut menyertakan `/opt/dentiva/log` dan `/var/log/caddy`. Perhatikan ukurannya dan tulis perkiraannya di README.
- README: tabel lokasi log, lama simpan, cara membaca (`zcat … | grep`), dan perintah pasang yang dijalankan pemilik.

**AG-2 · #4 IP allowlist SSH**
- `infra/vps/bin/batasi-ssh.sh` dengan dua bentuk pemakaian:
  - `--izinkan <IP/CIDR>[,…] [--tailscale]`;
  - `--cabut-batas`.
- **Wajib anti-terkunci:**
  1. Tolak dijalankan bila IP sesi SSH saat ini (`$SSH_CLIENT`) tidak termasuk daftar.
  2. Sebelum mengubah ufw, jadwalkan pemulihan otomatis 10 menit, yaitu kembali ke aturan "22 terbuka", lewat `systemd-run --on-active=600`.
  3. Setelah mengubah, minta pemilik membuka sesi SSH **baru** dari terminal lain, lalu menjalankan `batasi-ssh.sh --konfirmasi`, yang membatalkan pemulihan.
  4. Simpan salinan `ufw status numbered` sebelum perubahan.
- Opsi `--tailscale`: tambahkan langkah pasang Tailscale di README, lalu izinkan 22 hanya dari `100.64.0.0/10` dan IP darurat. Sertakan pertimbangan untung/rugi dibanding IP tetap, karena IP rumah/seluler pemilik bisa berubah.
- Console dan API **tetap publik**. Hanya port 22 yang dibatasi.
- Uji: shellcheck + uji kering (`--uji`) yang mencetak perintah ufw tanpa menjalankannya.

**AG-3 · #22 Pemantauan akses data sensitif (aplikasi + server)**
- **Aplikasi (`apps/clinic`):** panggil `supabase.rpc('catat_akses_rekam_medis', { p_patient_id, p_jenis })` saat:
  - halaman detail pasien atau rekam medis dibuka (`lihat`);
  - cetak rekam medis/resume/surat (`cetak`);
  - ekspor data pasien (`ekspor`);
  - unduh berkas klinis atau media pasien (`unduh`).
- Aturan pemanggilan:
  - Satu helper `catatAksesRekamMedis()` di `apps/clinic/src/lib/…`.
  - Fire-and-forget: kegagalan tidak boleh mengganggu layar dan tidak boleh memunculkan toast.
  - Hindari pemanggilan ganda dari StrictMode atau render ulang dengan memakai `useEffect` yang bergantung pada `patientId`.
- Uji Vitest untuk helper dan minimal 2 layar.
- **Tampilkan di Log Aktivitas:** modul `akses_rekam_medis` dengan label "Membuka / Mencetak / Mengekspor / Mengunduh rekam medis".
- **Server (`pantau.sh`):** bagian baru setiap 5 menit memanggil:
  - `docker exec supabase-db psql -U postgres -tAc "select … from private.deteksi_akses_massal($MENIT,$AMBANG_PASIEN,$AMBANG_EKSPOR)"`;
  - nilai default 60/50/5 dan bisa diubah di `pantau.env`.
- Format peringatan WA, **tanpa identitas pasien**: "Akses rekam medis tidak wajar: akun <8 karakter awal user_id> (<peran>) klinik <kode_klinik> membuka <n> pasien / <m> cetak-ekspor dalam <MENIT> menit."
- Pembatasan peringatan memakai mekanisme anti-spam yang sudah ada (1 per jenis per 6 jam), dengan kunci per user_id.
- **Server, lapisan kedua dari log Caddy (AG-1):**
  - setiap 5 menit hitung permintaan `GET /rest/v1/patients*` dan tabel klinis (`visits`, `medical_history`, `patient_media`, `treatments`) **per IP** dalam 60 menit terakhir memakai `jq`;
  - peringatan bila melebihi `AMBANG_REST_PER_IP` (default 600) atau total `size` > `AMBANG_BYTES_PER_IP` (default 50 MB);
  - di pesan, IP ditampilkan tersamar `a.b.x.x`.

**AG-4 · #6 Staging + #9 uji penetrasi aktif**

**Keputusan pemilik (6 Des):** staging memakai proyek Supabase lab `bpbgqillwkuhknjqzyfi` **setelah demo lomba 8 Des 2026**.
- **Jangan menyentuh proyek lab sebelum 9 Des.**
- Penyiapan proyek lab (reset, migrasi, seed) dilakukan Ketua. Anda menyiapkan skrip dan dokumennya:
- `docs/keamanan/sop-05-lampiran-staging.md`:
  - arsitektur staging: proyek Supabase terpisah + Vercel Preview Environment `VITE_SUPABASE_URL` staging, khusus data fiktif;
  - cara menerapkan migrasi ke staging;
  - seed fixture dua klinik (A dan B), masing-masing manajer, dokter, dan resepsionis;
  - larangan data produksi.
- `scripts/pentest/` (Node, tanpa dependensi baru bila bisa):
  - **uji isolasi antar-klinik (IDOR/RLS)** memakai akun fixture klinik A terhadap data klinik B: semua tabel pasien/klinis lewat REST, RPC yang menerima `clinic_id`/`patient_id`, storage bucket klinis (URL ditandatangani milik B), dan edge function yang menerima id;
  - uji autentikasi: token kedaluwarsa, token klinik nonaktif, aal1 vs aal2, dan pembatasan login;
  - uji header keamanan dan CORS untuk `app.`/`console.`/`api.`;
  - keluaran tabel temuan (ID, OWASP, langkah, hasil, tingkat).
  - **Hanya boleh diarahkan ke URL staging** (tolak bila host = `api.dentiva.id`).
- `.github/workflows/zap-staging.yml`: OWASP ZAP baseline + API scan, hanya `workflow_dispatch`, target dari secret `STAGING_URL`, laporan sebagai artifact. Pakai action resmi `zaproxy/action-baseline` dengan versi dipin ke SHA.
- Kerangka laporan `docs/keamanan/laporan-pentest-aktif-2026-12.md`: metodologi (OWASP WSTG/ASVS L1), cakupan, dan tabel temuan kosong. **Jangan mengisi hasil sebelum uji benar-benar dijalankan.**

## 2. Validasi sebelum lapor
- `shellcheck` untuk semua skrip `.sh` baru/ubahan, serta uji `--uji` masing-masing (tempel keluarannya).
- `npm run test -w @dentiva/clinic` (env CI placeholder) dijalankan di pohon bersih, mengikuti aturan kunci berat.
- Untuk AG-3 bagian aplikasi: rebase ke cabang Ketua `fitur/keamanan-asesmen-22` **hanya bila** perlu tipe RPC. Bila tidak, panggil dengan `as never` dan beri catatan.

## 3. Laporan "Penguatan asesmen siap ditinjau"
- Daftar berkas dan commit.
- Keluaran uji kering setiap skrip.
- Langkah pasang di server **berurutan** untuk pemilik (salin-tempel), termasuk cara membatalkan.
- Perkiraan ukuran log per hari.
- Hal yang menunggu keputusan pemilik (staging).
