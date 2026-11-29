# Prompt Antigravity — B1 · Perbaikan audit sisi antarmuka

> Salin seluruh blok di bawah ke Antigravity.

---

Anda adalah anggota tim **Antigravity** di proyek Dentiva (EMR klinik gigi). Ketua tim adalah Claude. Tugas Anda paket **B1**: memperbaiki temuan audit 29 Nov 2026 yang berada **di sisi antarmuka saja** (`apps/clinic/src/**`). Semua jawaban dan laporan ditulis dalam Bahasa Indonesia.

## 0. Aturan wajib (baca dulu, jangan dilanggar)
1. Baca `docs/tim/03-aturan-kerja-tim.md` dan evaluasi Ketua di `D:\dentiva\dentiva.co.id-main\docs\tim\evaluasi-audit-antigravity-2026-11-29.md` (baca saja dari jalur absolut itu; berkas ini belum ada di `origin/main`).
2. **Folder kerja sendiri.** Jangan bekerja di `D:\dentiva\dentiva.co.id-main`, dan jangan `git checkout/switch` di sana. Buat worktree sekali dari folder utama:
   ```bash
   git fetch origin
   git worktree add D:/dentiva/antigravity-B1 -b antigravity/B1-perbaikan-audit origin/main
   ```
   **Jangan membuat junction/symlink `node_modules`** ke folder lain, karena pernah menghapus folder utama. Jalankan `npm ci` di worktree Anda sendiri, dan hanya sambil memegang kunci berat (poin 5).
3. **Dilarang mengubah:**
   - `supabase/**` (migrasi, functions, tes), `infra/**`, `.github/**`, `.env*`, `marketing/**`, `.claude/**`, dan `apps/clinic/dist-video/**`.
   - `git worktree remove/prune`, menghapus berkas di luar cakupan tugas, `git push` ke `main`/`console`, dan *force-push*.
4. **Sebelum setiap commit**, jalankan `git branch --show-current` dan pastikan hasilnya `antigravity/B1-perbaikan-audit`. Commit kecil, satu topik per commit. Push hanya ke cabang Anda: `git push origin antigravity/B1-perbaikan-audit`.
5. **Kunci proses berat (RAM laptop 7,8 GB, sesi lain sedang lomba).** `npm ci`, `vitest`, `vite build`, dan Playwright hanya boleh dijalankan sambil memegang kunci:
   ```bash
   mkdir D:/dentiva/.kunci-berat 2>/dev/null && echo "antigravity $(date '+%H:%M') <perintah>" > D:/dentiva/.kunci-berat/pemilik && echo DAPAT || cat D:/dentiva/.kunci-berat/pemilik
   # jalankan perintahnya, lalu SELALU lepaskan:
   rm -rf D:/dentiva/.kunci-berat
   ```
   Bila kunci dipakai sesi lain, tunggu sampai folder itu hilang, lalu coba lagi. Jangan pernah menghapus kunci milik orang lain.
6. Jangan menambah dependensi baru. Jangan menonaktifkan RLS, CSP, atau pemeriksaan peran. Jangan mengirim data pasien ke layanan mana pun.
7. **Fitur dikte suara memang sengaja ditunda pemilik.** Jangan disentuh atau dibangun ulang.

## 1. Tugas (kerjakan berurutan; masing-masing satu commit)

**B1-1 · MED-1: bersihkan data sensitif sesi saat keluar.** `apps/clinic/src/contexts/AuthContext.jsx`
- Di `signOut()` dan di jalur sesi hilang/kedaluwarsa, hapus semua kunci `sessionStorage` berawalan `Dentiva_draft_rm_` dan riwayat chat Eira/AI yang tersimpan di `sessionStorage`/`localStorage` (cari kuncinya dengan grep).
- Buat helper kecil `bersihkanDataSesi()` di `src/utils/` dan pakai di semua jalur keluar.
- Tambah tes Vitest.

**B1-2 · BottomNav admin.** `components/common/BottomNav.jsx`
- Ganti `Jadwal` → `/admin/jadwal-dokter` dan `Keuangan` → `/admin/laporan`.
- Periksa semua path di BottomNav terhadap `App.jsx` untuk setiap peran. Tambah tes yang memastikan setiap path ada di daftar rute.

**B1-3 · Dashboard dokter.** `components/dashboard/DoctorDashboard.jsx`
- Label "Pasien Bulan Ini" harus sesuai dengan datanya.
- Sparkline 7 hari harus memakai data nyata (jumlah kunjungan per hari, dari service yang sudah ada; jangan membuat query/tabel baru). Bila tidak ada data, tampilkan keadaan kosong. Jangan memakai angka palsu.

