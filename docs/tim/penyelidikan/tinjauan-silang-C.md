# Tinjauan Silang Agen C — Antarmuka KV0 & KV1 (`antigravity/KV-ui`)

- **Peninjau:** Agen D · Peneliti & Penguji Silang (read-only)
- **Tanggal:** 2026-11-30
- **Rentang Commit Ditinjau (`D:\dentiva\antigravity-gabungan`):** `22ff041..742bb81` (4 commit: `04fed76`, `a263fbd`, `a4f8059`, `742bb81`)
- **Status Umum:** **Lulus (Siap Merge)** — tidak ada temuan kritis, tidak ada pelanggaran batas berkas, tidak ada kebocoran PHI, dan seluruh angka fixture 100% cocok dengan panduan `fixture-kv0-kv1.md`. Terdapat 2 catatan sedang (edge case sinkronisasi pratinjau shift & reload klaim F2) serta 2 catatan minor.

---

## 1. Ringkasan Hasil Pemeriksaan Per Area

| Area | Status | Catatan Singkat |
|---|---|---|
| **Batasan Berkas (`git diff --stat`)** | ✅ Lulus 100% | 14 berkas: 12 berkas di `apps/clinic/src/**` + `docs/tim/serah-terima/KV0-UI.md` & `KV1-UI.md`. Tidak menyentuh `supabase/**`, `package.json`, `App.jsx`, atau file terlarang. |
| **Integrasi RPC KV0 (`report_profitability_summary`)** | ✅ Lulus | `costingService.getProfitabilityReport` 100% memakai `supabase.rpc('report_profitability_summary', { p_start, p_end })`; `ProfitabilityReport.jsx` bersih dari akses tabel mentah/PHI. |
| **Integrasi RPC KV1 (`buka_kasir`, `tutup_kasir`, `koreksi_shift_kasir`, `report_ar_aging`, `klaim_termin_tagihan`)** | ⚠️ Baik (2 sedang) | Nama RPC & parameter 100% cocok dengan backend KV1; ada 2 edge case (jendela pratinjau `getLiveShiftSummary` vs server `tutup_kasir`, dan `claimedInstallmentId` pasca reload halaman di `PaymentForm.jsx`). |
| **Konsistensi Fixture (`kv0Kv1Fixtures.js` vs `fixture-kv0-kv1.md`)** | ✅ Lulus 100% | Seluruh angka KV0 (Rp5.400.000 / modal Rp1.315.000 / margin Rp4.085.000 / 75,65%), KV1A Shift Sore (kas awal Rp300.000 + tunai Rp450.000 = Rp750.000; non-tunai Rp3.350.000; total Rp3.800.000) & Shift Pagi (Rp1.350.000), serta KV1B AR Aging 4 bucket (Rp8.000.000 = tagihan Rp3.400.000 + cicilan Rp4.600.000; collection ratio 88,00%) cocok 100%. |
| **Keamanan Pengingat `wa.me` Manual** | ✅ Lulus | `buatTautanPengingatPiutangWa` hanya memuat nama pasien, nama klinik, referensi tagihan/termin, tanggal acuan, dan sisa piutang — **0 diagnosis / catatan medis**; memakai `encodeURIComponent` + `rel="noopener noreferrer"`. |
| **Anti-PHI untuk Admin** | ✅ Lulus | Di `AccountsReceivableTab.jsx`, `daftarPiutang` dipaksa `[]` saat `!isResepsionis` dan menampilkan kotak informasi privasi (lapisan pertahanan kedua selain RLS/RPC backend). |

---

## 2. Daftar Temuan Rinci

### [SEDANG-1] Jendela pratinjau `getLiveShiftSummary` memakai `opened_at`, sedangkan server `tutup_kasir` (F3) memakai `coalesce(prev.closed_at, awal hari WIB)`
- **Lokasi:**
  - `apps/clinic/src/services/cashierShiftService.js:132–141`
  - `apps/clinic/src/components/payment/CashierClosingModal.jsx:93–98`
