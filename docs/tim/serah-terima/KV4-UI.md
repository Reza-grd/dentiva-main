# Serah Terima Paket KV4-UI — Simulator Keuangan, Audit Acak 5 RM & Pesan Ramah F4

- **Tanggal:** 30 November 2026
- **Agen:** Agen C · Pengembang UI KV4 & Pesan Ramah F4
- **Cabang:** `antigravity/KV-ui` (worktree `D:\dentiva\antigravity-gabungan`, di atas tag `rilis-kv0-kv2`)
- **Kontrak Backend:** KV4 (`20261225090000_kv4_simulator_audit_5rm.sql` + `docs/tim/serah-terima/KV4.md` + `docs/tim/penyelidikan/spesifikasi-kv4.md`)
- **Status:** Selesai, teruji (Vitest + ESLint + Build), dan seluruh 12 tangkapan layar telah dibuka & diperiksa

---

## 1. Ringkasan Pekerjaan

1. **`apps/clinic/src/services/clinicalAuditService.js`:**
   - Membungkus 3 RPC KV4: `pilih_audit_acak`, `simpan_hasil_audit_klinis`, dan `ringkasan_audit_klinis_admin`.
   - Konstanta 4 indikator checklist (`CHECKLIST_INDIKATOR_KV4`) dan helper skor otomatis `hitungSkorChecklist`.
2. **`apps/clinic/src/components/financial/FinancialSimulatorPage.jsx`:**
   - Simulator keuangan & skema gaji dokter 100% di klien (bebas PHI, berlabel **Simulasi**), membandingkan Skema A (`Bagi Hasil 40%`) vs Skema B (`Gaji Rp 5 jt + Tier 25%/35%`) pada 3 skenario (**Sepi**, **Sedang**, **Rame**) secara real-time.
   - Mengekspor fungsi murni `hitungSkenarioSkema` dan `bandingkanDuaSkema` yang teruji Vitest.
3. **`apps/clinic/src/components/audit/ClinicalAudit5RmPage.jsx`:**
   - **Mode Dokter PJ Medis (`role === 'dokter' && is_medical_director`):** pemilih bulan, tombol *"Pilih 5 Rekam Medis Acak"* (`pilih_audit_acak`), daftar 5 sampel RM, form 4 indikator checklist (`Ya`/`Tidak`), skor otomatis 0–100, catatan pembinaan, simpan draf & tandai selesai (`simpan_hasil_audit_klinis`).
   - **Mode Admin (`role === 'admin'`):** hanya memanggil `ringkasan_audit_klinis_admin` (agregat skor & 4 persentase kepatuhan bulanan) + banner privasi — **0 PHI** (tanpa nama pasien, No. RM, nama dokter, maupun catatan klinis).
   - **Mode Dokter Non-PJ Medis:** pesan informasi sopan bahwa audit acak khusus Dokter PJ Medis tanpa memanggil RPC.
4. **Pesan Ramah F4 (`apps/clinic/src/components/medical-record/MedicalRecordForm.jsx`):**
   - Menambahkan helper teruji `formatPesanGagalHapusKunjungan` di `handleConfirmDeleteVisit`: bila `visitService.deleteVisit` ditolak oleh pemicu F4 (`"Tagihan sudah menerima pembayaran..."` / `"Pembayaran lunas tidak boleh dihapus..."`), menampilkan pesan Bahasa Indonesia yang ramah (*"Kunjungan tidak dapat dihapus karena tagihan sudah menerima pembayaran. Batalkan tagihan melalui Kasir terlebih dahulu agar tercatat sebagai koreksi."*).
5. **Rute & Navigasi (`App.jsx` & `components/common/Sidebar.jsx`):**
   - Menambahkan `/admin/simulator` (*Simulator Gaji*), `/admin/audit-klinis` (*Audit Klinis 5 RM*), dan `/dokter/audit-klinis` (*Audit Klinis 5 RM*).
   - Tidak menyentuh `LaporanPage.jsx`, `LabaRugiKpiTab.jsx`, atau `pnlKpiService.js` milik Agen B.
