# Spesifikasi Teknis KV3 — Laba Rugi (P&L) & KPI Klinik Gigi (Modul C)

- **Penyusun:** Agen D · Peneliti & Penguji Silang
- **Tanggal:** 2026-11-30
- **Rujukan:**
  - `D:\dentiva\ketua-K1\docs\tim\prompts\antigravity\GABUNGAN-B2-B5-dan-keuangan-v2.md` (§2.0, §2.2, §2.3 KV3, §2.4)
  - `D:\dentiva\antigravity-agen2\docs\tim\serah-terima\penyelidikan-kv3-double-counting.md`
  - **Aturan Sumber Tunggal (SSOT) Ketua — LANJUTAN-1**
- **Target Migrasi:** `supabase/migrations/20261223090000_kv3_laba_rugi_kpi.sql` (setelah KV1 & KV2)

---

## 1. Tujuan & Prinsip Anti Hitung Ganda (Aturan Sumber Tunggal Ketua)

KV3 menyediakan laporan **Laba Rugi (P&L)** berjenjang dan **KPI Kesehatan Klinik Gigi** khusus `admin` (tanpa data klinis/PHI) dengan jaminan **tidak ada satu rupiah pun yang dihitung dua kali**.

### 1.1 Empat Aturan Sumber Tunggal Wajib (LANJUTAN-1)

1. **HPP Bahan — Tidak Dicampur Per Baris (All-or-Nothing per Periode):**
   - Hitung `v_bahan_snapshot` = `COALESCE(SUM(s.total_biaya_bahan), 0)` dari `public.treatment_cost_snapshot s` ⨝ `public.visit_treatments vt` ⨝ `public.visits v` pada klinik aktif (`v.deleted_at IS NULL`, `COALESCE(v.status, '') <> 'cancelled'`, `v.tanggal_kunjungan BETWEEN v_start AND v_end`). **Hanya `total_biaya_bahan`**, bukan `overhead_allocated` dan bukan `total_modal`.
   - Hitung `v_bahan_expense` = `COALESCE(SUM(e.jumlah), 0)` dari `public.expenses e` dengan `e.clinic_id = cid`, `e.tanggal_expense BETWEEN v_start AND v_end`, dan `e.kategori = 'Bahan & Alat Habis Pakai'`.
   - **Keputusan sumber tunggal:**
     - Jika `v_bahan_snapshot > 0`:
       - `hpp_bahan_idr = v_bahan_snapshot`
       - `basis_bahan = 'snapshot_tindakan'`
       - `memo_pembelian_stok_bahan_idr = v_bahan_expense` (ditampilkan **hanya sebagai memo `"Pembelian stok bahan"`**, tidak masuk HPP dan tidak masuk OPEX).
     - Jika `v_bahan_snapshot = 0`:
       - `hpp_bahan_idr = v_bahan_expense`
       - `basis_bahan = 'pengeluaran_stok'` (atau `'kosong'` bila `v_bahan_expense = 0`)
       - `memo_pembelian_stok_bahan_idr = 0`
   - Pada kedua kasus, `expenses` berkategori `'Bahan & Alat Habis Pakai'` **selalu dikeluarkan dari OPEX**.
   - `material_purchases` **tidak pernah** ditambahkan ke beban P&L.

