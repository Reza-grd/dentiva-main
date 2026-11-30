# Panduan Fixture Angka Konsisten — KV0 (Profitabilitas) & KV1 (Kasir & Umur Piutang)

- **Penyusun:** Agen D · Peneliti & Penguji Silang
- **Tanggal:** 2026-11-30
- **Tujuan:** Menyediakan satu set data uji sintetis dengan **penjumlahan 100% cocok** (terverifikasi manual hingga satuan rupiah dan 2 angka desimal) untuk digunakan pada tes PGlite (`kv0.test.mjs`, `kv1.test.mjs`), tes Vitest/mock UI, dan verifikasi silang.
- **Zona Waktu Acuan:** `Asia/Jakarta` (WIB, UTC+7).

---

## 1. Fixture KV0 — Laporan Profitabilitas Agregat (`report_profitability_summary`)

- **Parameter Uji:** `p_start = '2026-12-01'`, `p_end = '2026-12-31'`
- **Klinik Target:** Klinik A (`clinic_a`)

### 1.1 Data Baris Valid (`visits` ⨝ `visit_treatments` ⨝ `treatment_cost_snapshot`)

| Kode | Tanggal Kunjungan (WIB) | Status Kunjungan | Tindakan | Kategori | Qty | Harga Jual (Rp) | Bahan (Rp) | Overhead (Rp) | Total Modal (Rp) | Margin (Rp) |
|---|---|---|---|---|---:|---:|---:|---:|---:|---:|
| V1-T1 | 2026-12-05 | `completed` | Scaling Ultrasonik | Preventif | 1 | 350.000 | 25.000 | 45.000 | 70.000 | 280.000 |
| V2-T1 | 2026-12-08 | `completed` | Scaling Ultrasonik | Preventif | 1 | 350.000 | 25.000 | 45.000 | 70.000 | 280.000 |
| V2-T2 | 2026-12-08 | `completed` | Tambal Komposit | Konservasi | 2 | 800.000 | 120.000 | 80.000 | 200.000 | 600.000 |
| V3-T1 | 2026-12-12 | `completed` | Cabut Gigi Dewasa | Bedah Mulut | 1 | 500.000 | 50.000 | 75.000 | 125.000 | 375.000 |
| V4-T1 | 2026-12-18 | `completed` | Crown Zirconia | Prostodonti | 1 | 3.000.000 | 600.000 | 150.000 | 750.000 | 2.250.000 |
| V5-T1 | 2026-12-19 | `completed` | Tambal Komposit | Konservasi | 1 | 400.000 | 60.000 | 40.000 | 100.000 | 300.000 |

### 1.2 Data Pengecualian (Wajib Diabaikan oleh RPC)

| Kode | Kondisi Pengecualian | Tindakan | Harga Jual (Rp) | Harapan di Output |
|---|---|---|---:|---|
| V6-T1 | `visits.status = 'cancelled'` (2026-12-10) | Scaling Ultrasonik | 350.000 | Diabaikan (0) |
| V7-T1 | `visits.deleted_at IS NOT NULL` (2026-12-11) | Tambal Komposit | 400.000 | Diabaikan (0) |
| V8-T1 | Di luar rentang (`2026-11-30`) | Cabut Gigi Dewasa | 500.000 | Diabaikan (0) |
| V9-T1 | Milik Klinik B (`2026-12-15`) | Crown Zirconia | 3.000.000 | Diabaikan (0) |

### 1.3 Hasil Ekspektasi `per_tindakan` (Urut `total_margin_idr DESC, nama_treatment ASC`)

| Urut | `nama_treatment` | `kategori` | `jumlah_transaksi` | `total_kuantitas` | `total_harga_jual_idr` | `total_bahan_idr` | `total_overhead_idr` | `total_modal_idr` | `total_margin_idr` | `margin_persen` |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | Crown Zirconia | Prostodonti | 1 | 1 | 3.000.000,00 | 600.000,00 | 150.000,00 | 750.000,00 | 2.250.000,00 | 75,00 |
| 2 | Tambal Komposit | Konservasi | 2 | 3 | 1.200.000,00 | 180.000,00 | 120.000,00 | 300.000,00 | 900.000,00 | 75,00 |
| 3 | Scaling Ultrasonik | Preventif | 2 | 2 | 700.000,00 | 50.000,00 | 90.000,00 | 140.000,00 | 560.000,00 | 80,00 |
| 4 | Cabut Gigi Dewasa | Bedah Mulut | 1 | 1 | 500.000,00 | 50.000,00 | 75.000,00 | 125.000,00 | 375.000,00 | 75,00 |

