# Penyelidikan KV1 — Pemakai `payments.jumlah_bayar` & Dampak Pemicu `payment_receipts`

- Peneliti: Agen Peneliti 3 (read-only) · Tanggal: 2026-11-29

## Ringkasan Temuan
1. **Satu-satunya jalur tulis aktif dari UI** adalah `paymentService.saveVisitPayment` → RPC `save_visit_payment` (`20261011170000_kasir_lengkapi_tagihan.sql:2–114`). `createPayment`/`updatePayment` langsung tidak dipanggil UI.
2. **Pola penulisan yang terjadi di DB/UI:**
   - `INSERT` dengan `jumlah_bayar > total_bayar` (pembayaran tunai dengan kembalian): normal di kasir; `least(jumlah_bayar, total_bayar)` wajib dipakai agar kembalian tidak dianggap uang masuk.
   - `INSERT` diskon 100% (`total_bayar = 0, jumlah_bayar = 0, status = 'paid'`): `least(0,0) = 0`, tidak boleh membuat receipt Rp 0.
   - `UPDATE` menaikkan `jumlah_bayar` (`pending` → `partial` → `paid`): `save_visit_payment` menimpa `metode_pembayaran` dan `tanggal_pembayaran = now()` sehingga pada saat pelunasan, delta `new_net - old_net` akurat memakai metode & waktu pelunasan.
   - `UPDATE` non-nominal pada baris `'paid'` (`send-visit-notifications/index.ts:205` mengubah `wa_sent = true`): trigger wajib keluar cepat saat `delta = 0`.
   - `UPDATE` menurunkan `jumlah_bayar` / `status_pembayaran = 'cancelled'` pada baris `partial` (diizinkan karena `a_guard_paid_payment` hanya mengunci `OLD.status_pembayaran = 'paid'`): perlu definisi uang efektif `CASE WHEN status_pembayaran = 'cancelled' THEN 0 ELSE GREATEST(LEAST(COALESCE(jumlah_bayar,0), COALESCE(total_bayar,0)), 0) END` dan penolakan penurunan tanpa koreksi tercatat.
3. **Backfill pembayaran lama:** Wajib mencakup transaksi `partial` lama (bukan hanya `paid`) dengan `NOT EXISTS` agar idempoten; fallback `COALESCE(tanggal_pembayaran, created_at, now())`; izinkan semua 6 metode lama (`cash, transfer, qris, debit, credit, insurance`); `received_by` nullable (`COALESCE(NEW.processed_by, auth.uid())`) agar tes superuser tidak gagal.
4. **Interaksi dengan K3 (`treatment_plan_installment_payments`):** `bayar_cicilan_rencana` tidak menulis ke `payments` (hanya mencatat alokasi atas `biaya_tambahan` yang sudah dibayar via `payments`). Laporan kas KV1 **tidak boleh** menjumlahkan `payment_receipts` + `treatment_plan_installment_payments` secara bersamaan agar tidak terjadi hitung ganda.