2. **Biaya SDM (Jasa Medis Dokter, Gaji Tim, Bonus) — Payroll vs Pengeluaran `'Gaji'`:**
   - Rentang bulan payroll yang tercakup: semua `payroll_runs pr` pada `pr.clinic_id = cid` dengan `pr.period_month >= date_trunc('month', v_start)::date` dan `pr.period_month <= date_trunc('month', v_end)::date`.
   - Hitung `v_expense_gaji` = `COALESCE(SUM(e.jumlah), 0)` dari `public.expenses e` dengan `e.clinic_id = cid`, `e.tanggal_expense BETWEEN v_start AND v_end`, dan `e.kategori = 'Gaji'` (**semua sumber**: `'penggajian'`, `'manual'`, `'ai_nota'`, `'ai_agen'`, dll.).
   - **Keputusan sumber tunggal:**
     - **Kondisi A — Ada `payroll_runs` dengan `status IN ('disetujui', 'dibayar')`:**
       - `basis_sdm = 'payroll_disetujui'`, `is_sdm_estimasi = false`.
       - Sumber SDM 100% dari `payroll_runs` + `payroll_items` berstatus `'disetujui'`/`'dibayar'` pada rentang bulan periode.
       - **Seluruh** `expenses` berkategori `'Gaji'` (sumber apa pun) **dikeluarkan dari OPEX** dan ditampilkan sebagai **memo `"Pengeluaran kategori Gaji (sudah diwakili penggajian)"`** (`memo_pengeluaran_gaji_idr = v_expense_gaji`).
     - **Kondisi B — Tidak ada `payroll_runs` disetujui/dibayar, tetapi `v_expense_gaji > 0`:**
       - `basis_sdm = 'pengeluaran_gaji'`, `is_sdm_estimasi = false`.
       - `total_sdm_idr = v_expense_gaji` (dialokasikan ke pos Gaji & Tunjangan Tim; jasa medis dokter & bonus = 0 karena belum terperinci).
       - `expenses` berkategori `'Gaji'` dikeluarkan dari OPEX (karena sudah masuk pos SDM).
       - Bila terdapat `payroll_runs` berstatus `'draft'` pada periode tersebut, nilainya ditampilkan sebagai **memo `"Perkiraan draf penggajian (belum disetujui)"`** (`memo_payroll_draft_idr`).
     - **Kondisi C — Tidak ada `payroll_runs` disetujui/dibayar DAN `v_expense_gaji = 0`, tetapi ada `payroll_runs` berstatus `'draft'`:**
       - `basis_sdm = 'estimasi_payroll_draft'`, `is_sdm_estimasi = true`.
       - SDM menggunakan angka `payroll_runs` draft dengan label jelas **`"Perkiraan (belum disetujui)"`** di UI.
     - **Kondisi D — Keduanya kosong:**
       - `basis_sdm = 'kosong'`, `is_sdm_estimasi = false`, seluruh pos SDM = 0.
   - **Catatan lintas-bulan:** `payroll_runs` berbutir bulanan (`period_month`). Jika periode laporan bukan awal-akhir bulan penuh (mis. `1–15 Des`), catatan basis memberi tahu owner bahwa data penggajian dihitung per bulan penuh.

3. **Catatan Basis untuk Owner (Bahasa Awam, Tanpa Istilah Teknis):**
   - Laporan P&L **wajib** menyertakan blok `catatan_basis` (dari RPC dan ditampilkan jelas di UI) yang menjelaskan sumber angka dengan bahasa pemilik klinik, **tanpa istilah teknis** (dilarang menyebut `payment_receipts`, `treatment_cost_snapshot`, `payroll_runs`, `OPEX`, `COGS`, `cash-basis`, `accrual`, `SQL`, dsb.).
   - Teks standar yang direkomendasikan:
     - **Uang masuk:** `"Pendapatan dihitung dari uang yang benar-benar sudah diterima klinik pada periode ini (basis kas), bukan sekadar total tagihan yang belum tentu lunas."`
     - **Bahan (snapshot):** `"Biaya bahan dihitung dari pemakaian bahan per tindakan yang dikerjakan pada periode ini (basis tindakan). Pembelian stok bahan di catatan pengeluaran ditampilkan terpisah sebagai informasi saja agar tidak dihitung dua kali."`
     - **Bahan (pengeluaran):** `"Belum ada catatan pemakaian bahan per tindakan pada periode ini, sehingga biaya bahan diambil dari catatan pembelian bahan di pengeluaran."`
     - **SDM (payroll disetujui):** `"Biaya jasa dokter, gaji tim, dan bonus diambil dari daftar penggajian yang sudah disetujui. Catatan pengeluaran berkategori Gaji ditampilkan terpisah sebagai informasi saja agar tidak dihitung dua kali."`
     - **SDM (pengeluaran Gaji):** `"Belum ada daftar penggajian yang disetujui pada periode ini, sehingga biaya tim diambil dari catatan pengeluaran berkategori Gaji."`
     - **SDM (estimasi draft):** `"Biaya jasa dokter dan gaji tim masih berupa perkiraan dari draf penggajian yang belum disetujui."`
     - **Lab gigi:** `"Biaya laboratorium gigi diambil dari pengeluaran lab yang sudah tercatat. Order lab yang belum dicatat pembayarannya ditampilkan terpisah sebagai informasi tagihan berjalan."`