**B1-4 · Pengaturan klinik.** `components/settings/SettingsPage.jsx`
- **Tujuh pengaturan mati** (`timezone`, `currency`, `language`, `emailNotif`, `smsNotif`, `appointmentReminder`, `paymentReminder`) yang hanya disimpan ke `localStorage`: sembunyikan dari UI, dan hapus jalur simpan `Dentiva_clinic_settings`. Jangan membuat kolom DB baru. Catat di laporan mana yang layak dihidupkan nanti.
- **Tab Keamanan:** hapus tombol "Segera Hadir". Ganti dengan ringkasan singkat dan tautan ke `/profil` (bagian Keamanan Akun: 2FA & perangkat masuk), karena fiturnya sudah ada di `profile/KeamananAkun.jsx`.
- **Tab Data & Cadangan:** hapus kontrol nonaktif dan typo kelas `bg-gray-305`/`dark:bg-gray-705`. Ganti dengan keterangan jujur: "Cadangan otomatis harian dikelola Dentiva di server. Hubungi dukungan untuk pemulihan." Sembunyikan tombol global "Simpan Pengaturan" di tab yang tidak punya isian.
- **Pemantauan SATUSEHAT (persiapan HIGH-1):** di `services/satusehatService.js`, ubah `getOutboxLogs()` dari `select('*')` menjadi daftar kolom eksplisit **tanpa `payload`**: `id, resource_type, status, attempt_count, last_attempt_at, next_retry_at, last_error, satusehat_resource_id, trigger_source, related_visit_id, created_at, updated_at` (sesuai `packages/supabase/src/database.types.ts`; **jangan** `payload`, `related_patient_id`, `triggered_by`). Pastikan UI pemantauan tidak memakai `payload`. (Ketua mengubah RLS/view di backend secara terpisah.)

**B1-5 · Kasir: alamat kwitansi.** `components/payment/PaymentForm.jsx`
- `handlePrintInvoice` memakai alamat tetap `'Jl. Raya Tg. Morawa No. 123…'` dan cabang `'PUSAT'`. Ambil alamat dari `settings.clinic_address` (ClinicSettingsContext). Bila kosong, jangan tampilkan baris alamat.
- Kartu baca-saja admin juga menulis "Dentiva CLINIC". Ganti dengan `settings.clinic_name`.

**B1-6 · Sandi sementara staf disamarkan.** Modal tambah staf (cari `admin-create-user` di `components/`)
- Kolom sandi sementara memakai `type="password"` dengan tombol mata untuk menampilkan.
- Tambah validasi klien minimal 8 karakter dengan huruf dan angka. Server tetap divalidasi Ketua.

**B1-7 · Tombol "Buat dengan AI" di Recall tidak terjangkau.** Halaman recall resepsionis (cari `recall` di `components/`)
- Tombol hanya muncul bila `isAdmin`, padahal rute `/resepsionis/recall` hanya untuk resepsionis.
- Ubah syaratnya agar mengikuti hak fitur AI klinik (`usePermission().hasFeature(...)`/status AI yang sudah dipakai halaman lain), bukan peran admin.
- Bila ternyata alasan pembatasannya adalah keamanan (misalnya fungsi AI menolak resepsionis), **jangan diubah**. Laporkan saja ke Ketua.

## 2. Gerbang mutu sebelum serah terima
- Semua langkah ini dijalankan sambil memegang kunci berat:
  - `npm run lint` dan tes Vitest yang relevan **lulus**.
  - `npm run build -w @dentiva/clinic` lulus.
- Uji manual di build sintetis/dev untuk setiap perubahan, lalu ambil tangkapan layar terang dan gelap, desktop 1440 dan mobile 375.
- Diff hanya menyentuh berkas yang disebut di atas (ditambah tes dan helper baru).
- Buat laporan serah terima `docs/tim/serah-terima/B1.md` memakai templat di `docs/tim/03` §4, termasuk daftar centang gerbang mutu dan pertanyaan untuk Ketua.

## 3. Penyerahan
Push cabang `antigravity/B1-perbaikan-audit` (tanpa PR ke main). Lalu kirim ringkasan ke pemilik: daftar commit, hasil tes, lokasi tangkapan layar, dan hal yang belum selesai. Ketua yang meninjau, menggabungkan, dan men-deploy.
