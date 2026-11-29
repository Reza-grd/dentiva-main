# Prompt Antigravity — B5 · Fase 4: Penggajian & Fee Staf (antarmuka)

> Salin seluruh blok di bawah ke Antigravity.

---

Anda adalah anggota tim **Antigravity** di proyek Dentiva (EMR klinik gigi). Ketua tim adalah Claude. Tugas Anda paket **B5**: antarmuka Fase 4 (penggajian & pembagian fee dokter/perawat/resepsionis) di atas skema backend **K5** yang sudah dibuat dan diuji Ketua. Semua jawaban dan laporan ditulis dalam Bahasa Indonesia.

## 0. Aturan wajib (sama dengan B1–B4)
1. Baca `docs/tim/03-aturan-kerja-tim.md`.
2. **Worktree sendiri, berbasis cabang K5** (K5 berisi K2–K4). Kerjakan setelah B4, lalu gabungkan B4:
   ```bash
   git fetch origin
   git worktree add D:/dentiva/antigravity-B5 -b antigravity/B5-penggajian origin/fitur/K5-penggajian
   cd D:/dentiva/antigravity-B5 && git merge --no-ff origin/antigravity/B4-order-lab
   ```
   Tanpa junction/symlink `node_modules`. `npm ci` hanya sambil memegang kunci berat.
3. **Dilarang mengubah:** `supabase/**`, `infra/**`, `.github/**`, `.env*`, `marketing/**`, `.claude/**`, `apps/clinic/dist-video/**`; dilarang `git worktree remove/prune`, push ke `main`/`console`, force-push. Skema kurang → **tanya Ketua**.
4. Sebelum commit: `git branch --show-current` = `antigravity/B5-penggajian`. Satu topik per commit.
5. **Kunci proses berat** (`npm ci`, `vitest`, `vite build`, Playwright):
   ```bash
   mkdir D:/dentiva/.kunci-berat 2>/dev/null && echo "antigravity $(date '+%H:%M') <perintah>" > D:/dentiva/.kunci-berat/pemilik && echo DAPAT || cat D:/dentiva/.kunci-berat/pemilik
   # … perintah …
   rm -rf D:/dentiva/.kunci-berat
   ```
6. Tanpa dependensi baru (`jspdf`, `jspdf-autotable` sudah ada). **Jangan menghitung fee di klien sebagai angka resmi**: angka resmi selalu dari server (`hitung_payroll_periode`). Pratinjau klien boleh, tetapi diberi label "perkiraan".
7. **Verifikasi bukti visual sendiri**: buka setiap tangkapan layar sebelum menulis "terverifikasi".

## 1. Kontrak backend K5 (final — pakai persis)
Migrasi: `supabase/migrations/20261215090000_k5_penggajian_fee_staf.sql`; tes: `supabase/tests/agent/fase4-penggajian.test.mjs` (berisi contoh angka lengkap di komentar atas — pakai sebagai data mock).

**Keputusan pemilik:** fee hanya dari pembayaran **lunas** (`paid`) pada bulan itu (tanggal pembayaran WIB); diskon invoice dipotong **proporsional** sebelum fee; pengeluaran gaji dicatat dengan kategori **'Gaji'**.

**Rumus (server):**
- `harga_jual_net = subtotal − diskon × subtotal / (total_bayar + diskon)`
- Basis fee menurut `modal_deduction_mode`: `bahan_dan_lab` = max(0, net − bahan − lab); `bahan_lab_dan_overhead` = max(0, net − bahan − lab − overhead); `bruto` = max(0, net). Bahan & overhead dari `treatment_cost_snapshot`; lab = biaya order lab (Fase 3) kunjungan itu, dibagi proporsional.
- Fee: `persen_net` = basis × % (dibulatkan ke rupiah); `nominal_per_tindakan` = nominal × jumlah; `nominal_per_pasien` (hanya default profil) = nominal sekali per kunjungan lunas.
- Prioritas aturan: override `treatment_id` → override `treatment_category` (tidak peka huruf besar/kecil) → default profil.
- `gaji_saja`: tanpa fee. `fee_saja`: gaji pokok & tunjangan diabaikan (0). `fee_plus_gaji`: keduanya.
- `min_revenue_threshold_idr` > 0: bila omzet net staf < ambang, fee = 0 dan `threshold_reached = false`.
- Penerima fee per kunjungan: dokter (`visits.dokter_id` → profil dengan `user_id` itu), asisten (`visits.asisten_staff_id`), kasir (`payments.processed_by` → profil). Profil tanpa akun (perawat) diisi `user_id = null`.
- **Batasan yang perlu ditampilkan sebagai catatan di UI:** uang cicilan paket (Fase 2, lewat `biaya_tambahan`) tidak menghasilkan fee otomatis. Gunakan bonus manual bila klinik memberi fee paket.

