# Tinjauan Silang Perbaikan T1–T3 (Commit `9f99495`)

- **Peninjau:** Agen D · Peneliti & Penguji Silang (read-only)
- **Tanggal:** 2026-11-30
- **Commit Ditinjau:** `9f99495` (`D:\dentiva\antigravity-agen2`)
  - `supabase/migrations/20261221090000_kv1_kasir_piutang.sql`
  - `supabase/migrations/20261222120000_kv2_penggajian_cash_basis.sql`
  - `supabase/tests/agent/kv1-kasir-piutang.test.mjs`, `supabase/tests/agent/kv2-penggajian-v2.test.mjs`
  - `docs/tim/serah-terima/KV1.md`, `docs/tim/serah-terima/KV2.md`
- **Status Umum:** **Baik — T1 & T2 lulus bersih; T3 memiliki 1 temuan sedang (potensi false positive saat ada koreksi dalam periode yang sama pada tagihan yang punya DP periode lalu).**

---

## 1. Ringkasan Per Item

| Item | Status | Ringkasan |
|---|---|---|
| **T1 · `received_at = now()`** | ✅ Lulus | Klien (`auth.uid() IS NOT NULL`) dan seluruh `UPDATE` selalu memakai `now()`; seed superuser `INSERT` tanpa JWT tetap menghormati `tanggal_pembayaran` sehingga `db:fase4` kompatibel 100%. |
| **T2 · `payment_installment_claims` bertahan saat `paid`** | ✅ Lulus | Klaim tidak lagi terhapus prematur saat `paid`; hanya terhapus saat `cancelled` atau alokasi K3 tercatat (`trg_k3_alokasi_bersihkan_klaim`). `report_ar_aging` & `klaim_termin_tagihan` konsisten memasukkan status `'paid'`. |
| **T3 · `koreksi_lintas_periode` di `hitung_payroll_periode`** | ⚠️ 1 Temuan Sedang, 1 Minor | Bebas PHI, bebas multiplikasi baris (`GROUP BY payment_id` + `LATERAL array_agg(DISTINCT)`), namun filter `source = 'koreksi'` belum memperhitungkan neto penerimaan periode berjalan (`SUM(amount_idr) < 0`). |

---

## 2. Daftar Temuan Rinci

### [SEDANG-1 · T3] Potensi *false positive* di `koreksi_lintas_periode` bila tagihan ber-DP bulan lalu menerima pelunasan + koreksi salah ketik pada bulan yang sama
- **Lokasi:** `20261222120000_kv2_penggajian_cash_basis.sql:769–783`
- **Detail:**
  - Di `payroll_rincian()`, CTE `receipt_agg` menjumlahkan seluruh `payment_receipts` periode berjalan (`kasir` + `koreksi`) dan memproses `payment_id` yang memiliki **`SUM(amount_idr) > 0`**.
  - Sementara di `hitung_payroll_periode()` (T3), CTE `koreksi_pr` memfilter `where pr.source = 'koreksi' and pr.amount_idr < 0` tanpa menjumlahkan penerimaan `source = 'kasir'` di periode yang sama.
  - **Skenario pemicu:** Pasien bayar DP Rp500.000 di November (masuk payroll Nov). Di Desember, kasir menginput pelunasan Rp1.000.000 (`kasir`, salah ketik) lalu langsung mengoreksi turun menjadi Rp500.000 (`koreksi = -500.000`).
    - Neto penerimaan Desember untuk `payment_id` ini = `+1.000.000 - 500.000 = +500.000` (sudah dipotong otomatis di `receipt_agg` Desember!).
    - Namun `koreksi_pr` tetap melaporkan `delta_idr = -500.000` di `koreksi_lintas_periode` karena tagihan ini pernah masuk payroll November — berisiko membuat admin memotong manual gaji staf untuk koreksi yang sebenarnya sudah terserap di Desember.
- **Rekomendasi (Perbaikan ringkas 3 baris SQL):**
  - Hitung neto seluruh `payment_receipts` periode ini per `payment_id` tanpa membatasi `source = 'koreksi'` pada `WHERE`, lalu pakai `HAVING sum(pr.amount_idr) < 0 AND bool_or(pr.source = 'koreksi')` (dengan `sum(pr.amount_idr)` sebagai `delta_idr`). Dengan begitu, `koreksi_lintas_periode` menjadi **komplemen persis** dari `receipt_agg` (`HAVING sum > 0`): hanya porsi negatif neto yang memang tidak terserap bulan ini yang dilaporkan.

### [MINOR-1 · T3] `koreksi_lintas` ikut mencocokkan `payroll_runs` periode lalu yang masih berstatus `'draft'`
- **Lokasi:** `20261222120000_kv2_penggajian_cash_basis.sql:796–799`
- **Detail:** `prun_prev.period_month < v_period` tidak memfilter `prun_prev.status in ('disetujui', 'dibayar')`. Jika payroll bulan lalu masih draft, admin tetap mendapat peringatan (perilaku konservatif, tidak berbahaya).

### [MINOR-2 · T1] Catatan jalur `service_role` (`auth.uid() IS NULL`) pada `INSERT`
- **Lokasi:** `20261221090000_kv1_kasir_piutang.sql:149–153`
- **Detail:** Jalur `if tg_op = 'INSERT' and auth.uid() is null` sangat tepat untuk menjaga kompatibilitas seed historis (`db:fase4`). Sebagai catatan operasional, bila suatu saat ada Edge Function (`service_role`) yang menyisipkan pembayaran baru, pastikan fungsi itu mengisi `tanggal_pembayaran = now()` (atau membiarkannya `null`) agar tidak salah tanggal shift.
