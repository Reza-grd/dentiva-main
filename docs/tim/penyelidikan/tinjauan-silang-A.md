# Tinjauan Silang Agen A — Backend KV1 (Revisi F1–F4)

- **Peninjau:** Agen D · Peneliti & Penguji Silang (read-only)
- **Tanggal:** 2026-11-30
- **Berkas Ditinjau (`D:\dentiva\antigravity-agen2`):**
  - `supabase/migrations/20261221090000_kv1_kasir_piutang.sql`
  - `supabase/tests/agent/kv1-kasir-piutang.test.mjs`
  - `docs/tim/serah-terima/KV1.md`
- **Status Umum:** **Baik — Lulus dengan beberapa catatan perbaikan sedang & minor** (tidak ada kebocoran PHI atau pelanggaran isolasi tenant; revisi F1–F4 sudah menjawab akar masalah utama secara solid).

---

## 1. Ringkasan Hasil Pemeriksaan Per Area

| Area | Status | Catatan Singkat |
|---|---|---|
| **F1 · `p.created_at` WIB di aging & collection ratio** | ✅ Baik (1 minor) | Tidak lagi tereset oleh `tanggal_pembayaran = now()`; catatan minor untuk query historis `p_as_of`. |
| **F2 · `payment_installment_claims` & `klaim_termin_tagihan`** | ⚠️ Perlu penguatan (1 sedang, 1 minor) | Anti piutang ganda bekerja & auto-cleanup bersih, namun `klaim_termin_tagihan` belum memvalidasi kesamaan `patient_id`, status paket aktif, dan batas akumulasi klaim lintas tagihan. |
| **F3 · `window_start`/`window_end` multi-shift & batas `buka_kasir`** | ⚠️ Perlu penguatan (1 sedang, 2 minor) | Multi-shift hari ini akurat; edge case shift kemarin yang ditutup lewat tengah malam dapat membuat `window_start > window_end`. |
| **F4 · `ON DELETE NO ACTION` + `cegah_hapus_tagihan_berpenerimaan`** | ✅ Baik (1 catatan) | Efektif mencegah hapus tagihan berpenerimaan; komentar SQL `kecuali cascade hapus klinik` perlu diselaraskan karena FK `NO ACTION` tetap mengharuskan hapus `payment_receipts` lebih dulu. |
| **RLS, GRANT, Anti-PHI, Isolasi Tenant** | ✅ Lulus | Semua tabel ber-RLS + `zz_audit_tenant_relations`; semua RPC `SECURITY DEFINER` + `set search_path = ''`; fungsi trigger di-`REVOKE` dari `authenticated`; `admin` menerima `daftar_piutang = []` tanpa PHI. |
| **Kualitas Tes PGlite (`kv1-kasir-piutang.test.mjs`)** | ⚠️ Perlu perbaikan (1 sedang) | Ditemukan tabrakan UUID (`F1A === ADMIN_A`, `F1P === PA`, `F2P === PB`) antar blok `test()`. |

---

## 2. Daftar Temuan Rinci

### [SEDANG-1] `klaim_termin_tagihan` tidak memvalidasi kecocokan pasien, status paket, dan total klaim lintas tagihan
- **Lokasi:** `20261221090000_kv1_kasir_piutang.sql:680–715`
- **Detail:**
  1. RPC memeriksa `v_pay.clinic_id = cid` dan `v_inst.clinic_id = cid`, tetapi **tidak** memeriksa bahwa `v_pay.patient_id` sama dengan `treatment_plan_cases.patient_id` milik termin tersebut (resepsionis secara tidak sengaja bisa menautkan termin Pasien X ke tagihan Pasien Y dalam klinik yang sama).
  2. RPC tidak memeriksa `c.status in ('disetujui', 'berjalan')` pada induk `treatment_plan_cases`.
  3. RPC hanya memeriksa `p_amount_idr <= v_sisa_inst` untuk pasangan `(payment_id, installment_id)` saat ini, belum menjumlahkan klaim aktif dari tagihan `pending`/`partial` lain atas `installment_id` yang sama, dan belum membatasi `p_amount_idr <= v_pay.total_bayar`.
- **Rekomendasi:**
  - `JOIN public.treatment_plan_cases c` saat memuat `v_inst`: validasi `c.status in ('disetujui', 'berjalan')` dan `(v_pay.patient_id is null or v_pay.patient_id = c.patient_id)`.
  - Validasi `total_klaim_lain + p_amount_idr <= v_sisa_inst` dan `p_amount_idr <= coalesce(v_pay.total_bayar, 0)`.

