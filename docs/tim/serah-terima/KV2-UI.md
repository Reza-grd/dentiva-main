# Serah Terima Paket KV2-UI — Antarmuka Penggajian Cash-Basis, Tier Progresif, Bonus, PJ Medis & Peringatan T3

- **Tanggal:** 30 November 2026
- **Agen:** Agen C · Pengembang UI KV0, KV1 & KV2
- **Cabang:** `antigravity/KV-ui` (worktree `D:\dentiva\antigravity-gabungan`, sudah disinkronkan dengan `origin/antigravity/KV-keuangan-v2`)
- **Kontrak Backend:** KV2 (`20261222090000_kv2_penggajian_recall_struktur.sql` + `20261222120000_kv2_penggajian_cash_basis.sql` + `docs/tim/serah-terima/KV2.md`)
- **Status:** Selesai, teruji (Vitest + ESLint + Build), dan seluruh 12 tangkapan layar telah dibuka & diperiksa

---

## 1. Ringkasan Pekerjaan

1. **Perluasan `apps/clinic/src/services/payrollService.js`:**
   - Label & validasi KV2: `fee_basis` (`cash_collected` | `production`), `discount_policy` (`shared_net` | `clinic_absorbs`), `nominal_per_recall` & `nominal_per_recall_idr`, `DETAIL_KIND_LABELS` (`tindakan`, `per_pasien`, `paket_cicilan`, `tier_adjustment`, `bonus`).
   - CRUD **Tier Fee Progresif (`staff_fee_tiers`)** dengan validasi anti-overlap klien `validasiFeeTier` (selaras dengan trigger `sft_cek_tidak_tumpang_tindih`).
   - CRUD **Aturan Bonus Klinik (`clinic_bonus_rules`)** untuk 4 jenis (`revenue_target_pct`, `profit_share_pct`, `team_target_flat`, `recall_arrival_flat`) dengan validasi `validasiBonusRule` (persen ≤ 100%).
   - RPC **Dokter Penanggung Jawab Medis**: `setPenanggungJawabMedis(userId)` → `set_penanggung_jawab_medis(p_user_id)`.
2. **Pembaruan `apps/clinic/src/components/payroll/StaffCompensationSettings.jsx`:**
   - Panel **Dokter Penanggung Jawab Medis (PJ Medis)** dengan dropdown dokter aktif & tombol "Tetapkan PJ Medis", serta badge `PJ Medis` di baris dokter terpilih.
   - Form profil diperluas dengan `fee_basis`, `discount_policy`, opsi `nominal_per_recall`, dan `nominal_per_recall_idr`.
   - Tombol & modal **Tier Progresif** per profil staf untuk tambah/edit/hapus braket (`tier_order`, `min_basis_idr`, `max_basis_idr`, `fee_percent`).
3. **Komponen Baru `apps/clinic/src/components/payroll/ClinicBonusRulesSettings.jsx` & Tab ke-3 di `PayrollPage.jsx`:**
   - Tab **"Aturan Bonus Klinik"** di `/admin/penggajian` untuk CRUD 4 jenis bonus, `target_idr`, `bonus_value`, `staff_profile_id`, `eligible_categories`, `split_method`, `require_payment`, serta toggle aktif/nonaktif & hapus.
4. **Pembaruan `apps/clinic/src/components/payroll/PayrollRunPage.jsx` & `PayrollStaffWidget.jsx`:**
   - **Banner Peringatan T3 (`koreksi_lintas_periode`)**: bila `koreksi_lintas_periode.length > 0`, menampilkan banner peringatan persis bertuliskan:
     **"Ada koreksi pembayaran dari periode sebelumnya. Sesuaikan lewat potongan manual bila perlu."**
     beserta tabel ringkasan (`tanggal`, `delta_idr`, `staf_terkait`, tanpa nama pasien & data klinis).
   - Kolom **Bonus Otomatis (`auto_bonus_idr`)** terpisah dari **Bonus Manual (`manual_bonus_idr`)** pada tabel penggajian admin, kartu ringkasan, dan tabel Slip Gaji Saya (`PayrollStaffWidget.jsx`), plus badge `detail_kind` di modal rincian fee staf dan `Estimasi Bonus` pada kartu estimasi staf.
5. **Fixture Bersama & Tes Vitest:**
   - `apps/clinic/src/test/fixtures/kv2PayrollFixtures.js`
   - `apps/clinic/src/test/payrollKv2Ui.test.jsx`

---

## 2. Gerbang Mutu

