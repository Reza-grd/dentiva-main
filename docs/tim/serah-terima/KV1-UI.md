# Serah Terima Paket KV1-UI — Tutup Kasir Harian & Piutang (AR Aging)

- **Tanggal:** 30 November 2026
- **Agen:** Agen C · Pengembang UI KV0 & KV1
- **Cabang:** `antigravity/KV-ui` (worktree `D:\dentiva\antigravity-gabungan`)
- **Kontrak Backend:** KV1 (`supabase/migrations/20261221090000_kv1_kasir_piutang.sql` + kontrak final F2 `klaim_termin_tagihan` & F3 jendela shift)
- **Status:** Selesai, teruji (Vitest + ESLint + Build), dan seluruh 12 tangkapan layar telah dibuka & diperiksa

---

## 1. Ringkasan Pekerjaan & Daftar Commit

| Commit | Berkas | Ringkasan |
|---|---|---|
| `a263fbd` | `apps/clinic/src/services/cashierShiftService.js`, `apps/clinic/src/components/payment/CashierClosingModal.jsx`, `apps/clinic/src/components/financial/AccountsReceivableTab.jsx`, `apps/clinic/src/components/reports/LaporanPage.jsx`, `apps/clinic/src/components/payment/PaymentList.jsx`, `apps/clinic/src/components/dashboard/ReceptionistDashboard.jsx`, `apps/clinic/src/test/cashierClosingAndArKv1.test.jsx` | Membuat `cashierShiftService.js` (wrapper `buka_kasir`, `tutup_kasir`, `koreksi_shift_kasir`, `getShifts`, `getLiveShiftSummary`, `report_ar_aging`), modal `CashierClosingModal.jsx` (buka shift hari ini/kemarin, tutup shift dengan rincian non-tunai 5 metode, kalkulasi selisih langsung, catatan wajib bila selisih ≠ 0, riwayat & koreksi khusus admin), tab `AccountsReceivableTab.jsx` (4 bucket `0-30`, `31-60`, `61-90`, `>90`, total piutang, `collection_ratio_persen`, mode agregat bebas PHI untuk admin, dan daftar tunggakan + tombol "Kirim pengingat WA" `wa.me` tanpa diagnosis untuk resepsionis). Dipasang di `LaporanPage.jsx` (tab "Piutang (AR)"), `PaymentList.jsx` (tombol Buka/Tutup Kasir + tab "Piutang (AR)"), dan `ReceptionistDashboard.jsx` (tombol Buka/Tutup Kasir). |
| `a4f8059` | `apps/clinic/src/test/fixtures/kv0Kv1Fixtures.js`, `apps/clinic/src/services/cashierShiftService.js`, `apps/clinic/src/components/payment/CashierClosingModal.jsx`, `apps/clinic/src/components/payment/PaymentForm.jsx`, `apps/clinic/src/test/cashierClosingAndArKv1.test.jsx` | Menyelaraskan fixture KV1 dengan panduan Agen D (skenario multi-shift sore F3 & 6 item AR 4 bucket), mendukung jendela shift `opened_at` di `getLiveShiftSummary`, serta mengintegrasikan RPC F2 `klaim_termin_tagihan` di `PaymentForm.jsx` saat kasir menyimpan/membatalkan termin K3 pada tagihan berstatus `pending`/`partial`. |

---

## 2. Gerbang Mutu

- [x] **Vitest (`src/test/cashierClosingAndArKv1.test.jsx` + `src/test/cashierInstallmentPanel.test.jsx`):** **11/11 tes lulus** (6 tes KV1 termasuk F2 `klaim_termin_tagihan` & F3 shift sore + 5 tes regresi panel cicilan kasir).
- [x] **ESLint (`npm run lint -w @dentiva/clinic`):** **0 error** pada seluruh proyek.
- [x] **Build produksi & terisolasi (`vite build` & `vite build --mode desktop --outDir dist-e2e`):** **Lulus**.
- [x] **Batasan berkas:** Hanya menyentuh `apps/clinic/src/**` dan `docs/tim/serah-terima/KV1-UI.md`. Tanpa dependensi npm baru.

---

## 3. Bukti Visual & Pemeriksaan Angka Tangkapan Layar

Lokasi berkas: `apps/clinic/test-results/kv1-screenshots/`

