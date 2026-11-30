# Tinjauan Silang UI KV2 + T3 (Agen C · `antigravity/KV-ui`)

- **Peninjau:** Agen D · Peneliti & Penguji Silang (read-only)
- **Tanggal:** 2026-11-30
- **Rentang Commit Ditinjau (`D:\dentiva\antigravity-gabungan`):** `59f5423..f2b568d` (2 commit: `31fd73f`, `f2b568d`)
- **Status Umum:** **Perlu 1 perbaikan kritis sebelum produksi** (`INSERT` ke `staff_fee_tiers` & `clinic_bonus_rules` tidak menyertakan `clinic_id` yang berstatus `NOT NULL` tanpa `DEFAULT` di DB). Seluruh aspek lain (batas berkas, keselarasan nama kolom/enum, RPC PJ medis, banner T3 persis, bebas PHI, dan aritmetika fixture) **lulus 100%**.

---

## 1. Ringkasan Hasil Pemeriksaan Per Area

| Area | Status | Catatan Singkat |
|---|---|---|
| **Batasan Berkas (`git diff --stat`)** | ✅ Lulus 100% | 9 berkas: 8 berkas di `apps/clinic/src/**` + `docs/tim/serah-terima/KV2-UI.md`. |
| **Keselarasan Kolom/Enum `staff_fee_tiers` & `clinic_bonus_rules`** | ✅ Lulus 100% | `min_basis_idr`/`max_basis_idr`, `revenue_target_pct`/`profit_share_pct`/`team_target_flat`/`recall_arrival_flat`, `target_idr`, `bonus_value`, `require_payment`, `eligible_categories`, `split_method`, `auto_bonus_idr` vs `manual_bonus_idr` 100% cocok dengan migrasi KV2. |
| **RPC `set_penanggung_jawab_medis`** | ✅ Lulus 100% | Memanggil `supabase.rpc('set_penanggung_jawab_medis', { p_user_id: userId || null })`. |
| **Teks Banner T3 & Anti-PHI** | ✅ Lulus 100% | Teks persis: `"Ada koreksi pembayaran dari periode sebelumnya. Sesuaikan lewat potongan manual bila perlu."` Tabel hanya memuat `tanggal`, `delta_idr`, `staf_terkait` (0 PHI). |
| **INSERT `clinic_id` ke `staff_fee_tiers` & `clinic_bonus_rules`** | ❌ **KRITIS** | `cleanTierPayload` & `cleanBonusRulePayload` tidak menyertakan `clinic_id`, padahal kedua tabel memiliki `clinic_id uuid not null` tanpa `DEFAULT` di PostgreSQL! |
| **Aritmetika Fixture `kv2PayrollFixtures.js`** | ✅ Cocok 100% (1 minor) | Total gaji Rp8,5 jt + fee Rp14,78 jt + bonus Rp2,83 jt (oto Rp2,73 jt + manual Rp100 rb) − potongan Rp200 rb = Rp25,91 jt (= Rp22,25 jt + Rp3,66 jt). Catatan minor pada pembagian fee/bonus recall Sari. |

---

## 2. Daftar Temuan Rinci

### [KRITIS-1] `createFeeTier` dan `createBonusRule` di `payrollService.js` tidak mengirim `clinic_id` (gagal `NOT NULL` di PostgreSQL nyata)
- **Lokasi:** `apps/clinic/src/services/payrollService.js:519–548, 676–685, 714–723`
- **Detail:**
  - Pada migrasi `20261222090000_kv2_penggajian_recall_struktur.sql:139, 157`, tabel `public.staff_fee_tiers` dan `public.clinic_bonus_rules` mendefinisikan `clinic_id uuid not null references public.clinics (id) on delete cascade` **tanpa klausa `default`**, dan policy RLS `WITH CHECK` mewajibkan `clinic_id = (select public.get_user_clinic_id())`.
  - Di `payrollService.js`, `cleanTierPayload(form)` dan `cleanBonusRulePayload(form)` tidak menyertakan `clinic_id` (bahkan bila `form.clinic_id` diteruskan dari komponen, helper tersebut membuangnya).
  - Akibatnya, tes Vitest (yang mem-mock Supabase) lulus, tetapi di Supabase sungguhan tombol **"Tambah Tier"** dan **"Simpan Aturan Bonus"** akan gagal dengan error PostgreSQL `23502: null value in column "clinic_id" violates not-null constraint` (catatan: hal serupa sebaiknya juga dicek pada `createProfile`/`createFeeRule` lama).
- **Rekomendasi (Perbaikan cepat di `payrollService.js`):**
  - Tambahkan helper kecil `getActiveClinicId()` (mengambil `clinic_id` dari `form.clinic_id` atau `(await supabase.auth.getUser()).data?.user?.app_metadata?.clinic_id`) dan sertakan `clinic_id` saat `INSERT` di `createFeeTier` dan `createBonusRule` (serta `createProfile`/`createFeeRule` bila belum ada `default` di DB).

### [MINOR-1] Cerita mock recall Sari di `kv2PayrollFixtures.js`
- **Lokasi:** `apps/clinic/src/test/fixtures/kv2PayrollFixtures.js:13–18, 224–225`
- **Detail:** Aritmetika total sudah 100% cocok (`Rp3.660.000`), namun komentar fixture menyebut `total_fee_idr = 30.000` (Fee Recall) sekaligus `auto_bonus_idr = 530.000` (Bagi Hasil Tim Rp500.000 + Bonus Recall Rp30.000). Di backend KV2, kedua jalur recall (`recall_arrival_flat` & `nominal_per_recall`) saling eksklusif (`NOT EXISTS`) dan masuk `auto_bonus_idr`. Tidak mempengaruhi perilaku komponen, hanya catatan dokumentasi fixture.

### [MINOR-2] Persistensi banner T3 pasca reload halaman
- **Lokasi:** `apps/clinic/src/components/payroll/PayrollRunPage.jsx:94–96`
- **Detail:** Karena `koreksi_lintas_periode` dikembalikan secara langsung oleh RPC `hitung_payroll_periode` (bukan disimpan sebagai kolom pada `payroll_runs`), banner T3 muncul seketika setelah admin menekan *"Hitung Penggajian"* dan hilang bila halaman di-reload tanpa menghitung ulang. Sesuai kontrak backend T3 saat ini; cukup diketahui bersama.