4. **Temuan Di Luar Izin — Wajib Dicatat di `docs/tim/serah-terima/KV3.md` (JANGAN DIUBAH):**
   - `supabase/functions/ai-assistant/agent.ts` (baris 284): instruksi agen AI mendorong pencatatan nota pembelian bahan ke `material_purchases` dan `expenses` sekaligus. **Dilarang diubah** karena `supabase/functions/**` di luar izin Antigravity (§0 butir 4).
   - `supabase/migrations/20261009055012_ai_phase_cde_fix.sql` (baris 33–55, fungsi `ai_cashflow_projection`): menjumlahkan `material_purchases` dan `expenses` secara bersamaan sehingga berisiko hitung ganda pada proyeksi arus kas AI. **Dilarang diubah** karena merupakan berkas migrasi lama (§0 butir 4).
   - **Tindak lanjut:** Cantumkan kedua temuan ini di bagian *"Catatan & Pertanyaan untuk Ketua"* pada `docs/tim/serah-terima/KV3.md` agar Ketua dapat menjadwalkan perbaikan pada cabang terpisah.

---

## 2. Sumber Data Per Baris Laba Rugi (`report_pnl`)

Semua tanggal/waktu memakai zona waktu **`Asia/Jakarta` (WIB)**. Semua nilai uang bertipe `numeric(14,2)`.

| Jenjang / Baris P&L | Sumber Tunggal (SSOT) | Pengecualian / Anti Hitung Ganda |
|---|---|---|
| **Uang Masuk (Pendapatan Kas)** | `SUM(pr.amount_idr)` dari `public.payment_receipts pr` pada `(pr.received_at AT TIME ZONE 'Asia/Jakarta')::date BETWEEN v_start AND v_end` | Hanya `payment_receipts` (sudah mencakup `source = 'kasir'` positif & `'koreksi'` negatif). **Tidak** menjumlahkan `treatment_plan_installment_payments`. |
| *Pembanding (Memo): Total Tagihan* | `SUM(p.total_bayar)` dari `public.payments p` dengan `COALESCE(p.status_pembayaran, 'pending') <> 'cancelled'` pada `(COALESCE(p.tanggal_pembayaran, p.created_at) AT TIME ZONE 'Asia/Jakarta')::date BETWEEN v_start AND v_end` | Hanya informasi pembanding (uang masuk vs tagihan); tidak menambah pendapatan kas. |
| **(-) Biaya Bahan Habis Pakai** | Lihat Aturan 1.1: `treatment_cost_snapshot.total_biaya_bahan` bila `> 0`, selain itu `expenses (kategori = 'Bahan & Alat Habis Pakai')` | Tidak pernah memakai `total_modal`, tidak mencampur snapshot + expense, tidak memakai `material_purchases`. |
| **(-) Biaya Laboratorium Gigi** | `SUM(e.jumlah)` dari `public.expenses e` dengan `e.kategori = 'Lab Gigi'` pada `e.tanggal_expense BETWEEN v_start AND v_end` | Dikeluarkan dari OPEX. `dental_lab_orders` dengan `status <> 'batal'` dan `expense_id IS NULL` (pada rentang tanggal order/sent) hanya ditampilkan sebagai **memo `"Order lab belum dibayar/dicatat"`**. |
| **= LABA KOTOR** | `uang_masuk_idr - hpp_bahan_idr - hpp_lab_idr` | — |
| **(-) Jasa Medis Dokter** | Jika payroll aktif: `SUM(pi.base_salary_idr + pi.fixed_allowance_idr + pi.total_fee_idr)` untuk `pi.staff_category_snapshot = 'dokter'` | Dari `payroll_items` pada `payroll_runs` terpilih. |
| **(-) Gaji & Tunjangan Tim** | Jika payroll aktif: `SUM(pi.base_salary_idr + pi.fixed_allowance_idr + pi.total_fee_idr)` untuk `pi.staff_category_snapshot <> 'dokter'`. Jika fallback: `v_expense_gaji`. | Semua `expenses` berkategori `'Gaji'` dikeluarkan dari OPEX. |
| **(-) Bonus & Penyesuaian SDM** | Jika payroll aktif: `SUM(pi.net_payout_idr) - jasa_medis_dokter_idr - gaji_tim_idr` (mencakup bonus otomatis KV2 + `manual_bonus_idr` − `manual_deduction_idr`, terjamin menjumlah tepat ke `SUM(payroll_runs.grand_total_idr)`). | Menjamin `jasa_medis_dokter_idr + gaji_tim_idr + bonus_penyesuaian_idr = total_sdm_idr` tanpa selisih 1 rupiah pun. |
| **(-) Sewa & Biaya Operasional** | `SUM(e.jumlah)` dari `public.expenses e` pada `e.tanggal_expense BETWEEN v_start AND v_end` dengan `e.kategori NOT IN ('Bahan & Alat Habis Pakai', 'Lab Gigi', 'Gaji')` AND `COALESCE(e.sumber, 'manual') NOT IN ('penggajian', 'lab_gigi')` | `overhead_costs` dan `treatment_cost_snapshot.overhead_allocated` **tidak pernah** ditambahkan. Rincian per `e.kategori` dikembalikan di `rincian_operasional` agar owner bisa melihat Sewa, Listrik/Air, Pemasaran, Lainnya. |
| **= LABA BERSIH OWNER** | `laba_kotor_idr - total_sdm_idr - operasional_idr` | — |