| Tampilan | Terang 1440 | Terang 375 | Gelap 1440 | Gelap 375 | Status |
|---|---|---|---|---|---|
| Modal Tutup Kasir Harian (Resepsionis · `/resepsionis/pembayaran`) | `kv1-tutup-kasir--light--desktop-1440.png` | `kv1-tutup-kasir--light--mobile-375.png` | `kv1-tutup-kasir--dark--desktop-1440.png` | `kv1-tutup-kasir--dark--mobile-375.png` | Terverifikasi (dibuka via `read_file`) |
| Tab Piutang (AR) Admin · Agregat Bebas PHI (`/admin/laporan?tab=piutang`) | `kv1-piutang-admin--light--desktop-1440.png` | `kv1-piutang-admin--light--mobile-375.png` | `kv1-piutang-admin--dark--desktop-1440.png` | `kv1-piutang-admin--dark--mobile-375.png` | Terverifikasi (dibuka via `read_file`) |
| Tab Piutang (AR) Resepsionis · Daftar + Tombol WA (`/resepsionis/pembayaran`) | `kv1-piutang-resepsionis--light--desktop-1440.png` | `kv1-piutang-resepsionis--light--mobile-375.png` | `kv1-piutang-resepsionis--dark--desktop-1440.png` | `kv1-piutang-resepsionis--dark--mobile-375.png` | Terverifikasi (dibuka via `read_file`) |

### 3.1 Pemeriksaan Angka Tutup Kasir Harian (Shift Sore F3 · `2026-12-20`)

| Pos Rekonsiliasi | Nilai pada Layar | Cek Silang Manual |
|---|---:|---|
| Kas Awal | Rp 300.000 | Modal awal shift sore |
| Penerimaan Tunai (Jendela Shift) | + Rp 450.000 | `450.000 + 200.000 − 200.000 = 450.000` (tidak menghitung shift pagi) |
| **Kas Diharapkan di Laci** | **Rp 750.000** | `300.000 + 450.000 = 750.000` (cocok 100%) |
| Non-Tunai: Transfer Bank | Rp 0 | — |
| Non-Tunai: QRIS | Rp 250.000 | — |
| Non-Tunai: Kartu Debit | Rp 1.500.000 | — |
| Non-Tunai: Kartu Kredit | Rp 600.000 | — |
| Non-Tunai: Asuransi | Rp 1.000.000 | — |
| **Total Non-Tunai** | **Rp 3.350.000** | `0 + 250.000 + 1.500.000 + 600.000 + 1.000.000 = 3.350.000` (cocok 100%) |
| **Total Uang Masuk Shift Sore** | **Rp 3.800.000** | `450.000 + 3.350.000 = 3.800.000` (cocok 100%) |
| Kas Fisik Aktual & Selisih | Rp 750.000 / **Saldo kas cocok Rp 0** | `750.000 − 750.000 = 0` |
| Riwayat Shift Pagi Ditutup | Diharapkan Rp 1.350.000 · Aktual Rp 1.350.000 · Selisih Rp 0 | `500.000 + 850.000 = 1.350.000` (cocok 100%) |

### 3.2 Pemeriksaan Angka Piutang / AR Aging (`as_of = 2026-12-20`)

| Bucket Umur | Jumlah Item | Nominal Piutang | Porsi % |
|---|---:|---:|---:|
| **0–30 Hari** | 2 item | Rp 2.700.000 | 33,75% |
| **31–60 Hari** | 2 item | Rp 2.500.000 | 31,25% |
| **61–90 Hari** | 1 item | Rp 1.200.000 | 15,0% |
| **> 90 Hari** | 1 item | Rp 1.600.000 | 20,0% |
| **Total 4 Bucket = Kartu Total Piutang** | **6 item** | **Rp 8.000.000** | **100,0%** |

Verifikasi tambahan:
- Tagihan `Rp 3.400.000` + Cicilan `Rp 4.600.000` = `Rp 8.000.000` (cocok 100%).
- Tunggakan > 60 Hari: `Rp 1.200.000 + Rp 1.600.000 = Rp 2.800.000` (`2 item perlu prioritas`, cocok 100%).
- Collection Ratio: `Rp 8.800.000 / Rp 10.000.000 = 88,0%` (cocok 100%).
- **Admin:** hanya menampilkan angka agregat + pemberitahuan privasi (0 nama pasien, 0 No. RM, 0 tombol WA).
- **Resepsionis:** menampilkan daftar 6 tagihan/termin menunggak dengan tombol **"Kirim pengingat WA"** (`https://wa.me/62...`) tanpa diagnosis medis.