- **Detail:**
  - Backend `tutup_kasir` (`20261221090000_kv1_kasir_piutang.sql:450–453`) menghitung `window_start = coalesce(max(closed_at shift sebelumnya di shift_date), shift_date 00:00 WIB)`.
  - Di UI, `CashierClosingModal.jsx` mengirim `aktif.opened_at` ke `getLiveShiftSummary`. Akibatnya:
    1. Pada **shift pertama** di hari itu: jika ada transaksi sebelum kasir mengklik "Buka Shift", pratinjau UI tidak menampilkannya, tetapi server `tutup_kasir` ikut menghitungnya.
    2. Pada **shift kedua**: jika ada transaksi di jeda antara `closed_at` shift 1 dan `opened_at` shift 2, pratinjau UI berbeda dari angka final server.
  - Dampaknya: kasir yang memasukkan `actual_cash_idr` sesuai angka pratinjau UI dapat terkena penolakan *"Catatan wajib diisi apabila terdapat selisih kas"* saat server menghitung angka final.
- **Rekomendasi:** Di `CashierClosingModal.jsx:loadData`, cari shift tertutup terakhir pada `shift_date` yang sama (`prevClosed`) lalu kirim `prevClosed?.window_end || prevClosed?.closed_at || null` (bila `null`, `getLiveShiftSummary` otomatis memakai `${shiftDate}T00:00:00+07:00`, dan bila ada `prevClosed`, pakai `.gt('received_at', prevClosedAt)` agar 100% identik dengan server).

### [SEDANG-2] `PaymentForm.jsx` (F2): `claimedInstallmentId` tidak dihidrasi saat memuat ulang tagihan `pending`/`partial` lama
- **Lokasi:** `apps/clinic/src/components/payment/PaymentForm.jsx:85, 396–436`
- **Detail:** `claimedInstallmentId` dimulai dari `null` di state komponen. Alur simpan baru, ubah termin, dan batal termin dalam satu sesi berjalan baik; namun jika kasir menutup halaman lalu membuka ulang tagihan `pending`/`partial` yang sudah memiliki klaim di `payment_installment_claims`, kemudian menghapus pilihan termin, `claimedInstallmentId` bernilai `null` sehingga `klaimTerminTagihan({ amountIdr: 0 })` tidak terpanggil.
- **Rekomendasi:** Saat `existingPayment` berstatus `pending`/`partial` dimuat, baca klaim aktif dari `payment_installment_claims` (RLS sudah mengizinkan `SELECT` untuk `resepsionis`) untuk menginisialisasi `claimedInstallmentId` (dapat dikerjakan di iterasi pemolesan ringan).

### [MINOR-1] `LaporanPage.jsx` menambah tab `'piutang'` — catat koordinasi untuk tab KV3 (`'laba-rugi-kpi'`)
- **Lokasi:** `apps/clinic/src/components/reports/LaporanPage.jsx:11–15`
- **Detail:** `LaporanPage.jsx` kini memiliki 3 tab (`keuangan`, `piutang`, `tahunan`). Pada paket KV3 nanti, tab **"Laba Rugi & KPI"** akan menjadi tab keempat — pastikan Koordinator menyelaraskan merge `LaporanPage.jsx` tanpa menimpa tab `piutang`.

### [MINOR-2] `AccountsReceivableTab.jsx`: `getTodayLocal()` memakai zona waktu browser
- **Lokasi:** `apps/clinic/src/components/financial/AccountsReceivableTab.jsx:87` & `CashierClosingModal.jsx:60–61`
- **Detail:** Untuk pengguna di WITA/WIT menjelang tengah malam, `getTodayLocal()` bisa berbeda 1 hari dari WIB server (`buka_kasir` memvalidasi hari ini/kemarin WIB). Risiko rendah karena server tetap memvalidasi, namun baik diselaraskan ke helper tanggal WIB bila tersedia nanti.
