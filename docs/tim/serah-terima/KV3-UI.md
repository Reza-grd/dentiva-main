# Serah Terima Paket KV3-UI — Antarmuka Laporan Laba Rugi & 7 KPI Klinik Gigi

- **Tanggal:** 30 November 2026
- **Agen:** Agen B · Pengembang UI KV3
- **Cabang:** `antigravity/KV3-ui` (worktree `D:\dentiva\antigravity-agen3`)
- **Kontrak Backend:** KV3 (`supabase/migrations/20261224090000_kv3_laba_rugi_kpi.sql` — `report_pnl`, `report_kpi`, `simpan_ambang_kpi`)
- **Status:** Selesai, teruji (Vitest + ESLint + Build), dan seluruh 4 tangkapan layar penuh (terang/gelap, 1440/375) telah dibuka & diverifikasi via `read_file`.

---

## 1. Berkas yang Ditambahkan / Diubah (Sesuai Batas Eksklusif)
1. `apps/clinic/src/services/pnlKpiService.js` — layanan RPC `report_pnl`, `report_kpi`, `simpan_ambang_kpi`, default ambang KPI, dan pemetaan label basis bahasa awam.
2. `apps/clinic/src/components/financial/LabaRugiKpiTab.jsx` — tab Laporan Laba Rugi berjenjang (waterfall) + 7 kartu KPI kesehatan klinik dengan indikator lampu aksesibel + modal pengaturan ambang KPI + filter periode (preset & tanggal bebas).
3. `apps/clinic/src/components/reports/LaporanPage.jsx` — menambahkan tab ke-4 `"Laba Rugi & KPI"` (`?tab=laba-rugi-kpi`) tanpa menimpa tab `keuangan`, `piutang`, maupun `tahunan`.
4. `apps/clinic/src/test/fixtures/kv3PnlKpiFixtures.js` — fixture resmi bersama dengan aritmetika 100% cocok (`pendapatan − HPP − SDM − operasional = laba bersih`).
5. `apps/clinic/src/test/pnlKpiKv3.test.jsx` — 6 tes Vitest (aritmetika fixture, kontrak RPC service, basis bahasa awam tanpa istilah teknis, memo anti hitung ganda, badge estimasi draft, 7 kartu KPI & modal simpan ambang, serta 4 tab `LaporanPage`).
6. `docs/tim/serah-terima/KV3-UI.md` — laporan serah terima ini.

---

## 2. Pemenuhan Ketentuan Wajib Ketua (UI KV3)
- **Basis ditampilkan jelas dalam bahasa awam tanpa istilah teknis:**
  - Lencana ringkas di atas laporan: `"Uang masuk = kas"`, `"HPP bahan dari catatan pemakaian per tindakan"` (atau `"HPP bahan dari pengeluaran pembelian bahan"`), dan `"Gaji dari daftar penggajian disetujui"` (atau `"Gaji dari catatan pengeluaran Gaji"` / `"Perkiraan dari draf penggajian (belum disetujui)"`).
  - Kotak catatan basis menampilkan penjelasan ramah pemilik klinik, serta lencana peringatan kuning `"Perkiraan (belum disetujui)"` bila SDM berasal dari draf penggajian.
- **Memo anti hitung ganda ditampilkan terpisah dan jelas:**
  - Bagian **"Catatan Informasi (Tidak Dihitung Dua Kali)"** menampilkan `Memo: Pembelian stok bahan`, `Memo: Pengeluaran Gaji`, dan `Memo: Order lab belum dicatat` beserta alasan mengapa dikeluarkan dari biaya operasional.
- **7 Kartu KPI & Modal Pengaturan Ambang:**
  - Menampilkan 7 kartu KPI dengan lampu indikator (`Sehat` / `Perlu Perhatian` / `Waspada` / `Belum Ada Data`), ikon + warna aksesibel, target (`≥`/`≤`), penjelasan singkat, dan catatan acuan umum.
  - Modal **"Atur Target Indikator"** memvalidasi input `0–100%`, menyimpan lewat `simpan_ambang_kpi`, mendukung reset acuan umum, dan memuat ulang laporan otomatis.
- **Bebas PHI:** Tidak ada nama pasien, No. RM, NIK, atau diagnosis pada tampilan maupun fixture.

---