### [SEDANG-2] Edge case `tutup_kasir` (F3): `window_start` memakai `max(cs.closed_at)` alih-alih `max(cs.window_end)`
- **Lokasi:** `20261221090000_kv1_kasir_piutang.sql:442–453`
- **Detail:**
  - Jika Shift 1 untuk tanggal **kemarin** (`shift_date = v_today - 1`) baru ditutup pada hari ini (`closed_at > v_day_end`), lalu kasir membuka dan menutup Shift 2 untuk tanggal kemarin, maka:
    - `v_window_start = v_prev_closed_at` (sudah hari ini, `> v_day_end`)
    - `v_window_end = least(v_now, v_day_end) = v_day_end`
    - Akibatnya `v_window_start > v_window_end` (jendela waktu terbalik).
- **Rekomendasi:** Gunakan `select max(coalesce(cs.window_end, cs.closed_at)) into v_prev_closed_at` dan pastikan `v_window_start := least(coalesce(v_prev_closed_at, v_day_start), v_window_end)` (atau tolak buka shift baru untuk tanggal kemarin bila shift sebelumnya sudah mencapai `v_day_end`).

### [SEDANG-3] Tabrakan UUID antar tes di `kv1-kasir-piutang.test.mjs`
- **Lokasi:** `supabase/tests/agent/kv1-kasir-piutang.test.mjs:38, 43, 44, 537, 538, 583`
- **Detail:**
  - `F1A` (`...00a1`) **identik** dengan `ADMIN_A` (baris 38).
  - `F1P` (`...00e1`) **identik** dengan `PA` (baris 43).
  - `F2P` (`...00e2`) **identik** dengan `PB` (baris 44).
  - Di tes F1 (`baris 539–546`) dan F2 (`baris 591–594`), pemanggilan `siapkanKlinik` dan `insert into public.patients` memakai ulang primary key yang sudah dimasukkan di `before()`! Bila `db` masih menyimpan baris dari `before()`, ini akan gagal `duplicate key value violates unique constraint` (error `23505`).
- **Rekomendasi:** Ganti UUID pada tes F1 & F2 menjadi unik (mis. `...00f1`, `...00f2`, `...00f3`, `...00f4`).

### [MINOR-1] `report_ar_aging` pada `p_as_of` historis tidak memfilter `pr.received_at <= v_as_of`
- **Lokasi:** `20261221090000_kv1_kasir_piutang.sql:786–790`
- **Detail:** Subquery `pr_sum` menjumlahkan seluruh `payment_receipts` untuk `p.id` tanpa membatasi `(pr.received_at at time zone 'Asia/Jakarta')::date <= v_as_of`. Akurat untuk `p_as_of = hari ini`, tetapi bila dipanggil untuk tanggal masa lalu, pembayaran setelah `v_as_of` ikut mengurangi piutang.
- **Rekomendasi:** Tambahkan `and (pr.received_at at time zone 'Asia/Jakarta')::date <= v_as_of` pada `pr_sum` (opsional, tidak mendesak untuk snapshot hari ini).

### [MINOR-2] Komentar SQL di header & F4 sedikit usang
- **Lokasi:** `20261221090000_kv1_kasir_piutang.sql:19–21, 205`
- **Detail:**
  - Baris 19–21 masih menyebut *"pada shift_date WIB"* (teks sebelum F3), padahal implementasinya sudah berbasis jendela shift (`window_start..window_end`).
  - Baris 205 menyebut *"kecuali cascade hapus klinik"*, padahal FK `ON DELETE NO ACTION` pada `payment_receipts.payment_id` tetap mengharuskan penghapusan `payment_receipts` lebih dulu sebelum `payments` → `clinics` (seperti yang sudah ditulis benar di `KV1.md` baris 47).
- **Rekomendasi:** Perbarui komentar agar selaras dengan perilaku aktual.

### [MINOR-3] Redundansi kecil di `buka_kasir`
- **Lokasi:** `20261221090000_kv1_kasir_piutang.sql:342–343`
- **Detail:** `v_date := coalesce(p_shift_date, (now() at time zone 'Asia/Jakarta')::date)` bisa disederhanakan menjadi `coalesce(p_shift_date, v_today)`.