---

## 3. Skema Database Baru KV3

### 3.1 Tabel `public.clinic_kpi_thresholds`

Kita membuat tabel khusus `public.clinic_kpi_thresholds` (alih-alih menumpang `clinic_settings` yang di `legacy-baseline.sql` memiliki constraint `key unique` global lintas klinik) agar **100% terisolasi per klinik**, tervalidasi tipe numeriknya, dan mengikuti pola RLS K2–K5.

```sql
create table if not exists public.clinic_kpi_thresholds (
  clinic_id                      uuid primary key references public.clinics (id) on delete cascade,
  collection_ratio_min_pct       numeric(5,2) not null default 98.00 check (collection_ratio_min_pct between 0 and 100),
  bahan_ratio_max_pct            numeric(5,2) not null default 8.00  check (bahan_ratio_max_pct between 0 and 100),
  lab_ratio_max_pct              numeric(5,2) not null default 10.00 check (lab_ratio_max_pct between 0 and 100),
  sdm_ratio_max_pct              numeric(5,2) not null default 45.00 check (sdm_ratio_max_pct between 0 and 100),
  overhead_ratio_max_pct         numeric(5,2) not null default 65.00 check (overhead_ratio_max_pct between 0 and 100),
  case_acceptance_min_pct        numeric(5,2) not null default 80.00 check (case_acceptance_min_pct between 0 and 100),
  aging_lancar_min_pct           numeric(5,2) not null default 75.00 check (aging_lancar_min_pct between 0 and 100),
  updated_by                     uuid references public.users (id) on delete set null,
  updated_at                     timestamptz not null default now()
);
```

- **RLS & Hak Akses:**
  - `alter table public.clinic_kpi_thresholds enable row level security;`
  - `revoke all on public.clinic_kpi_thresholds from anon, authenticated;`
  - `grant all on public.clinic_kpi_thresholds to service_role;`
  - `grant select on public.clinic_kpi_thresholds to authenticated;`
  - Policy `SELECT` hanya untuk `clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = 'admin'`.
  - Perubahan nilai ambang **hanya** melalui RPC `public.simpan_ambang_kpi(...)` (admin saja + `audit_logs` `LOW`).
  - Jika klinik belum punya baris di `clinic_kpi_thresholds`, RPC `report_kpi` memakai nilai default di atas.

---

## 4. Kontrak RPC KV3

Semua RPC: `language plpgsql`, `security definer`, `set search_path = ''`, nama objek penuh `public.*`, hanya untuk `admin` (`errcode = '42501'` untuk peran lain/anon), validasi tanggal `v_start <= v_end` (`errcode = '22023'`), default periode awal bulan s/d hari ini WIB.

### 4.1 `public.report_pnl(p_start date default null, p_end date default null) returns jsonb`

