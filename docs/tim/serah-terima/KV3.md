# Serah Terima KV3 · Laba Rugi Klinik Gigi (P&L) & KPI Kesehatan Klinik (Backend)

- **Agen:** Agen B · Pengembang Backend KV3
- **Worktree / Cabang:** `D:\dentiva\antigravity-agen3` · `antigravity/KV3-backend`
- **Status:** KV3 backend siap ditinjau (UI KV3 menyusul di paket frontend).

---

## 1. Berkas Baru
1. `supabase/migrations/20261224090000_kv3_laba_rugi_kpi.sql`
2. `supabase/tests/agent/kv3-laba-rugi-kpi.test.mjs`
3. `docs/tim/serah-terima/KV3.md`

### Baris skrip `package.json` yang perlu ditambahkan Koordinator
Karena Agen B tidak mengubah `package.json`, mohon Koordinator menambahkan baris berikut pada `"scripts"` di `package.json` root:
```json
"db:kv3": "node --test supabase/tests/agent/kv3-laba-rugi-kpi.test.mjs"
```

---

## 2. Ringkasan Desain Tabel & RPC

### 2.1 Tabel `public.clinic_kpi_thresholds`
- Primary key `clinic_id` (1 baris per klinik, isolasi tenant penuh + trigger `zz_audit_tenant_relations`).
- Menyimpan 7 nilai ambang KPI (`numeric(5,2)`, validasi `0..100`):
  - `collection_ratio_min_pct` (default `98.00`)
  - `bahan_ratio_max_pct` (default `8.00`)
  - `lab_ratio_max_pct` (default `10.00`)
  - `sdm_ratio_max_pct` (default `45.00`)
  - `overhead_ratio_max_pct` (default `65.00`)
  - `case_acceptance_min_pct` (default `80.00`)
  - `aging_lancar_min_pct` (default `75.00`)
- RLS aktif: `SELECT` khusus `admin` klinik sendiri; penulisan hanya melalui RPC `public.simpan_ambang_kpi(...)` (mencatat `audit_logs` aksi `KPI_THRESHOLDS_UPDATED`).

### 2.2 RPC `public.report_pnl(p_start date default null, p_end date default null) returns jsonb`
- Khusus `admin` (`42501`), `security definer set search_path = ''`, bebas PHI, zona waktu `Asia/Jakarta` (WIB).
- Menerapkan **3 Aturan Sumber Tunggal (SSOT) Ketua (LANJUTAN-1)**:
  1. **HPP Bahan (all-or-nothing per periode):**
     - Bila `SUM(treatment_cost_snapshot.total_biaya_bahan) > 0` → `hpp.bahan_idr = snapshot` (`basis_bahan = 'snapshot_tindakan'`), dan seluruh pengeluaran `'Bahan & Alat Habis Pakai'` dikeluarkan dari operasional serta masuk `memo.pembelian_stok_bahan_idr`.
     - Bila `snapshot = 0` → `hpp.bahan_idr = SUM(expenses kategori 'Bahan & Alat Habis Pakai')` (`basis_bahan = 'pengeluaran_stok'` atau `'kosong'`), tetap dikeluarkan dari operasional.
     - `material_purchases` dan `treatment_cost_snapshot.overhead_allocated` **tidak pernah** ditambahkan ke beban P&L.
  2. **Biaya SDM (Jasa Medis Dokter, Gaji Tim, Bonus & Penyesuaian):**
     - Ada `payroll_runs` `'disetujui'`/`'dibayar'` pada rentang bulan → `basis_sdm = 'payroll_disetujui'`, `is_estimasi = false`, seluruh pengeluaran kategori `'Gaji'` / sumber `'penggajian'` (termasuk manual) dikeluarkan dari operasional dan masuk `memo.pengeluaran_gaji_idr`.
     - Tidak ada payroll disetujui tetapi ada pengeluaran `'Gaji'` → `basis_sdm = 'pengeluaran_gaji'`, `is_estimasi = false`, dikeluarkan dari operasional.
     - Hanya ada payroll `'draft'` dan pengeluaran `'Gaji'` = 0 → `basis_sdm = 'estimasi_payroll_draft'`, `is_estimasi = true`.
  3. **Lab Gigi & Operasional:**
     - HPP Lab dari pengeluaran `'Lab Gigi'` / sumber `'lab_gigi'` (dikeluarkan dari operasional). Order lab tanpa `expense_id` masuk `memo.order_lab_belum_dicatat_idr`.
     - Operasional hanya pengeluaran di luar `'Bahan & Alat Habis Pakai'`, `'Lab Gigi'`, `'Gaji'`, dan sumber `'penggajian'`/`'lab_gigi'`, dirinci per kategori. `overhead_costs` tidak pernah ditambahkan ke P&L.
  4. **Catatan Basis untuk Owner (`catatan_basis`):**
     - Disusun 100% dalam bahasa awam pemilik klinik tanpa istilah teknis (`payment_receipts`, `treatment_cost_snapshot`, `payroll_runs`, `OPEX`, `COGS`, `cash-basis`, `accrual`, `SQL`).

