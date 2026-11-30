# Serah Terima Paket KV0-UI — Antarmuka Laporan Profitabilitas Agregat

- **Tanggal:** 30 November 2026
- **Agen:** Agen C · Pengembang UI KV0 & KV1
- **Cabang:** `antigravity/KV-ui` (worktree `D:\dentiva\antigravity-gabungan`)
- **Kontrak Backend:** KV0 (`supabase/migrations/20261220090000_kv0_profitabilitas_agregat.sql`)
- **Status:** Selesai, teruji (Vitest + ESLint + Build), dan seluruh 4 tangkapan layar telah dibuka & diperiksa

---

## 1. Ringkasan Pekerjaan & Daftar Commit

| Commit | Berkas | Ringkasan |
|---|---|---|
| `04fed76` | `apps/clinic/src/services/costingService.js`, `apps/clinic/src/components/costing/ProfitabilityReport.jsx`, `apps/clinic/src/test/fixtures/kv0Kv1Fixtures.js`, `apps/clinic/src/test/profitabilityReportKv0.test.jsx` | Memigrasikan `costingService.getProfitabilityReport` agar memanggil RPC agregat `report_profitability_summary(p_start, p_end)` di server (tidak lagi membaca tabel mentah `treatment_cost_snapshot` / `visits` / `visit_treatments` yang diblokir RLS admin), memperbarui UI `ProfitabilityReport.jsx` (4 kartu ringkasan, grafik Top 5 margin, tabel agregat per tindakan terurut margin tertinggi dengan baris `Total`, filter tanggal awal–akhir dengan validasi rentang terbalik, keadaan kosong, dan ekspor PDF non-PHI), serta fixture bersama & tes Vitest. |
| `a4f8059` | `apps/clinic/src/test/fixtures/kv0Kv1Fixtures.js`, `apps/clinic/src/test/profitabilityReportKv0.test.jsx` | Menyelaraskan angka fixture KV0 100% dengan panduan Agen D (`docs/tim/penyelidikan/fixture-kv0-kv1.md`, periode `2026-12-01` s/d `2026-12-31`). |

---

## 2. Gerbang Mutu

- [x] **Vitest (`src/test/profitabilityReportKv0.test.jsx`):** **4/4 tes lulus** (panggilan RPC tanpa `.from()`, konsistensi angka kartu ringkasan = jumlah baris = `tfoot`, filter tanggal & validasi rentang terbalik, keadaan kosong).
- [x] **ESLint (`npm run lint -w @dentiva/clinic`):** **0 error** pada seluruh proyek.
- [x] **Build produksi & terisolasi (`vite build` & `vite build --mode desktop --outDir dist-e2e`):** **Lulus**.
- [x] **Batasan berkas:** Hanya menyentuh `apps/clinic/src/**` dan `docs/tim/serah-terima/KV0-UI.md`. Tanpa dependensi npm baru.

---

## 3. Bukti Visual & Pemeriksaan Angka Tangkapan Layar

Lokasi berkas: `apps/clinic/test-results/kv0-screenshots/`

| Tampilan | Terang 1440 | Terang 375 | Gelap 1440 | Gelap 375 | Status |
|---|---|---|---|---|---|
| Laporan Profitabilitas Agregat (Admin · `/admin/costing?tab=resep&sub=profit`) | `kv0-profitabilitas--light--desktop-1440.png` | `kv0-profitabilitas--light--mobile-375.png` | `kv0-profitabilitas--dark--desktop-1440.png` | `kv0-profitabilitas--dark--mobile-375.png` | Terverifikasi (dibuka via `read_file`) |

### Tabel Pemeriksaan Angka pada Tangkapan Layar (Fixture Resmi Agen D)

| Tindakan | Kategori | Trx / Qty | Pendapatan | Bahan | Overhead | Total Modal | Margin | Margin % |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| **Crown Zirconia** | Prostodonti | 1 / 1 | Rp 3.000.000 | Rp 600.000 | Rp 150.000 | Rp 750.000 | Rp 2.250.000 | 75,0% |
| **Tambal Komposit** | Konservasi | 2 / 3 | Rp 1.200.000 | Rp 180.000 | Rp 120.000 | Rp 300.000 | Rp 900.000 | 75,0% |
| **Scaling Ultrasonik** | Preventif | 2 / 2 | Rp 700.000 | Rp 50.000 | Rp 90.000 | Rp 140.000 | Rp 560.000 | 80,0% |
| **Cabut Gigi Dewasa** | Bedah Mulut | 1 / 1 | Rp 500.000 | Rp 50.000 | Rp 75.000 | Rp 125.000 | Rp 375.000 | 75,0% |
| **Total (`tfoot` & Kartu Ringkasan)** | **4 tindakan** | **6 / 7** | **Rp 5.400.000** | **Rp 880.000** | **Rp 435.000** | **Rp 1.315.000** | **Rp 4.085.000** | **75,65%** |

Verifikasi konsistensi manual:
- Pendapatan: `3.000.000 + 1.200.000 + 700.000 + 500.000 = 5.400.000` (cocok 100%).
- Modal: Bahan `880.000` + Overhead `435.000` = `1.315.000` = `750.000 + 300.000 + 140.000 + 125.000` (cocok 100%).
- Margin: `5.400.000 − 1.315.000 = 4.085.000` = `2.250.000 + 900.000 + 560.000 + 375.000` (cocok 100%).
- Margin %: `round(4.085.000 / 5.400.000 × 100, 2) = 75,65%` (cocok 100%).
- Tidak ada PHI (nama pasien, No. RM, diagnosis) yang tampil di layar maupun ekspor PDF.