**Struktur JSONB keluaran:**
```json
{
  "periode": { "start_date": "2026-12-01", "end_date": "2026-12-31" },
  "pendapatan": {
    "uang_masuk_idr": 100000000.00,
    "total_tagihan_idr": 105000000.00,
    "selisih_tagihan_vs_kas_idr": 5000000.00
  },
  "hpp": {
    "bahan_idr": 6500000.00,
    "basis_bahan": "snapshot_tindakan",
    "lab_gigi_idr": 8000000.00,
    "total_hpp_idr": 14500000.00
  },
  "laba_kotor_idr": 85500000.00,
  "laba_kotor_persen": 85.50,
  "sdm": {
    "jasa_medis_dokter_idr": 24000000.00,
    "gaji_tim_idr": 12000000.00,
    "bonus_penyesuaian_idr": 2000000.00,
    "total_sdm_idr": 38000000.00,
    "basis_sdm": "payroll_disetujui",
    "is_estimasi": false
  },
  "operasional": {
    "total_operasional_idr": 15000000.00,
    "per_kategori": [
      { "kategori": "Sewa Tempat", "jumlah_idr": 10000000.00 },
      { "kategori": "Listrik & Air", "jumlah_idr": 3000000.00 },
      { "kategori": "Pemasaran", "jumlah_idr": 2000000.00 }
    ]
  },
  "laba_bersih_owner_idr": 32500000.00,
  "margin_bersih_persen": 32.50,
  "memo": {
    "pembelian_stok_bahan_idr": 9000000.00,
    "pengeluaran_gaji_idr": 38000000.00,
    "payroll_draft_idr": 0.00,
    "order_lab_belum_dicatat_idr": 1500000.00
  },
  "catatan_basis": [
    "Pendapatan dihitung dari uang yang benar-benar sudah diterima klinik pada periode ini (basis kas), bukan sekadar total tagihan yang belum tentu lunas.",
    "Biaya bahan dihitung dari pemakaian bahan per tindakan yang dikerjakan pada periode ini (basis tindakan). Pembelian stok bahan di catatan pengeluaran ditampilkan terpisah sebagai informasi saja agar tidak dihitung dua kali.",
    "Biaya jasa dokter, gaji tim, dan bonus diambil dari daftar penggajian yang sudah disetujui. Catatan pengeluaran berkategori Gaji ditampilkan terpisah sebagai informasi saja agar tidak dihitung dua kali."
  ]
}
```

### 4.2 `public.report_kpi(p_start date default null, p_end date default null) returns jsonb`

Memanggil / menggunakan komponen P&L dan AR Aging pada periode yang sama (`v_as_of = v_end`).

#### Definisi 7 KPI & Logika Lampu (`hijau` | `kuning` | `merah` | `netral`)

> **Konvensi lampu:**
> - KPI tipe **minimal** (`>= target`): `hijau` bila `nilai >= target`; `kuning` bila `nilai >= target - 5` (atau `>= target - 10` untuk case acceptance & aging); `merah` di bawah itu; `netral` bila penyebut = 0 (belum ada data).
> - KPI tipe **maksimal** (`<= target`): `hijau` bila `nilai <= target`; `kuning` bila `nilai <= target + 3` (atau `+ 5` untuk SDM & overhead); `merah` di atas itu; `netral` bila penyebut = 0.

| Kode KPI | Label Owner | Rumus | Target Default | Ambang Kuning |
|---|---|---|---|---|
| `collection_ratio` | Rasio Uang Masuk | `uang_masuk_idr / total_tagihan_idr × 100` | `≥ 98%` | `93% – 97,99%` |
| `rasio_bahan` | Rasio Biaya Bahan | `hpp_bahan_idr / uang_masuk_idr × 100` | `≤ 8%` | `8,01% – 11%` |
| `rasio_lab` | Rasio Biaya Lab Gigi | `hpp_lab_idr / uang_masuk_idr × 100` | `≤ 10%` | `10,01% – 13%` |
| `rasio_sdm` | Rasio Biaya Dokter & Tim | `total_sdm_idr / uang_masuk_idr × 100` | `≤ 45%` | `45,01% – 50%` |
| `rasio_overhead` | Rasio Total Beban Klinik | `(hpp_bahan_idr + hpp_lab_idr + total_sdm_idr + total_operasional_idr) / uang_masuk_idr × 100` | `≤ 65%` | `65,01% – 75%` |
| `case_acceptance` | Tingkat Persetujuan Paket | `COUNT(treatment_plan_cases status IN ('disetujui','berjalan','selesai')) / COUNT(treatment_plan_cases status <> 'draft') × 100` pada `created_at` WIB di rentang periode | `≥ 80%` | `70% – 79,99%` |
| `komposisi_aging_lancar` | Piutang Lancar (0–30 Hari) | `bucket_0_30_idr / total_piutang_idr × 100` per `v_end` (mengikuti sumber `report_ar_aging`). Jika `total_piutang_idr = 0` → nilai `100%`, lampu `hijau` ("Tidak ada piutang tertunggak"). | `≥ 75%` | `60% – 74,99%` |

