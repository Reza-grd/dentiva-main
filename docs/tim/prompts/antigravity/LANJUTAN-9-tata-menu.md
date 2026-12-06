# Prompt Antigravity — LANJUTAN 9: Tata ulang menu per peran (ringkas, lengkap, sistematis)

> Aturan LANJUTAN-4 §2 tetap berlaku. Frontend saja (`apps/clinic/**`). **Dilarang menyentuh `supabase/**`.** Panduan Eira di server (`ai-assistant/guide.ts`, `fast.ts`, `core.ts`) disesuaikan oleh Ketua setelah rilis.
>
> **Urutan dengan LANJUTAN-8:** `Sidebar.jsx` hanya boleh punya satu pemilik.
> - Bila LANJUTAN-8 sedang berjalan, kerjakan LANJUTAN-9 **di atas `antigravity/kepadatan-tampilan`** setelah Agen A L8 selesai menggabungkan, lalu kirim satu laporan gabungan.
> - Bila L8 belum dimulai, Agen A L8 juga memegang §2 di bawah.

---

## 1. Keputusan pemilik (5 Des)
1. **Recall Pasien bukan menu Manajer Klinik (admin).**
   - Recall adalah pekerjaan harian **resepsionis dan dokter**, dan berjalan sesuai **SOP klinik**, bukan urusan keuangan.
   - Hapus "Recall Pasien" dari menu admin. Rute `/admin/recall` dialihkan ke `/admin/pengaturan?tab=sop-recall`.
   - Admin tetap **menyusun SOP Recall** di Pengaturan (`SopRecallSettings`, tidak berubah), karena SOP adalah kebijakan klinik.
   - Di RecallPage, tautan "Atur SOP Recall" hanya muncul untuk admin, dan admin sekarang tidak membuka halaman itu lagi. Untuk dokter, tampilkan teks kecil: "SOP recall diatur Manajer Klinik di Pengaturan."
2. **Simulator Gaji masuk ke dalam Penggajian & Fee** sebagai sub-tab.
   - Tab: `Penggajian` · `Fee Dokter` (bila sudah terpisah) · `Simulator`.
   - Hapus menu "Simulator Gaji". `/admin/simulator` dialihkan ke `/admin/penggajian?tab=simulator`, dan `?tab=` harus bisa dibuka langsung.
3. **Susun ulang menu lain** supaya ringkas tanpa ada fitur yang hilang.

## 2. Susunan menu baru
Label grup memakai huruf kapital di awal saja, seperti sekarang.

**Manajer Klinik (admin): 16 → 12 item**

| Grup | Menu |
|---|---|
| Utama | Dashboard · Asisten AI |
| Klinik | Jadwal Dokter · Layar Antrean · Master Treatment |
| Keuangan | Laporan · Pengeluaran · Penggajian & Fee (tab Simulator) · Biaya & Modal |
| Mutu | Audit Klinis 5 RM |
| Sistem | Pengguna & Akses (tab **Kelola Pengguna** · **Log Aktivitas**) · Pengaturan |

- **Audit Log** pindah menjadi tab "Log Aktivitas" di "Pengguna & Akses".
  - `/admin/audit-log` dialihkan ke `/admin/pengguna?tab=log`.
  - `/admin/pengguna` tanpa tab membuka Kelola Pengguna.
  - Isi halaman AuditLogPage dipakai apa adanya; jangan menulis ulang logikanya.

**Dokter: tetap 10 item, dirapikan**

| Grup | Menu |
|---|---|
| Utama | Dashboard · Jadwal Hari Ini |
| Pasien | Data Pasien · Rekam Medis · Riwayat Kunjungan · Recall Pasien · Order Lab Gigi |
| Akun | Fee & Slip Gaji · Audit Klinis 5 RM · Profil Dokter |

**Resepsionis: 10 item, dikelompokkan sesuai alur kerja**

| Grup | Menu |
|---|---|
| Utama | Dashboard |
| Pasien | Daftar Pasien · Data Pasien · Riwayat Kunjungan · Recall Pasien |
| Layanan | Jadwal · Booking Online · Layar Antrean · Order Lab Gigi |
| Kasir | Pembayaran |
| Akun | Fee & Slip Gaji |

## 3. Wajib ikut disesuaikan (jangan sampai ada tautan mati)
Rujukan yang ditemukan Ketua:
- `App.jsx`: rute plus pengalihan lama `/admin/recall`, `/admin/simulator`, `/admin/audit-log`. Bookmark lama harus tetap jalan.
- `TopBar.jsx`: tautan ke `/admin/audit-log` dan `/admin/pengguna`.
- `tour/tourSteps.js`: langkah tur yang menunjuk `data-tur` menu lama, yaitu audit-log, pengguna, dan simulator. Pastikan tur admin tidak menunjuk menu yang sudah hilang.
- `utils/dentiGuide.js`, `utils/dentiPageHints.js`, `utils/dentiSkills.js`: tautan dan teks panduan Eira lokal untuk recall admin, audit log, simulator, dan pengguna.
- `OnboardingChecklist.jsx`: tautan `/admin/pengguna`.
- Pencarian `Ctrl K` / palet perintah, bila memakai daftar menu: semua halaman tetap bisa dicari, termasuk Simulator dan Log Aktivitas.
- `bottomNavRoutes.test.jsx` dan tes lain yang memeriksa daftar menu.

## 4. Tes & gerbang
- Tes baru `sidebarMenus.test.jsx`, untuk tiap peran:
  - urutan grup dan item sesuai §2;
  - admin **tidak** punya Recall Pasien atau Simulator Gaji;
  - dokter dan resepsionis punya Recall Pasien.
- Tes pengalihan: `/admin/recall`, `/admin/simulator`, dan `/admin/audit-log` mendarat di tujuan baru dengan tab yang benar.
- Tes tab Penggajian & Fee (`?tab=simulator`) dan Pengguna & Akses (`?tab=log`).
- Pemindaian: `grep` tidak menemukan lagi tautan langsung ke rute lama di luar pengalihan `App.jsx`.
- Vitest clinic lulus semua dan `vite build` lolos.
- `git diff --name-only origin/main...` hanya `apps/clinic/**` dan `docs/tim/penyelidikan/**`.

Laporan masuk ke laporan gabungan L8+L9 **"Kepadatan & tata menu siap ditinjau"**. Sertakan:
- tangkapan layar sidebar tiga peran pada 1280×720;
- daftar pengalihan;
- daftar berkas panduan Eira lokal yang diubah.
