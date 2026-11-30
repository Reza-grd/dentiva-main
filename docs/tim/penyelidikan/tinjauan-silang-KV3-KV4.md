# Tinjauan Silang Gabungan Backend KV3 + KV4 (`antigravity/KV-keuangan-v2`)

- **Peninjau:** Agen D · Penguji Silang (read-only)
- **Tanggal:** 2026-11-30
- **Rentang Commit Ditinjau (`D:\dentiva\antigravity-agen2`):** `7b6941d..7a69d3e` (`55afbb2`, `ba9d48f`, `cd4deed`, `0f00e11`, `7a69d3e`)
- **Berkas Ditinjau (6 berkas baru, 0 modifikasi migrasi lama / file terlarang):**
  - `supabase/migrations/20261224090000_kv3_laba_rugi_kpi.sql`
  - `supabase/migrations/20261225090000_kv4_simulator_audit_5rm.sql`
  - `supabase/tests/agent/kv3-laba-rugi-kpi.test.mjs`
  - `supabase/tests/agent/kv4-simulator-audit.test.mjs`
  - `docs/tim/serah-terima/KV3.md` & `docs/tim/serah-terima/KV4.md`
- **Status Akhir:** **LULUS BERSIH (0 temuan kritis, 0 temuan sedang, 0 temuan minor)** — siap ditinjau Ketua.

---

## 1. Verifikasi 3 Fokus Utama Ketua

### 1.1 Anti Hitung Ganda Bahan & Gaji di P&L KV3 (3 Aturan Sumber Tunggal LANJUTAN-1)
- **HPP Bahan (all-or-nothing per periode):** ✅ Bila `SUM(treatment_cost_snapshot.total_biaya_bahan) > 0`, `hpp.bahan_idr = snapshot` (`basis_bahan = 'snapshot_tindakan'`) dan pengeluaran `'Bahan & Alat Habis Pakai'` dikeluarkan dari operasional serta masuk `memo.pembelian_stok_bahan_idr`. Bila snapshot = 0, fallback ke pengeluaran kategori tersebut (`pengeluaran_stok`). `material_purchases` dan `overhead_allocated` tidak pernah masuk beban P&L.
- **Biaya SDM (payroll vs pengeluaran `'Gaji'`):** ✅ Bila ada `payroll_runs` `'disetujui'`/`'dibayar'`, SDM 100% dari payroll (`payroll_disetujui`) dan seluruh `expenses` berkategori `'Gaji'` / sumber `'penggajian'` (termasuk input manual) dikeluarkan dari operasional dan masuk `memo.pengeluaran_gaji_idr`. Bila tidak ada payroll disetujui, fallback ke pengeluaran `'Gaji'` atau estimasi draft berlabel (`is_estimasi = true`).
- **Catatan basis untuk owner:** ✅ 100% bahasa awam tanpa istilah teknis (`payment_receipts`, `OPEX`, `COGS`, `cash-basis`, `accrual`, `SQL`, dsb.).
- **Verifikasi perbaikan `ba9d48f` (tindak lanjut tinjauan sebelumnya):**
  - ✅ Seluruh variabel persentase sudah diubah dari `numeric(6,2)` menjadi `numeric` (anti-overflow di awal bulan).
  - ✅ `total_tagihan_idr` memakai `(p.created_at at time zone 'Asia/Jakarta')::date` (100% selaras dengan F1 `report_ar_aging`).
  - ✅ Query snapshot bahan menambah `and vt.clinic_id = cid` (selaras dengan KV0).
- **Temuan di luar izin:** ✅ `ai-assistant/agent.ts:284` dan `ai_cashflow_projection` tercatat rapi di `KV3.md` §4 tanpa mengubah `supabase/functions/**` maupun migrasi lama.

### 1.2 Anti Kebocoran PHI ke Admin pada Audit 5 RM KV4
- **Tabel `public.clinical_audits`:** ✅ RLS ketat **hanya `dokter` dengan `users.is_medical_director = true`** pada klinik sendiri (`SELECT`, `INSERT`, `UPDATE`, tanpa `DELETE`). Admin, dokter biasa (non-PJ), resepsionis, anon, dan klinik lain melihat **0 baris**.
- **RPC `ringkasan_audit_klinis_admin`:** ✅ Hanya mengembalikan agregat bulanan (`period_month`, `jumlah_sampel`, `jumlah_selesai`, `rata_rata_skor`, 4 persentase kepatuhan) — **0 `visit_id`, 0 `patient_id`, 0 nama pasien, 0 nama dokter, 0 catatan klinis**.
- **Tabel `audit_logs`:** ✅ Baik `CLINICAL_AUDIT_GENERATED` maupun `CLINICAL_AUDIT_COMPLETED` hanya mencatat metadata non-PHI (`period_month`, `jumlah_sampel`, `audit_id`, `skor`, `status`).

### 1.3 Audit RLS, `SECURITY DEFINER`, `SET search_path = ''`, & `REVOKE`/`GRANT`

| Objek | RLS / `zz_audit_tenant_relations` | `SECURITY DEFINER` + `search_path = ''` | `REVOKE` / `GRANT` | Isolasi Peran & Klinik |
|---|---|---|---|---|
| `public.clinic_kpi_thresholds` | ✅ RLS + trigger tenant | — | ✅ `REVOKE ALL` anon/auth, `GRANT SELECT` auth | ✅ Admin klinik sendiri |
| `public.clinical_audits` | ✅ RLS + trigger tenant | — | ✅ `REVOKE ALL` anon/auth, `GRANT S/I/U` auth | ✅ Hanya dokter PJ klinik sendiri |
| `public.report_pnl(date, date)` | — | ✅ | ✅ `REVOKE` public/anon, `GRANT` auth | ✅ Admin (`42501`) |
| `public.report_kpi(date, date)` | — | ✅ | ✅ `REVOKE` public/anon, `GRANT` auth | ✅ Admin (`42501`) |
| `public.simpan_ambang_kpi(numeric × 7)` | — | ✅ | ✅ `REVOKE` public/anon, `GRANT` auth | ✅ Admin (`42501`) |
| `public.pilih_audit_acak(date)` | — | ✅ | ✅ `REVOKE` public/anon, `GRANT` auth | ✅ Dokter PJ (`42501`) |
| `public.simpan_hasil_audit_klinis(...)` | — | ✅ | ✅ `REVOKE` public/anon, `GRANT` auth | ✅ Dokter PJ (`42501`) |
| `public.ringkasan_audit_klinis_admin(int)` | — | ✅ | ✅ `REVOKE` public/anon, `GRANT` auth | ✅ Admin / Dokter PJ (`42501`) |
