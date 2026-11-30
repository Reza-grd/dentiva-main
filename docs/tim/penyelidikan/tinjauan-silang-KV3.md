# Tinjauan Silang Backend KV3 — Laba Rugi (P&L) & KPI Klinik Gigi

- **Peninjau:** Agen D · Peneliti & Penguji Silang (read-only)
- **Tanggal:** 2026-11-30
- **Berkas Ditinjau (`D:\dentiva\antigravity-agen3`, cabang `antigravity/KV3-backend`, commit `55afbb2`):**
  - `supabase/migrations/20261224090000_kv3_laba_rugi_kpi.sql`
  - `supabase/tests/agent/kv3-laba-rugi-kpi.test.mjs`
  - `docs/tim/serah-terima/KV3.md`
- **Status Umum:** **Sangat solid — 100% patuh pada 3 aturan sumber tunggal Ketua (LANJUTAN-1), anti-PHI, isolasi tenant, & angka tes manual cocok 100%; ditemukan 2 temuan sedang yang sangat baik diperbaiki sebelum merge** (`numeric(6,2)` overflow pada awal bulan & keselarasan `p.created_at` F1).

---

## 1. Ringkasan Hasil Pemeriksaan Per Area

| Area | Status | Catatan Singkat |
|---|---|---|
| **3 Aturan Sumber Tunggal Ketua (LANJUTAN-1)** | ✅ Lulus 100% | Bahan all-or-nothing per periode (`snapshot_tindakan` vs `pengeluaran_stok`), SDM payroll disetujui mengeluarkan semua expense `'Gaji'` (sumber apa pun) ke memo, catatan basis bahasa awam bebas istilah teknis. |
| **Kesesuaian dengan `spesifikasi-kv3.md`** | ✅ Lulus 100% | Skema `clinic_kpi_thresholds`, 3 RPC (`report_pnl`, `report_kpi`, `simpan_ambang_kpi`), struktur JSONB, dan 7 KPI + logika lampu persis sesuai spesifikasi. |
| **Keamanan RLS, GRANT, Anti-PHI, Isolasi Tenant** | ✅ Lulus 100% | `clinic_kpi_thresholds` ber-RLS admin + `zz_audit_tenant_relations`; seluruh RPC `SECURITY DEFINER set search_path = ''`, `REVOKE` dari `public, anon`, hanya `admin` (`42501`), 0 field PHI. |
| **Ketahanan Tipe Data & Konsistensi F1** | ⚠️ 2 Temuan Sedang | Variabel rasio `numeric(6,2)` berisiko overflow di awal bulan (sewa besar vs kas kecil); `total_tagihan_idr` masih memakai `coalesce(tanggal_pembayaran, created_at)` alih-alih `p.created_at` (F1). |
| **Pencatatan Temuan Di Luar Izin di `KV3.md`** | ✅ Lulus 100% | `ai-assistant/agent.ts:284` dan `ai_cashflow_projection` (`20261009055012_ai_phase_cde_fix.sql:33–55`) tercatat jelas di `KV3.md` §4 tanpa mengubah `supabase/functions/**` atau migrasi lama. |
| **Verifikasi Manual Angka Tes PGlite** | ✅ Lulus 100% | Seluruh hitungan manual Klinik A (laba bersih Rp32,5 jt / 32,50%, 7 KPI) dan Klinik B (fallback bahan & gaji, laba bersih Rp9 jt, aging 100% hijau) terverifikasi cocok 100%. |

---

## 2. Daftar Temuan Rinci

### [SEDANG-1] Potensi *runtime error* `numeric field overflow` (`22003`) akibat `numeric(6,2)` pada variabel persentase
- **Lokasi:**
  - `20261224090000_kv3_laba_rugi_kpi.sql:99, 121` (`v_laba_kotor_pct`, `v_margin_bersih_pct`)
  - `20261224090000_kv3_laba_rugi_kpi.sql:457–463` (`v_n_coll` s/d `v_n_aging`)
- **Detail:** `numeric(6,2)` hanya menampung `-9999.99` sampai `9999.99`. Pada awal bulan (mis. tanggal 1–2), klinik sangat mungkin sudah membayar sewa ruko Rp15.000.000 sementara uang masuk baru Rp100.000 → `rasio_overhead = 15000.00%` dan `margin_bersih_persen = -14900.00%` → **PostgreSQL melempar error `22003: numeric field overflow` dan halaman P&L & KPI gagal dimuat!**
- **Rekomendasi (Perbaikan 1 menit):** Ubah deklarasi variabel rasio/persentase hasil perhitungan tersebut dari `numeric(6,2)` menjadi `numeric` (nilai tetap dibulatkan dengan `round(..., 2)`).

### [SEDANG-2] Inkonsistensi tanggal tagihan (`total_tagihan_idr`) terhadap revisi F1 di `report_ar_aging`
- **Lokasi:** `20261224090000_kv3_laba_rugi_kpi.sql:146`
- **Detail:** `report_pnl` memfilter `total_tagihan_idr` dengan `(coalesce(p.tanggal_pembayaran, p.created_at) at time zone 'Asia/Jakarta')::date between v_start and v_end`, sedangkan revisi F1 di `report_ar_aging` (`20261221090000_kv1_kasir_piutang.sql:761`) memakai `(p.created_at at time zone 'Asia/Jakarta')::date`. Karena `save_visit_payment` menimpa `tanggal_pembayaran = now()` saat tagihan lama dilunasi, angka `collection_ratio` pada `report_kpi` bisa berbeda dengan `collection_ratio_persen` pada `report_ar_aging` untuk periode bulan berjalan yang sama.
- **Rekomendasi:** Ubah baris 146 menjadi `and (p.created_at at time zone 'Asia/Jakarta')::date between v_start and v_end;` agar 100% konsisten dengan F1 `report_ar_aging`.

### [MINOR-1] Konsistensi filter `vt.clinic_id = cid` pada query snapshot bahan
- **Lokasi:** `20261224090000_kv3_laba_rugi_kpi.sql:151–157`
- **Detail:** Query sudah memfilter `v.clinic_id = cid` (aman secara tenant karena `zz_audit_tenant_relations`), namun menambahkan `and vt.clinic_id = cid` akan selaras dengan pola KV0 (`report_profitability_summary:56`).
