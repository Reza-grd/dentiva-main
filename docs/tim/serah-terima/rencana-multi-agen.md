# Rencana Kerja Multi-Agen (§0.9) — Bagian 1 (B3–B5) & Penyelidikan Bagian 2 (KV1–KV3)

- Koordinator: Antigravity (worktree `D:\dentiva\antigravity-gabungan`, cabang `antigravity/B2-B5`)
- Tanggal: 2026-11-29
- Batas worktree aktif: maksimal 2 (`antigravity-gabungan` + `antigravity-agen2`), satu kunci berat bersama (`D:/dentiva/.kunci-berat`).

## Pembagian Tugas & Kepemilikan Berkas

| Agen | Worktree / Cabang | Paket | Berkas yang Boleh Disentuh | Berkas Terlarang (Khusus Koordinator) |
|---|---|---|---|---|
| **Koordinator** | `D:\dentiva\antigravity-gabungan` (`antigravity/B2-B5`) | B2 (selesai) → **B3 → B4**, merge B5, lalu Bagian 2 (`antigravity/KV-keuangan-v2`) | `apps/clinic/src/services/treatmentPlanService.js`, `components/treatment-plan/**`, `services/dentalLabService.js`, `components/lab/**`, integrasi `App.jsx`, `Sidebar.jsx`, `PaymentForm.jsx`, `PatientDetail.jsx`, `SchedulePage.jsx`, `docs/tim/serah-terima/**` | — |
| **Agen 2 (Pengembang B5)** | `D:\dentiva\antigravity-agen2` (`antigravity/agen2-B5`, dari ujung B2 `antigravity/B2-B5`) | **B5 · Penggajian & Fee Staf** | **Hanya** berkas baru/khusus payroll: `apps/clinic/src/services/payrollService.js`, `apps/clinic/src/components/payroll/**`, `apps/clinic/src/utils/payrollSlipPdf.js`, dan tes Vitest baru `apps/clinic/src/test/payroll*.test.jsx` | Dilarang menyentuh `App.jsx`, `Sidebar.jsx`, `SettingsPage.jsx`, `MedicalRecordForm.jsx`, `package.json`, `supabase/**`. Catat kebutuhan integrasi rute/menu/dropdown asisten di `docs/tim/serah-terima/catatan-integrasi-B5.md` untuk digabungkan Koordinator. |
| **Peneliti 1 (Read-only)** | Tanpa worktree baru | Penyelidikan KV3 (double-counting biaya) | Read-only; hasil disimpan Koordinator di `docs/tim/serah-terima/penyelidikan-kv3-double-counting.md` | Tidak mengubah berkas apa pun |
| **Peneliti 2 (Read-only)** | Tanpa worktree baru | Penyelidikan KV2 (penandaan pasien recall datang) | Read-only; hasil disimpan Koordinator di `docs/tim/serah-terima/penyelidikan-kv2-recall.md` | Tidak mengubah berkas apa pun |
| **Peneliti 3 (Read-only)** | Tanpa worktree baru | Penyelidikan KV1 (pemakai `payments.jumlah_bayar`) | Read-only; hasil disimpan Koordinator di `docs/tim/serah-terima/penyelidikan-kv1-payments.md` | Tidak mengubah berkas apa pun |

## Aturan Sinkronisasi
1. Semua proses berat (`npm ci`, `vitest`, `vite build`, Playwright, PGlite) wajib memegang `D:/dentiva/.kunci-berat` dan langsung melepasnya setelah selesai.
2. Setelah Agen 2 selesai dan lulus Vitest B5 di cabangnya, Koordinator melakukan `git merge --no-ff antigravity/agen2-B5`, menyambungkan rute/menu di `App.jsx`/`Sidebar.jsx` serta dropdown `asisten_staff_id`, lalu menjalankan gerbang mutu penuh B5.