### 1.4 Hasil Ekspektasi `ringkasan` & Verifikasi Penjumlahan

| Field | Nilai Ekspektasi | Cek Silang Manual |
|---|---:|---|
| `total_transaksi` | **6** | `1 + 2 + 2 + 1 = 6` |
| `total_kuantitas` | **7** | `1 + 3 + 2 + 1 = 7` |
| `total_pendapatan_idr` | **5.400.000,00** | `3.000.000 + 1.200.000 + 700.000 + 500.000 = 5.400.000` |
| `total_bahan_idr` | **880.000,00** | `600.000 + 180.000 + 50.000 + 50.000 = 880.000` |
| `total_overhead_idr` | **435.000,00** | `150.000 + 120.000 + 90.000 + 75.000 = 435.000` |
| `total_modal_idr` | **1.315.000,00** | `880.000 + 435.000 = 750.000 + 300.000 + 140.000 + 125.000 = 1.315.000` |
| `total_margin_idr` | **4.085.000,00** | `5.400.000 - 1.315.000 = 2.250.000 + 900.000 + 560.000 + 375.000 = 4.085.000` |
| `margin_persen` | **75,65** | `ROUND((4.085.000 / 5.400.000) × 100, 2) = ROUND(75,6481..., 2) = 75,65` |

---

## 2. Fixture KV1A — Buku Uang Masuk (`payment_receipts`) & Shift Kasir Pagi / Sore (`cashier_shifts`)

- **Tanggal Shift:** `2026-12-20` (WIB)

### 2.1 Daftar Kejadian Pembayaran & Baris `payment_receipts`

#### Shift Pagi (`08:00 – 14:00 WIB`, Modal Awal `opening_cash_idr = 500.000`)

| No | Jam WIB | Kode Payment | Kejadian pada `payments` | Metode | Source | `amount_idr` (Rp) |
|---:|---|---|---|---|---|---:|
| 1 | 09:15 | `P-01` | Insert `paid` (`total=350.000`, `jumlah=350.000`) | `cash` | `kasir` | +350.000 |
| 2 | 10:30 | `P-02` | Insert `partial` DP 50% (`total=3.000.000`, `jumlah=1.500.000`) | `transfer` | `kasir` | +1.500.000 |
| 3 | 11:45 | `P-03` | Insert `paid` (`total=400.000`, `jumlah=400.000`) | `qris` | `kasir` | +400.000 |
| 4 | 13:00 | `P-04` | Insert `paid` (`total=500.000`, `jumlah=500.000`) | `cash` | `kasir` | +500.000 |
| 4b | 13:05 | `P-04` | Update `wa_sent = true` (delta = 0) | — | *(tidak insert)* | 0 |

- **Rekap Shift Pagi:**
  - `cash`: `350.000 + 500.000` = **Rp 850.000**
  - `transfer`: **Rp 1.500.000**
  - `qris`: **Rp 400.000**
  - `debit`: **Rp 0** | `credit`: **Rp 0** | `insurance`: **Rp 0**
  - **Total Uang Masuk Shift Pagi:** `850.000 + 1.500.000 + 400.000` = **Rp 2.750.000**
- **Tutup Kasir Shift Pagi (14:00 WIB):**
  - `expected_cash_idr` = `500.000 + 850.000` = **Rp 1.350.000**
  - `actual_cash_idr` = **Rp 1.350.000**
  - `variance_idr` = **Rp 0** (`p_catatan` boleh kosong; `audit_logs.risk_level = 'LOW'`)

#### Shift Sore (`14:15 – 21:00 WIB`, Modal Awal `opening_cash_idr = 300.000`)

| No | Jam WIB | Kode Payment | Kejadian pada `payments` | Metode | Source | `amount_idr` (Rp) |
|---:|---|---|---|---|---|---:|
| 5 | 15:00 | `P-02` | Update pelunasan `jumlah: 1.500.000 → 3.000.000`, `status='paid'` | `debit` | `kasir` | +1.500.000 |
| 6 | 16:20 | `P-05` | Insert `paid` (`total=450.000`, `jumlah=450.000`) | `cash` | `kasir` | +450.000 |
| 7 | 17:10 | `P-06` | Insert `paid` (`total=250.000`, `jumlah=250.000`) | `qris` | `kasir` | +250.000 |
| 8a | 18:00 | `P-07` | Insert `paid` (`total=200.000`, `jumlah=200.000`) | `cash` | `kasir` | +200.000 |
| 8b | 18:15 | `P-07` | Update `status='cancelled'` (koreksi penuh + audit `MEDIUM`) | `cash` | `koreksi` | -200.000 |
| 9 | 19:30 | `P-08` | Insert `paid` (`total=600.000`, `jumlah=600.000`) | `credit` | `kasir` | +600.000 |
| 10 | 20:15 | `P-09` | Insert `paid` (`total=1.000.000`, `jumlah=1.000.000`) | `insurance` | `kasir` | +1.000.000 |