6. **Fixture Bersama & Tes Vitest:**
   - `apps/clinic/src/test/fixtures/kv4SimulatorAuditFixtures.js`
   - `apps/clinic/src/test/kv4UiAndDeleteVisit.test.jsx`

---

## 2. Gerbang Mutu

- [x] **Vitest (`src/test/kv4UiAndDeleteVisit.test.jsx`, env CI, di bawah kunci berat):** **6/6 tes lulus** (perhitungan murni simulator, interaksi real-time simulator, mode Admin 0 PHI, mode Dokter PJ Medis, mode Dokter non-PJ, dan pesan ramah F4).
- [x] **ESLint (`npm run lint -w @dentiva/clinic`):** **0 error**.
- [x] **Build terisolasi (`vite build --mode desktop --outDir dist-e2e`):** **Lulus**.
- [x] **Batas berkas eksklusif:** Hanya menyentuh berkas yang ditetapkan Koordinator; 0 bentrok dengan Agen B.

---

## 3. Bukti Visual & Pemeriksaan Angka Tangkapan Layar

Lokasi berkas: `apps/clinic/test-results/kv4-screenshots/`

| Tampilan | Terang 1440 | Terang 375 | Gelap 1440 | Gelap 375 | Status |
|---|---|---|---|---|---|
| Simulator Keuangan & Skema Gaji (`/admin/simulator`) | `kv4-simulator--light--desktop-1440.png` | `kv4-simulator--light--mobile-375.png` | `kv4-simulator--dark--desktop-1440.png` | `kv4-simulator--dark--mobile-375.png` | Terverifikasi (dibuka via `read_file`) |
| Audit 5 RM · Admin Agregat Bebas PHI (`/admin/audit-klinis`) | `kv4-audit-admin--light--desktop-1440.png` | `kv4-audit-admin--light--mobile-375.png` | `kv4-audit-admin--dark--desktop-1440.png` | `kv4-audit-admin--dark--mobile-375.png` | Terverifikasi (dibuka via `read_file`) |
| Audit 5 RM · Dokter PJ Medis (`/dokter/audit-klinis`) | `kv4-audit-pj--light--desktop-1440.png` | `kv4-audit-pj--light--mobile-375.png` | `kv4-audit-pj--dark--desktop-1440.png` | `kv4-audit-pj--dark--mobile-375.png` | Terverifikasi (dibuka via `read_file`) |

### 3.1 Verifikasi Aritmetika Simulator Keuangan (Skenario Sedang · Omzet Rp 60.000.000)

| Komponen | Skema A (`Bagi Hasil 40%`) | Skema B (`Gaji Rp 5 jt + Tier 25%/35%`) | Cek Manual |
|---|---:|---:|---|
| Modal Bahan (8%) + Lab (10%) | Rp 10.800.000 | Rp 10.800.000 | `4.800.000 + 6.000.000` |
| Basis Fee (`bahan_dan_lab`) | Rp 49.200.000 | Rp 49.200.000 | `60.000.000 − 10.800.000` |
| Pendapatan Dokter | **Rp 19.680.000** | **Rp 17.720.000** | A: `40% × 49,2 jt`; B: `5 jt + (25% × 45 jt) + (35% × 4,2 jt)` |
| Biaya Operasional Tetap | Rp 18.000.000 | Rp 18.000.000 | Tetap bulanan |
| **Laba Bersih Owner** | **Rp 11.520.000** | **Rp 13.480.000** | Selisih B − A = **+Rp 1.960.000** (cocok 100%) |

### 3.2 Verifikasi Angka Audit Acak 5 RM (`2026-12-01`)
- **Dokter PJ Medis:** `2 / 5` selesai (`#1 Nadia Putri` Skor `100`, `#2 Fajar Nugroho` Skor `75`, `#3–#5` Draf) → rata-rata skor `(100 + 75) / 2 = 87,5 / 100`.
- **Admin (0 PHI):** Desember 2026 `2 / 5`, Skor `87,5`, Diagnosis `100%`, Consent `50%`, Rencana `100%`, Dokumentasi `100%`; November 2026 `5 / 5`, Skor `95`, Consent `80%`. Tidak ada nama pasien, No. RM, nama dokter, maupun catatan klinis yang tampil.