- **Catatan `rasio_overhead` (≤ 65%):** Dalam standar manajemen klinik gigi (dan selaras dengan margin bersih owner sehat ≥ 35%), total beban operasional klinik mencakup seluruh biaya (bahan + lab + SDM + sewa/operasional) dibagi uang masuk. Sertakan penjelasan singkat pada kartu KPI agar owner memahami cakupannya.
- **Disclamer wajib di setiap KPI:** *"Acuan umum klinik gigi, sesuaikan dengan skala dan karakter klinik Anda."*

### 4.3 `public.simpan_ambang_kpi(...) returns jsonb`

- Parameter: 7 angka ambang (`numeric(5,2)`), semuanya divalidasi `0..100` (bukan `NULL`/`NaN`/`Infinity`).
- Hanya `admin` (`42501`).
- Melakukan `INSERT ... ON CONFLICT (clinic_id) DO UPDATE` ke `public.clinic_kpi_thresholds`, mencatat `audit_logs` (`module = 'FINANCE'`, `action = 'KPI_THRESHOLDS_UPDATED'`, `risk_level = 'LOW'`), dan mengembalikan baris terbaru.

---

## 5. Rancangan Antarmuka (UI)

- **Lokasi integrasi:** Tambah tab ketiga di `apps/clinic/src/components/reports/LaporanPage.jsx`:
  - `id: 'laba-rugi-kpi'`, `label: 'Laba Rugi & KPI'`, `hint: 'Laporan laba rugi berjenjang & indikator kesehatan klinik'`
  - Komponen baru (lazy-loaded): `apps/clinic/src/components/reports/LabaRugiKpiTab.jsx`
  - Service baru / tambahan: `apps/clinic/src/services/pnlKpiService.js` (memanggil `report_pnl`, `report_kpi`, `simpan_ambang_kpi`).
- **Komponen UI pada `LabaRugiKpiTab.jsx`:**
  1. **Pemilih Periode:** preset Bulan Ini, Bulan Lalu, Kuartal Ini, atau rentang tanggal bebas (`start_date` – `end_date`).
  2. **Kotak Catatan Basis (Info Banner):** menampilkan array `catatan_basis` dari RPC dalam bahasa awam untuk owner; menampilkan badge kuning `"Perkiraan — Penggajian Belum Disetujui"` apabila `sdm.is_estimasi === true`.
  3. **Kartu Ringkasan Utama (4 kartu):** Uang Masuk, Laba Kotor (+ %), Total Beban, Laba Bersih Owner (+ %).
  4. **Tabel Laba Rugi Berjenjang:** menampilkan struktur waterfall dari Uang Masuk → HPP (Bahan dengan label basis + Lab) → Laba Kotor → Biaya SDM (Jasa Medis Dokter, Gaji Tim, Bonus) → Biaya Operasional (bisa di-expand per kategori) → **Laba Bersih Owner**. Di bawah tabel terdapat bagian terpisah **"Catatan Informasi (Tidak Dihitung Dua Kali)"** untuk memo pembelian stok bahan, memo pengeluaran gaji, memo draf payroll, dan memo order lab belum dicatat.
  5. **Grid 7 Kartu KPI Kesehatan Klinik:** masing-masing menampilkan angka aktual, target ambang, indikator lampu (`Hijau / Kuning / Merah / Belum Ada Data`) dengan ikon + label teks (aksesibel, tidak hanya mengandalkan warna), serta penjelasan 1 kalimat + catatan *"Acuan umum, sesuaikan dengan klinik"*.
  6. **Modal Pengaturan Ambang KPI (Admin):** memungkinkan owner menyesuaikan 7 target ambang KPI dan menyimpannya via `simpan_ambang_kpi`.