- [x] **Vitest (dengan env CI, di bawah kunci berat):** **14/14 tes lulus** (3 suite):
  - `src/test/payrollKv2Ui.test.jsx` (**5/5 lulus** — validasi anti-overlap tier & bonus, PJ Medis + modal tier, CRUD aturan bonus, banner T3 + kolom Bonus Otomatis/Manual, widget estimasi & slip staf)
  - `src/test/payrollUi.test.jsx` (**5/5 lulus** — seluruh tes regresi B5 tetap lulus tanpa diubah)
  - `src/test/payrollService.test.jsx` (**4/4 lulus**)
- [x] **ESLint (`npm run lint -w @dentiva/clinic`):** **0 error** pada seluruh proyek.
- [x] **Build terisolasi (`vite build --mode desktop --outDir dist-e2e`):** **Lulus**.
- [x] **Batasan berkas:** Hanya menyentuh `apps/clinic/src/**` dan `docs/tim/serah-terima/KV2-UI.md`. Tanpa dependensi npm baru.

---

## 3. Bukti Visual & Pemeriksaan Angka Tangkapan Layar

Lokasi berkas: `apps/clinic/test-results/kv2-screenshots/`

| Tampilan | Terang 1440 | Terang 375 | Gelap 1440 | Gelap 375 | Status |
|---|---|---|---|---|---|
| Hitung Penggajian + Banner Peringatan T3 + Bonus Oto/Manual | `kv2-hitung-t3--light--desktop-1440.png` | `kv2-hitung-t3--light--mobile-375.png` | `kv2-hitung-t3--dark--desktop-1440.png` | `kv2-hitung-t3--dark--mobile-375.png` | Terverifikasi (dibuka via `read_file`) |
| Kompensasi Staf + Panel PJ Medis + Tombol Tier Progresif | `kv2-kompensasi-pj--light--desktop-1440.png` | `kv2-kompensasi-pj--light--mobile-375.png` | `kv2-kompensasi-pj--dark--desktop-1440.png` | `kv2-kompensasi-pj--dark--mobile-375.png` | Terverifikasi (dibuka via `read_file`) |
| Aturan Bonus Klinik (CRUD 4 Jenis Bonus) | `kv2-aturan-bonus--light--desktop-1440.png` | `kv2-aturan-bonus--light--mobile-375.png` | `kv2-aturan-bonus--dark--desktop-1440.png` | `kv2-aturan-bonus--dark--mobile-375.png` | Terverifikasi (dibuka via `read_file`) |

### Tabel Pemeriksaan Angka pada Tangkapan Layar (`kv2PayrollFixtures.js`)

| Staf | Gaji + Tunjangan | Fee | Bonus Otomatis | Bonus Manual | Potongan | Dibayarkan |
|---|---:|---:|---:|---:|---:|---:|
| **drg. Rina** (PJ Medis · Dokter) | Rp 5.500.000 | Rp 14.750.000 | Rp 2.200.000 | Rp 0 | Rp 200.000 | **Rp 22.250.000** |
| **Sari** (Resepsionis) | Rp 3.000.000 | Rp 30.000 | Rp 530.000 | Rp 100.000 | Rp 0 | **Rp 3.660.000** |
| **Total Kartu Ringkasan** | **Rp 8.500.000** | **Rp 14.780.000** | **Rp 2.730.000** | **Rp 100.000** | **Rp 200.000** | **Rp 25.910.000** |

Verifikasi konsistensi manual:
- Total Bonus: `2.730.000 (Otomatis) + 100.000 (Manual) = 2.830.000` (cocok 100%).
- Grand Total: `8.500.000 + 14.780.000 + 2.830.000 − 200.000 = 25.910.000 = 22.250.000 + 3.660.000` (cocok 100%).
- Banner T3: menampilkan teks persis `"Ada koreksi pembayaran dari periode sebelumnya. Sesuaikan lewat potongan manual bila perlu."` serta 2 baris koreksi (`03 Des 2026 | -Rp 500.000 | drg. Rina` dan `07 Des 2026 | -Rp 250.000 | drg. Rina, Sari`), bebas PHI.
- Aturan Bonus Klinik: 3 aturan aktif tampil rapi (`Bonus Target Omzet (%)` Rp 80.000.000 / `2%`, `Bagi Hasil Kelebihan Target / Laba (%)` Rp 70.000.000 / `10%`, `Bonus Recall Pasien Datang (Rp/Pasien)` Rp 10.000 / `Wajib ada pembayaran`).
