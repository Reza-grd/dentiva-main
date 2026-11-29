# Prompt Antigravity — LANJUTAN 3: perbaikan gerbang rilis Fase 1–4 (MENDESAK, kecil)

> Salin seluruh blok di bawah ke Antigravity. Aturan §0 prompt GABUNGAN tetap berlaku. Kerjakan **sebelum** melanjutkan KV.

---

Ketua menjalankan gerbang rilis pada `origin/antigravity/B2-B5` @ `07d6bea`. Hasil: lint 0 error, build OK, seluruh suite DB lulus. **Vitest masih punya 2 tes yang gagal**, sehingga rilis ke `main` tertahan.

Catatan: Vitest wajib dijalankan dengan env CI. Tanpa env ini, 21 berkas gagal palsu:
`VITE_SUPABASE_URL=https://ci-placeholder.supabase.co VITE_SUPABASE_ANON_KEY=ci-placeholder-anon-key npx vitest run`

## H1 · `src/test/financialDashboard.test.jsx` gagal: "Unable to find text: Laba rugi ringkas" (regresi B3/B4)
- Penyebab: `FinancialDashboard.jsx` sekarang merender `TreatmentPlanReceivablesCard` (B3-6) dan `AdminLabCostsTable` (B4-7). Tes lama tidak me-mock `treatmentPlanCaseService` maupun `dentalLabService`, dan tidak membungkus komponen dengan `ToastProvider`. Akibatnya muncul "useToast must be used within ToastProvider" dan render gagal.
- Produksi **aman**, karena `main.jsx` sudah membungkus aplikasi dengan `ToastProvider`. Jadi ini perbaikan tes, bukan perbaikan komponen.
- Perbaikan: tambahkan `vi.mock` untuk kedua service (mengembalikan data kosong yang valid) dan bungkus render dengan `ToastProvider`. Alternatifnya, mock kedua komponen anak. **Jangan** menghapus atau melemahkan assertion lama.

## H2 · `src/test/aiDentiGuide.test.jsx` gagal: tautan `?tab=notifications` tidak ada (sisa B1-4)
- Penyebab: B1-4 (`0e0bc8f`) menghapus tab "Notifikasi" yang mati dari `SettingsPage.jsx`, tetapi Eira masih menautkannya:
  - `src/utils/dentiGuide.js:69` (`id: 'tab-notifikasi'`, `to: '/admin/pengaturan?tab=notifications'`).
  - `src/test/fixtures/dentiTrainingV4.js:37` (`'buka notifikasi'`).
- Keputusan Ketua: alihkan ke tab yang benar-benar mengatur pengingat pasien, yaitu `?tab=whatsapp`.
  - Label: `'Pengaturan › WhatsApp (pengingat)'`.
  - `where`: `'Pengaturan → tab WhatsApp'`.
  - Alias `notifikasi` dan `pengaturan notifikasi` tetap dipertahankan supaya ucapan pengguna lama tetap dikenali.
  - Perbarui fixture dengan cara yang sama.
  - Bila `id: 'tab-whatsapp'` sudah ada, **gabungkan** aliasnya ke entri itu dan hapus entri `tab-notifikasi`, supaya tidak ada duplikat.
- Jangan mengubah `aiDentiGuide.test.jsx`.

## Selesai bila
1. Vitest penuh (dengan env CI di atas) menghasilkan **0 berkas gagal dan 0 tes gagal**. Laporkan angka "Test Files" dan "Tests".
2. `npm run lint` menghasilkan 0 error, dan `npm run build` OK.
3. Ada dua commit kecil (`fix(test): …` untuk H1, `fix(eira): …` untuk H2), lalu push ke `antigravity/B2-B5`. Setelah itu merge ke `antigravity/KV-keuangan-v2`.
4. Kirim laporan singkat: "Gerbang rilis B2–B5 hijau", beserta hash commit.

Hanya boleh menyentuh berkas `apps/clinic/src/**`. Jangan menyentuh migrasi atau `supabase/**`.
