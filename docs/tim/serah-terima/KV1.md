# Serah Terima KV1 (Revisi F1–F4) — Buku Uang Masuk, Tutup Kasir Harian, & Umur Piutang

- **Agen:** Agen A · Koordinator
- **Cabang:** `antigravity/KV-keuangan-v2`
- **Berkas utama:**
  - `supabase/migrations/20261221090000_kv1_kasir_piutang.sql`
  - `supabase/tests/agent/kv1-kasir-piutang.test.mjs`

---

## 1. Ringkasan Revisi F1–F4

### F1 · Umur piutang memakai tanggal terbit tagihan (`p.created_at` WIB)
- **Masalah sebelumnya:** `report_ar_aging` memakai `coalesce(p.tanggal_pembayaran, p.created_at)`, sementara `save_visit_payment` menimpa `tanggal_pembayaran = now()` setiap kali pembayaran diperbarui, sehingga tagihan `partial` lama yang dicicil ulang tereset ke bucket `0-30`.
- **Pilihan desain:** Menggunakan `(p.created_at at time zone 'Asia/Jakarta')::date` untuk `tanggal_acuan` pada CTE `piutang_tagihan` maupun dasar `v_tagihan_bln` (collection ratio). Dipilih `p.created_at` (bukan `visits.tanggal_kunjungan`) karena tidak semua baris `payments` wajib memiliki `visit_id` (mis. tagihan langsung/pembelian), dan `created_at` tidak pernah ditimpa saat pembayaran diperbarui.
- **Verifikasi tes:** Tagihan dibuat 40 hari lalu (`partial`), diperbarui hari ini dengan tambahan bayar + `tanggal_pembayaran = now()` → sisa piutang tetap berada di bucket `31-60`.

### F2 · Anti piutang ganda termin K3 pada tagihan belum lunas (`payment_installment_claims`)
- **Masalah sebelumnya:** Kasir (A2) dapat memasukkan termin K3 ke `biaya_tambahan` pada tagihan `pending`/`partial`, sedangkan alokasi K3 baru terjadi saat `paid`. Akibatnya nominal yang sama muncul dua kali di `report_ar_aging` (`piutang_tagihan` + `piutang_cicilan`).
- **Solusi (Opsi a — tabel penanda + RPC, tanpa pencocokan teks):**
  - Tabel baru `public.payment_installment_claims (id, clinic_id, payment_id, installment_id, amount_idr, created_by, created_at, updated_at, unique (payment_id, installment_id))` dengan RLS baca `admin`/`resepsionis` dan `zz_audit_tenant_relations` (tulis hanya via RPC).
  - RPC `public.klaim_termin_tagihan(p_payment_id uuid, p_installment_id uuid, p_amount_idr numeric)` khusus peran `resepsionis` (nominal `0` menghapus klaim).
  - Pembersihan otomatis:
    1. Di `catat_penerimaan_pembayaran()`: saat `payments.status_pembayaran` berubah menjadi `'paid'` atau `'cancelled'`, seluruh klaim `payment_id` tersebut dihapus.
    2. Trigger `trg_k3_alokasi_bersihkan_klaim` (`AFTER INSERT ON public.treatment_plan_installment_payments`): menghapus klaim pasangan `(payment_id, installment_id)` saat alokasi K3 tercatat.
  - CTE `piutang_cicilan` di `report_ar_aging` mengurangi sisa termin dengan total klaim aktif dari tagihan `pending`/`partial`: `greatest(i.amount_due_idr - i.amount_paid_idr - coalesce(klaim_sum.diklaim, 0), 0)`.
- **Verifikasi tes:** Tagihan `pending` berisi termin Rp1.500.000 + `klaim_termin_tagihan` → total piutang tetap Rp1.500.000 (bukan Rp3.000.000); saat tagihan dibatalkan (`cancelled`), klaim otomatis hilang dan piutang kembali Rp1.500.000 di `piutang_cicilan`.

### F3 · Jendela waktu per shift pada `tutup_kasir` & batas tanggal `buka_kasir`
- **Masalah sebelumnya:** `tutup_kasir` menjumlahkan seluruh `payment_receipts` pada `shift_date` sehingga shift sore menghitung ulang penerimaan shift pagi.
- **Perbaikan:**
  - Tambah kolom `window_start timestamptz` dan `window_end timestamptz` pada `public.cashier_shifts` (disimpan saat tutup kasir dan dicatat ke `audit_logs` + return JSONB).
  - `window_start` = `max(closed_at)` dari shift tertutup sebelumnya di `(clinic_id, shift_date)`, atau awal hari WIB (`shift_date 00:00 WIB`) bila ini shift pertama.
  - `window_end` = `least(now(), akhir hari shift_date WIB)`.
  - Shift pertama memfilter `received_at >= window_start`; shift berikutnya memfilter `received_at > window_start` agar transaksi tepat pada batas tidak terhitung ganda.
  - `buka_kasir` membatasi `p_shift_date` ke hari ini atau kemarin (WIB).