## 3. Gerbang Mutu
- [x] **Vitest (`src/test/pnlKpiKv3.test.jsx`):** **6/6 tes lulus** (env CI placeholder).
- [x] **ESLint (seluruh berkas KV3-UI):** **0 error, 0 warning**.
- [x] **Vite Build (`vite build --outDir dist-e2e`):** **Lulus** (`LabaRugiKpiTab` chunk terpisah / lazy-loaded).
- [x] **4 Tangkapan Layar (Terang/Gelap × 1440/375):** Dibuka dan diperiksa langsung via `read_file`.

---

## 4. Bukti Visual & Verifikasi Aritmetika Tangkapan Layar

Lokasi berkas: `apps/clinic/test-results/kv3-screenshots/`

| Tampilan | Terang 1440 | Terang 375 | Gelap 1440 | Gelap 375 | Status |
|---|---|---|---|---|---|
| Tab Laba Rugi & KPI (`/admin/laporan?tab=laba-rugi-kpi`) | `kv3-laba-rugi-kpi--light--desktop-1440.png` | `kv3-laba-rugi-kpi--light--mobile-375.png` | `kv3-laba-rugi-kpi--dark--desktop-1440.png` | `kv3-laba-rugi-kpi--dark--mobile-375.png` | Terverifikasi via `read_file` |

### Verifikasi Aritmetika pada Tangkapan Layar (`KV3_PNL_APPROVED`, `2026-12-01` s/d `2026-12-31`)
| Pos Laporan | Nilai Tampil | Perhitungan Manual | Status |
|---|---:|---|:-:|
| **Uang Masuk (Basis Kas)** | **Rp 100.000.000** | Pembanding tagihan Rp 105.000.000 (selisih Rp 5.000.000) | Cocok |
| (-) Biaya Bahan Habis Pakai | -Rp 6.500.000 | Basis: catatan pemakaian per tindakan | Cocok |
| (-) Biaya Laboratorium Gigi | -Rp 8.000.000 | Total biaya langsung = `6.500.000 + 8.000.000 = 14.500.000` | Cocok |
| **= Laba Kotor** | **Rp 85.500.000** | `100.000.000 − 14.500.000 = 85.500.000` (`85,5%`) | Cocok |
| (-) Jasa Medis Dokter | -Rp 24.000.000 | — | Cocok |
| (-) Gaji & Tunjangan Tim | -Rp 12.000.000 | — | Cocok |
| (-) Bonus & Penyesuaian | -Rp 2.000.000 | Subtotal SDM = `24.000.000 + 12.000.000 + 2.000.000 = 38.000.000` | Cocok |
| (-) Sewa & Biaya Operasional | -Rp 15.000.000 | Sewa Rp 10.000.000 + Listrik Rp 3.000.000 + Pemasaran Rp 2.000.000 | Cocok |
| **= Laba Bersih Owner** | **Rp 32.500.000** | `100.000.000 − 14.500.000 − 38.000.000 − 15.000.000 = 32.500.000` (`32,5%`) | Cocok |
| Memo: Pembelian stok bahan | Rp 9.000.000 | Dikeluarkan dari biaya operasional (anti hitung ganda) | Cocok |
| Memo: Pengeluaran Gaji | Rp 40.000.000 | Dikeluarkan dari biaya operasional (anti hitung ganda) | Cocok |
| Memo: Order lab belum dicatat | Rp 1.500.000 | Informasi tagihan lab berjalan | Cocok |

### Verifikasi 7 Indikator KPI pada Tangkapan Layar
1. **Rasio Uang Masuk:** `95,24%` (Target ≥ `98,0%`) → `Perlu Perhatian` (kuning)
2. **Rasio Biaya Bahan:** `6,5%` (Target ≤ `8,0%`) → `Sehat` (hijau)
3. **Rasio Biaya Lab Gigi:** `8,0%` (Target ≤ `10,0%`) → `Sehat` (hijau)
4. **Rasio Biaya Dokter & Tim:** `38,0%` (Target ≤ `45,0%`) → `Sehat` (hijau)
5. **Rasio Total Beban Klinik:** `67,5%` (Target ≤ `65,0%`) → `Perlu Perhatian` (kuning)
6. **Tingkat Persetujuan Paket:** `80,0%` (Target ≥ `80,0%`) → `Sehat` (hijau)
7. **Piutang Lancar (0–30 Hari):** `100,0%` (Target ≥ `75,0%`) → `Sehat` (hijau)