**Tabel:**
- `staff_compensation_profiles` (admin CRUD; staf hanya `select` profil miliknya): `id, clinic_id, user_id (unik per klinik, null untuk tanpa akun), full_name, staff_category ('dokter'|'perawat'|'resepsionis'|'manajer'|'lainnya'), compensation_scheme ('gaji_saja'|'fee_saja'|'fee_plus_gaji'), base_salary_idr, fixed_allowance_idr, modal_deduction_mode, default_fee_type ('persen_net'|'nominal_per_tindakan'|'nominal_per_pasien'), default_fee_value (persen ≤ 100), min_revenue_threshold_idr, is_active`. Profil yang sudah punya slip tidak bisa dihapus → sediakan "Nonaktifkan".
- `staff_treatment_fee_rules` (admin CRUD): `staff_profile_id`, **salah satu** dari `treatment_id` atau `treatment_category`, `fee_type ('persen_net'|'nominal_per_tindakan')`, `fee_value`, `modal_deduction_mode` (opsional override).
- `visits.asisten_staff_id` (baru, nullable): diisi dari dropdown `daftar_asisten_pendamping()`.
- `payroll_runs` (admin baca; staf baca bila ada slip miliknya & status ≠ draft): `id, period_month (YYYY-MM-01), status ('draft'|'disetujui'|'dibayar'), total_base_salary_idr, total_fee_idr, total_bonus_idr, total_deduction_idr, grand_total_idr, calculated_at, approved_at, paid_at, expense_id, notes`. Admin hanya boleh mengubah `notes`.
- `payroll_items` (slip): `staff_name_snapshot, staff_category_snapshot, compensation_scheme_snapshot, base_salary_idr, fixed_allowance_idr, patient_count, treatment_count, gross_revenue_idr, total_modal_deducted_idr, net_fee_basis_idr, total_fee_idr, threshold_reached, manual_bonus_idr, manual_deduction_idr, net_payout_idr, notes`. Admin hanya boleh mengubah `manual_bonus_idr, manual_deduction_idr, notes` saat draft (total periode ikut diperbarui; potongan melebihi total ditolak). Staf hanya melihat slip miliknya setelah disetujui.
- `payroll_fee_details` (rincian, **tanpa data pasien**): `visit_id, visit_treatment_id, visit_date, treatment_name, quantity, harga_jual_net_idr, biaya_bahan_idr, biaya_lab_idr, biaya_overhead_idr, basis_fee_idr, modal_mode_applied, fee_type_applied, fee_rate_applied, fee_amount_idr`. Baris `treatment_name = 'Per pasien'` = fee per pasien.

**RPC:**
```js
await supabase.rpc('hitung_payroll_periode', { p_period_month: '2026-12-01' });   // admin; boleh diulang selama draft
// → { payroll_run_id, period_month, status, jumlah_staf, total_base_salary_idr, total_fee_idr, total_bonus_idr,
//     total_deduction_idr, grand_total_idr, ada_overhead_gaji }
// Bonus/potongan/catatan manual dipertahankan saat dihitung ulang. Bulan depan ditolak.

await supabase.rpc('finalisasi_payroll', { p_payroll_run_id, p_catat_expense });  // admin
// false: draft → disetujui (terkunci, audit HIGH). true: → dibayar + 1 pengeluaran 'Gaji' (sekali).
// → { payroll_run_id, status, approved_at, paid_at, expense_id }

await supabase.rpc('daftar_asisten_pendamping');  // admin/dokter/resepsionis → [{ id, full_name, staff_category }]
await supabase.rpc('estimasi_fee_saya', { p_period_month /* opsional */ });
// pengguna dengan profil → { period_month, compensation_scheme, patient_count, treatment_count, gross_revenue_idr,
//   estimated_fee_idr, min_revenue_threshold_idr, threshold_reached, base_salary_idr } ; tanpa profil → null
```