### 2.3 RPC `public.report_kpi(p_start date default null, p_end date default null) returns jsonb`
- Khusus `admin` (`42501`), memanggil `public.report_pnl` dan `public.report_ar_aging` sebagai sumber tunggal (SSOT).
- Mengembalikan 7 indikator kesehatan klinik (`collection_ratio`, `rasio_bahan`, `rasio_lab`, `rasio_sdm`, `rasio_overhead`, `case_acceptance`, `komposisi_aging_lancar`) lengkap dengan `nilai_persen`, `target_persen`, `status_lampu` (`hijau`/`kuning`/`merah`/`netral`), penjelasan singkat, dan catatan acuan umum.

### 2.4 RPC `public.simpan_ambang_kpi(...) returns jsonb`
- Khusus `admin` (`42501`), validasi 7 ambang `0..100` (`22023`), upsert ke `public.clinic_kpi_thresholds`, dan mencatat `audit_logs` (`FINANCE`, `KPI_THRESHOLDS_UPDATED`, `LOW`).

---

## 3. Hasil Pengujian
Dijalankan pada worktree `D:\dentiva\antigravity-agen3` (cabang `antigravity/KV3-backend`) sambil memegang kunci berat `D:\dentiva\.kunci-berat` secara atomik:
- `npm run db:smoke`: **247 lulus, 0 gagal** (termasuk `20261224090000_kv3_laba_rugi_kpi.sql`)
- `node --test supabase/tests/agent/kv3-laba-rugi-kpi.test.mjs`: **6/6 lulus** (termasuk regresi SEDANG-1 anti-overflow numerik persentase >10.000%)
- `node --test supabase/tests/agent/kv0-profitabilitas.test.mjs`: **3/3 lulus**
- `node --test supabase/tests/agent/kv1-kasir-piutang.test.mjs`: **10/10 lulus**
- `node --test supabase/tests/agent/kv2-penggajian-v2.test.mjs`: **8/8 lulus**
- `node --test supabase/tests/agent/fase4-penggajian.test.mjs`: **6/6 lulus**
- **Total suite PGlite:** **32/32 lulus, 0 gagal** (durasi ~23,4 detik)

Ringkasan angka manual yang terverifikasi di `kv3-laba-rugi-kpi.test.mjs`:
- Klinik A (SSOT penuh): uang masuk Rp 100.000.000 (tagihan Rp 105.000.000), HPP bahan snapshot Rp 6.500.000 (`memo.pembelian_stok_bahan_idr` Rp 9.000.000), HPP lab Rp 8.000.000 (`memo.order_lab_belum_dicatat_idr` Rp 1.500.000), laba kotor Rp 85.500.000 (85,50%), SDM payroll disetujui Rp 38.000.000 (`memo.pengeluaran_gaji_idr` Rp 40.000.000 gabungan penggajian + manual), operasional Rp 15.000.000 (`overhead_costs` & `material_purchases` tidak ikut), laba bersih owner Rp 32.500.000 (32,50%).
- 7 KPI Klinik A (ambang default → kustom): `collection_ratio` 95,24% (`kuning` → `hijau` setelah ambang 90%), `rasio_bahan` 6,50% (`hijau`), `rasio_lab` 8,00% (`hijau`), `rasio_sdm` 38,00% (`hijau`), `rasio_overhead` 67,50% (`kuning` → `hijau` setelah ambang 70%), `case_acceptance` 80,00% (`hijau`, 2 draft diabaikan), `komposisi_aging_lancar` 100,00% (`hijau`).
- Klinik B (fallback): `basis_bahan = 'pengeluaran_stok'` (Rp 5.000.000), `basis_sdm = 'pengeluaran_gaji'` (Rp 12.000.000), laba bersih owner Rp 9.000.000, piutang nol → `komposisi_aging_lancar` 100,00% (`hijau`).

---

## 4. Catatan & Pertanyaan untuk Ketua (Temuan Di Luar Izin Antigravity — TIDAK DIUBAH)
Sesuai penyelidikan Agen D (`spesifikasi-kv3.md`) dan batas izin §0 butir 4, dua temuan hitung-ganda berikut **tidak diubah** oleh Antigravity dan mohon dijadwalkan perbaikan oleh Ketua pada cabang terpisah:
1. **`supabase/functions/ai-assistant/agent.ts` (baris 284):** instruksi agen AI mendorong pencatatan nota pembelian bahan ke `material_purchases` dan `expenses` sekaligus. Di luar izin karena berada di bawah `supabase/functions/**`.
2. **`supabase/migrations/20261009055012_ai_phase_cde_fix.sql` (baris 33–55, fungsi `ai_cashflow_projection`):** menjumlahkan `material_purchases` dan `expenses` secara bersamaan sehingga berisiko hitung ganda pada proyeksi arus kas AI. Di luar izin karena merupakan berkas migrasi lama.