- **Verifikasi tes:** Shift pagi (tunai Rp200.000) ditutup → shift sore (modal Rp150.000, tunai Rp300.000) → `expected_cash_idr` sore = Rp450.000 (bukan Rp650.000), `window_start` sore = `closed_at` pagi.

### F4 · Perlindungan riwayat kas `payment_receipts` saat `payments` dihapus
- **Hasil pemeriksaan hak hapus klien pada `public.payments`:**
  - Kebijakan RLS `payments_tulis_kasir_d` (`20261011160000_tahap2_hak_akses.sql:319`) mengizinkan peran `resepsionis` melakukan `DELETE` pada `public.payments`.
  - Trigger lama `a_guard_paid_payment` (`20261011130000_audit_keamanan_tahap1.sql:64–68`) hanya memblokir penghapusan pembayaran berstatus `'paid'`, sehingga pembayaran `'partial'` atau `'cancelled'` yang sudah menerima uang sebelumnya masih bisa dihapus dan diam-diam menghapus `payment_receipts` akibat `ON DELETE CASCADE`.
- **Perbaikan:**
  - Mengubah FK `payment_receipts.payment_id` menjadi `ON DELETE NO ACTION`.
  - Menambah trigger `trg_payments_cegah_hapus_berpenerimaan` (`BEFORE DELETE ON public.payments`) yang menolak penghapusan tagihan berpenerimaan selama kliniknya masih ada dengan pesan:
    `"Tagihan sudah menerima pembayaran; batalkan (status cancelled) agar tercatat sebagai koreksi."`
  - Pembersihan klinik sintetis (`payment_receipts` → `payments` → `clinics`) tetap berjalan normal.
- **Verifikasi tes:** Hapus satu tagihan `partial` berpenerimaan ditolak dengan pesan Indonesia tersebut; pembersihan klinik sintetis tetap berhasil bersih.

---

## 2. Perbaikan Lanjutan T1 & T2 (Tinjauan Ketua)

### T1 · `received_at` penerimaan memakai waktu nyata `now()`
- Di `catat_penerimaan_pembayaran()`, seluruh penerimaan dari klien (`auth.uid() IS NOT NULL`) maupun seluruh `UPDATE` (termasuk `tanggal_pembayaran` mundur) dan seluruh baris koreksi wajib memakai `received_at = now()`, sehingga uang yang diterima hari ini tidak pernah lolos ke jendela shift yang sudah ditutup atau periode gaji yang sudah final.
- Backfill historis tetap memakai `coalesce(p.tanggal_pembayaran, p.created_at, now())`, dan jalur seed superuser `INSERT` tanpa JWT (`auth.uid() IS NULL`) dipertahankan agar uji regresi K5 (`db:fase4`) tetap lulus 6/6 tanpa diubah.
- **Verifikasi tes:** Shift 1 ditutup jam X → tagihan diperbarui dengan `tanggal_pembayaran` mundur 2 hari + uang bertambah Rp100.000 → `received_at >= X` dan Rp100.000 terhitung saat shift 2 ditutup.

### T2 · Klaim termin bertahan saat tagihan `paid` sampai alokasi K3 tercatat
- Pemicu `catat_penerimaan_pembayaran()` kini hanya menghapus `payment_installment_claims` saat `status_pembayaran = 'cancelled'` (tidak lagi saat `'paid'`). Penghapusan otomatis setelah lunas ditangani oleh `trg_k3_alokasi_bersihkan_klaim` ketika `bayar_cicilan_rencana` benar-benar tercatat.
- `report_ar_aging` dan pengecekan sisa di `klaim_termin_tagihan` menghitung klaim dari tagihan berstatus `'pending'`, `'partial'`, dan `'paid'`.
- **Verifikasi tes:** Tagihan berisi termin Rp1.500.000 menjadi `paid` tanpa alokasi K3 → termin tidak muncul di piutang (`total_piutang_idr = 0`); setelah `bayar_cicilan_rencana` dijalankan → klaim terhapus dan termin berstatus `lunas`.

---

## 3. Catatan Perilaku F4 pada Alur Hapus Kunjungan (`visitService.deleteVisit` → `MedicalRecordForm.jsx`)
- Sejak F4, menghapus kunjungan yang tagihannya sudah menerima pembayaran (termasuk `partial`) akan ditolak di database oleh `trg_payments_cegah_hapus_berpenerimaan` (saat cascade delete `visits → payments`) dengan pesan:
  `"Tagihan sudah menerima pembayaran; batalkan (status cancelled) agar tercatat sebagai koreksi."`
- Hasil pemeriksaan kode (`apps/clinic/src/services/visitService.js:389–401` dan `apps/clinic/src/components/medical-record/MedicalRecordForm.jsx:545–553`): sebelumnya `MedicalRecordForm.jsx` menampilkan pesan galat database secara mentah (`toast.error('Gagal hapus kunjungan: ' + error)`).
- Tindak lanjut UI (paket UI KV4 oleh Agen C di `MedicalRecordForm.jsx` + tes Vitest): memetakan pesan penolakan F4 / pembayaran lunas menjadi pesan UI yang ramah bagi dokter/staf agar membatalkan tagihan melalui kasir terlebih dahulu alih-alih menghapus kunjungan.