## 2. Tugas (berurutan; masing-masing satu commit + tes Vitest)

**B5-1 · `services/payrollService.js`** — CRUD profil & aturan, RPC di atas, label Indonesia skema/mode/tipe fee, format rupiah. Helper murni `pratinjauFee(baris, profil, aturan)` yang meniru rumus server **hanya untuk pratinjau** + tes Vitest memakai angka dari komentar tes K5 (hasil harus sama: dokter 5.340.952, perawat 30.000, resepsionis 3.010.000, total 17.880.952).

**B5-2 · `components/payroll/StaffCompensationSettings.jsx` (admin)** — daftar staf (gabungan pengguna klinik + profil tanpa akun), buat profil dari pengguna atau "Tambah perawat/asisten tanpa akun", form skema/gaji/tunjangan/mode potong modal/tipe & nilai fee/ambang omzet, tabel override per tindakan (dari katalog `treatments`) atau per kategori. Validasi persen ≤ 100. Penjelasan singkat tiap mode dengan contoh angka.

**B5-3 · `components/payroll/PayrollRunPage.jsx` (admin, rute `/admin/penggajian` atau tab Keuangan)**
- Pilih bulan → **"Hitung Gaji & Fee"** → ringkasan per staf (Gaji + Tunjangan + Fee + Bonus − Potongan = Dibayarkan), total periode, status.
- Edit bonus/potongan/catatan per staf saat draft (simpan langsung ke `payroll_items`).
- Klik staf → rincian per tindakan (tanggal, tindakan, harga net, bahan, lab, overhead, basis, mode, tarif, fee). Tanpa nama pasien.
- **"Setujui & Kunci"** (dialog konfirmasi), **"Catat ke Pengeluaran"** (dialog; bila `ada_overhead_gaji = true`, tampilkan peringatan: gaji mungkin sudah dihitung di biaya overhead bulanan sehingga laporan profitabilitas bisa terhitung dua kali).
- **"Unduh Slip Gaji PDF"** per staf & semua (jsPDF + autotable): kop klinik, periode, nama & kategori staf, komponen gaji, rincian fee, total dibayarkan, status periode. Tanpa data pasien.

**B5-4 · Asisten pendamping di kunjungan** — dropdown opsional "Perawat/Asisten pendamping" (dari `daftar_asisten_pendamping`) di alur kunjungan/EMR, menyimpan `visits.asisten_staff_id`. Ringan; tidak mengubah alur lain.

**B5-5 · Transparansi staf (dokter & resepsionis)** — kartu "Estimasi fee bulan ini" (`estimasi_fee_saya`, label "perkiraan, belum final") + "Slip gaji saya" (daftar periode yang sudah disetujui, rincian, unduh PDF).

## 3. Gerbang mutu
- Dengan kunci berat: `npm run lint -w @dentiva/clinic`, Vitest relevan, `npm run build -w @dentiva/clinic` lulus.
- Uji manual (mock RPC sesuai kontrak & angka contoh): atur `fee_plus_gaji` dokter + `fee_saja` perawat + per pasien resepsionis → hitung → rincian → bonus → hitung ulang (bonus tetap) → setujui → slip PDF → catat pengeluaran (tombol terkunci setelahnya); dokter hanya melihat slip sendiri.
- Tangkapan layar terang & gelap, desktop 1440 & mobile 375: pengaturan kompensasi, halaman periode, rincian staf, slip PDF halaman 1, kartu transparansi staf. **Buka dan periksa tiap gambar.**
- Diff hanya `apps/clinic/src/**` + `docs/tim/serah-terima/B5.md`.
- Laporan serah terima `docs/tim/serah-terima/B5.md` (templat `docs/tim/03` §4).

## 4. Penyerahan
Push `antigravity/B5-penggajian` (tanpa PR). Kirim ringkasan ke pemilik: commit, hasil tes, lokasi tangkapan layar, pertanyaan untuk Ketua.