- **Rekap Murni Shift Sore (14:15 – 21:00 WIB):**
  - `cash`: `450.000 + 200.000 - 200.000` = **Rp 450.000**
  - `transfer`: **Rp 0**
  - `qris`: **Rp 250.000**
  - `debit`: **Rp 1.500.000**
  - `credit`: **Rp 600.000**
  - `insurance`: **Rp 1.000.000**
  - **Total Uang Masuk Shift Sore:** `450.000 + 250.000 + 1.500.000 + 600.000 + 1.000.000` = **Rp 3.800.000**

### 2.2 Rekonsiliasi Total Harian (`2026-12-20`) & Catatan Penting Multi-Shift

| Metode | Shift Pagi (Rp) | Shift Sore (Rp) | Total Harian (Rp) |
|---|---:|---:|---:|
| `cash` | 850.000 | 450.000 | **1.300.000** |
| `transfer` | 1.500.000 | 0 | **1.500.000** |
| `qris` | 400.000 | 250.000 | **650.000** |
| `debit` | 0 | 1.500.000 | **1.500.000** |
| `credit` | 0 | 600.000 | **600.000** |
| `insurance` | 0 | 1.000.000 | **1.000.000** |
| **TOTAL** | **2.750.000** | **3.800.000** | **6.550.000** |

> **Catatan Kritis Implementasi `tutup_kasir` (Multi-Shift dalam 1 Hari):**
> Pada migrasi `20261221090000_kv1_kasir_piutang.sql:364–366`, query `tutup_kasir` memfilter `payment_receipts` berdasarkan `(pr.received_at AT TIME ZONE 'Asia/Jakarta')::date = v_s.shift_date` (kumulatif satu hari penuh), **belum** memfilter rentang `pr.received_at >= v_s.opened_at`.
> - Bila diuji dengan **perilaku kumulatif harian saat ini**: saat Shift Sore ditutup pukul 21:00 WIB dengan `opening_cash_idr = 300.000`, `expected_cash_idr = 300.000 + 1.300.000 = 1.600.000` (ikut menghitung tunai Shift Pagi Rp 850.000).
> - Bila diperbaiki menjadi **per-rentang shift** (`pr.received_at >= v_s.opened_at`): saat Shift Sore ditutup pukul 21:00 WIB, `expected_cash_idr = 300.000 + 450.000 = 750.000`.
> - **Uji selisih kas (variance ≠ 0):** Uji `actual_cash_idr = expected_cash_idr - 15.000` (`variance_idr = -15.000`) → tanpa `p_catatan` wajib ditolak (`22023`); dengan catatan `"Selisih kembalian Rp15.000"` lulus (`risk_level = 'MEDIUM'`); lalu admin memanggil `koreksi_shift_kasir` ke `expected_cash_idr` dengan catatan `"Uang ditemukan di bawah laci"` → `variance_idr = 0` (`risk_level = 'HIGH'`).

---

## 3. Fixture KV1B — Umur Piutang 4 Bucket & Collection Ratio (`report_ar_aging`)

- **Parameter Uji:** `p_as_of = '2026-12-20'` (WIB)
- **Periode Collection Ratio:** `2026-12-01` s/d `2026-12-20` (WIB)

### 3.1 Item Piutang Valid (6 Item — 4 Bucket × 2 Sumber)