- **Dukungan KV4 (ke depan):** `report_pnl` juga dapat dipanggil berulang (6 bulan terakhir) oleh `PayrollSimulator.jsx` untuk mengisi rata-rata uang masuk 6 bulan.

---

## 6. Rencana Pengujian Wajib KV3

### 6.1 Tes Backend PGlite (`supabase/tests/agent/kv3.test.mjs` + skrip `db:kv3`)
Wajib memakai `buildDb`, `asUser`, `siapkanKlinik` dan menyertakan **hitungan manual di komentar tes**:
1. **Akses & Keamanan:**
   - `anon`, `dokter`, `resepsionis` ditolak (`42501`) pada `report_pnl`, `report_kpi`, `simpan_ambang_kpi`.
   - Isolasi klinik: data Klinik B tidak bocor ke Klinik A.
   - Tidak ada satu pun field PHI (`nama_lengkap`, `nik`, `no_rm`, `diagnosis`, `catatan`) pada respons JSONB.
   - Validasi `p_start > p_end` ditolak (`22023`).
2. **Aturan Sumber Tunggal Bahan (Anti Hitung Ganda):**
   - Skenario 1 (snapshot > 0 + ada expense `'Bahan & Alat Habis Pakai'`): HPP bahan = snapshot, `basis_bahan = 'snapshot_tindakan'`, expense bahan masuk `memo.pembelian_stok_bahan_idr`, OPEX = 0 untuk kategori bahan.
   - Skenario 2 (snapshot = 0 + ada expense `'Bahan & Alat Habis Pakai'`): HPP bahan = expense bahan, `basis_bahan = 'pengeluaran_stok'`, OPEX tidak menghitungnya lagi.
3. **Aturan Sumber Tunggal SDM (Anti Hitung Ganda):**
   - Skenario 1 (`payroll_runs` `'disetujui'`/`'dibayar'` + ada expense `'Gaji'` sumber `'penggajian'` DAN `'manual'`): SDM = `payroll_runs.grand_total_idr`, `basis_sdm = 'payroll_disetujui'`, kedua expense `'Gaji'` dikeluarkan dari OPEX dan masuk `memo.pengeluaran_gaji_idr`.
   - Skenario 2 (tidak ada payroll disetujui + ada expense `'Gaji'`): SDM = expense `'Gaji'`, `basis_sdm = 'pengeluaran_gaji'`, dikeluarkan dari OPEX.
   - Skenario 3 (hanya payroll `'draft'`, expense `'Gaji'` = 0): SDM = payroll draft, `basis_sdm = 'estimasi_payroll_draft'`, `is_estimasi = true`.
4. **Anti Hitung Ganda Lab & Overhead:**
   - Expense `'Lab Gigi'` masuk HPP Lab, tidak masuk OPEX; `dental_lab_orders` tanpa `expense_id` masuk `memo.order_lab_belum_dicatat_idr`.
   - `overhead_costs` & `material_purchases` tidak menambah beban P&L.
5. **KPI & Ambang Kustom:**
   - Verifikasi 7 rumus KPI dengan angka manual (termasuk `case_acceptance` mengecualikan `draft`, dan `komposisi_aging_lancar` 100% hijau saat piutang = 0).
   - Verifikasi `simpan_ambang_kpi` mengubah warna lampu KPI pada panggilan `report_kpi` berikutnya dan menulis `audit_logs`.

### 6.2 Tes Frontend & Bukti Visual
- Vitest untuk `LabaRugiKpiTab.jsx` & `pnlKpiService.js` (termasuk verifikasi tidak ada istilah teknis di catatan basis dan badge estimasi tampil saat `is_estimasi = true`).
- `npm run lint -w @dentiva/clinic` dan `npm run build -w @dentiva/clinic` lulus.
- Tangkapan layar terang & gelap, desktop 1440 & mobile 375, dibuka dan diverifikasi sendiri.
