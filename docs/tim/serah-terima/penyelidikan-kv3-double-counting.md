# Penyelidikan KV3 — Investigasi Double-Counting Biaya & Usulan SSOT `report_pnl`

- Peneliti: Agen Peneliti 1 (read-only) · Tanggal: 2026-11-29

## Ringkasan Temuan
1. **`material_purchases` vs `expenses`:** Tidak ada trigger SQL maupun kode frontend (`MaterialPurchases.jsx`, `inventoryService.js`) yang otomatis menyalin `material_purchases` ke `expenses`. Namun secara operasional, `ai-assistant/agent.ts:284` mendorong pencatatan nota pembelian bahan ke **kedua** tabel sekaligus, dan `ai_cashflow_projection` (`20261009055012_ai_phase_cde_fix.sql:33–55`) menjumlahkan keduanya — **terbukti ada risiko double-counting**.
2. **`overhead_costs` / `treatment_cost_snapshot.overhead_allocated` vs `expenses`:** Secara teknis terpisah, tetapi secara akuntansi **100% tumpang tindih** (`overhead_costs` = anggaran tetap bulanan untuk Sewa/Utilitas/Gaji; `expenses` = realisasi aktual kategori yang sama). `treatment_cost_snapshot.total_modal` **tidak boleh** digabungkan dengan `expenses` di Laba Rugi.
3. **Pemakaian `expenses.sumber` saat ini:** Nilai valid (`20261215090000_k5_penggajian_fee_staf.sql:27–29`): `'manual'`, `'ai_nota'`, `'ai_agen'`, `'lab_gigi'` (dari K4 `catat_biaya_lab_ke_pengeluaran`), dan `'penggajian'` (dari K5 `finalisasi_payroll`). Belum difilter oleh laporan keuangan lama.
4. **Usulan Desain Single Source of Truth (SSOT) untuk `report_pnl` (KV3):**
   - **Uang Masuk (Cash Collections):** dari `payment_receipts` (KV1) dibandingkan dengan Tagihan/Production (`payments`).
   - **HPP Bahan:** `SUM(treatment_cost_snapshot.total_biaya_bahan)` (hanya bahan, bukan `total_modal`) dengan fallback `expenses (kategori = 'Bahan & Alat Habis Pakai')` bila snapshot = 0; eksklusikan kategori tersebut dari OPEX.
   - **HPP Lab Gigi:** `SUM(expenses.jumlah)` kategori `'Lab Gigi'` (eksklusikan dari OPEX); tampilkan `dental_lab_orders` tanpa `expense_id` hanya sebagai memo akrual.
   - **Biaya SDM (Jasa Medis, Gaji Pokok, Bonus):** dari `payroll_runs` periode yang `disetujui`/`dibayar` (atau label `"estimasi"` bila masih draft/belum disetujui), sambil **mengecualikan** baris `expenses` dengan `sumber = 'penggajian'` dari OPEX agar tidak terhitung ganda.
   - **Sewa & Operasional (OPEX):** `expenses` dengan `kategori NOT IN ('Bahan & Alat Habis Pakai', 'Lab Gigi')` dan `sumber <> 'penggajian'`. `overhead_costs` dan `material_purchases` tidak ditambahkan ke beban P&L.