| No | Sumber | Referensi | Tanggal Acuan (WIB) | Umur Hari (`2026-12-20 − tgl`) | Bucket | Total Tagihan (Rp) | Sudah Bayar (Rp) | Sisa Piutang (Rp) |
|---:|---|---|---|---:|---|---:|---:|---:|
| 1 | `tagihan` | `INV-202612-010` (`partial`) | 2026-12-10 | 10 | `0-30` | 2.000.000 | 800.000 | **1.200.000** |
| 2 | `cicilan` | Paket Behel Metal - Termin 2 (`belum_bayar`) | 2026-12-05 | 15 | `0-30` | 1.500.000 | 0 | **1.500.000** |
| 3 | `tagihan` | `INV-202611-004` (`pending`) | 2026-11-05 | 45 | `31-60` | 1.000.000 | 0 | **1.000.000** |
| 4 | `cicilan` | Paket Implan Gigi - Termin 1 (`sebagian`) | 2026-10-31 | 50 | `31-60` | 2.500.000 | 1.000.000 | **1.500.000** |
| 5 | `tagihan` | `INV-202610-002` (`partial`) | 2026-10-06 | 75 | `61-90` | 1.800.000 | 600.000 | **1.200.000** |
| 6 | `cicilan` | Paket Veneer 6 Gigi - Termin 1 (`belum_bayar`) | 2026-09-01 | 110 | `>90` | 1.600.000 | 0 | **1.600.000** |

### 3.2 Data Non-Piutang & Pengecualian (untuk Uji Filter & Collection Ratio)

| Kode / Referensi | Status / Kondisi | Tanggal WIB | Total Tagihan (Rp) | Uang Masuk Des (Rp) | Masuk Piutang? | Masuk Collection Ratio Des? |
|---|---|---|---:|---:|:---:|:---:|
| `INV-202612-001` | `paid` | 2026-12-02 | 5.000.000 | 5.000.000 | Tidak | **Ya** |
| `INV-202612-002` | `paid` | 2026-12-12 | 3.000.000 | 3.000.000 | Tidak | **Ya** |
| `INV-202612-099` | `cancelled` | 2026-12-15 | 1.000.000 | 0 | Tidak | **Tidak** |
| Paket Behel - Termin 3 | `belum_bayar`, `due_date = 2027-01-05` (> `p_as_of`) | 2027-01-05 | 1.500.000 | 0 | Tidak | Tidak |
| Paket Batal - Termin 1 | `dibatalkan = true`, `due_date = 2026-11-01` | 2026-11-01 | 2.000.000 | 0 | Tidak | Tidak |

### 3.3 Hasil Ekspektasi `buckets` & `ringkasan` (100% Cocok Penjumlahannya)

| Bucket | `jumlah` | `total_idr` (Rp) | Porsi % | Cek Silang Manual |
|---|---:|---:|---:|---|
| `0-30` | 2 | **2.700.000,00** | 33,75% | `1.200.000 + 1.500.000 = 2.700.000` |
| `31-60` | 2 | **2.500.000,00** | 31,25% | `1.000.000 + 1.500.000 = 2.500.000` |
| `61-90` | 1 | **1.200.000,00** | 15,00% | `1.200.000` |
| `>90` | 1 | **1.600.000,00** | 20,00% | `1.600.000` |
| **TOTAL** | **6** | **8.000.000,00** | **100,00%** | `2.700.000 + 2.500.000 + 1.200.000 + 1.600.000 = 8.000.000` |

| Field `ringkasan` | Nilai Ekspektasi | Cek Silang Manual |
|---|---:|---|
| `total_piutang_idr` | **8.000.000,00** | Sama dengan jumlah 4 bucket |
| `total_piutang_tagihan_idr` | **3.400.000,00** | `1.200.000 + 1.000.000 + 1.200.000 = 3.400.000` |
| `total_piutang_cicilan_idr` | **4.600.000,00** | `1.500.000 + 1.500.000 + 1.600.000 = 4.600.000` |
| Cek `tagihan + cicilan` | **8.000.000,00** | `3.400.000 + 4.600.000 = 8.000.000` (cocok 100%) |
| `jumlah_item` | **6** | `2 + 2 + 1 + 1 = 6` |
| `total_tagihan_periode_idr` | **10.000.000,00** | `INV-202612-001 (5 jt) + INV-202612-002 (3 jt) + INV-202612-010 (2 jt)` |
| `total_uang_masuk_periode_idr` | **8.800.000,00** | `5.000.000 + 3.000.000 + 800.000` (dari `payment_receipts` Des) |
| `collection_ratio_persen` | **88,00** | `ROUND((8.800.000 / 10.000.000) × 100, 2) = 88,00` |
| `daftar_piutang` (peran `admin`) | `[]` | Kosong (anti-PHI) |
| `daftar_piutang` (peran `resepsionis`) | 6 item | Urut `umur_hari DESC` (110, 75, 50, 45, 15, 10) dengan `nama_pasien`, `no_rm`, `no_wa` |
