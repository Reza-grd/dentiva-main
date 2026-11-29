# Serah Terima KV2 Â· Penggajian Cash-Basis, Tier Progresif, Bonus & Atribusi Recall (Backend)

- **Agen:** Agen B Â· Pengembang Backend KV2
- **Worktree / Cabang:** `D:\dentiva\antigravity-agen3` Â· `antigravity/KV2-backend`
- **Status:** Backend KV2 (Tahap 1 & Tahap 2) siap ditinjau Ketua (UI KV2 menyusul di paket frontend).

---

## 1. Berkas Migrasi & Tes Baru
1. `supabase/migrations/20261222090000_kv2_penggajian_recall_struktur.sql` (Tahap 1 â€” struktur, dokter PJ medis, tier, aturan bonus, atribusi recall)
2. `supabase/migrations/20261222120000_kv2_penggajian_cash_basis.sql` (Tahap 2 â€” mesin hitung penggajian cash-basis, production, diskon, cicilan paket K3, tier progresif, aturan bonus)
3. `supabase/tests/agent/kv2-penggajian-v2.test.mjs` (uji PGlite lengkap pada skema produksi asli)

### Baris skrip `package.json` yang perlu ditambahkan Koordinator
Karena Agen B tidak mengubah `package.json`, mohon Koordinator menambahkan baris berikut di bagian `"scripts"` pada `package.json` root:
```json
"db:kv2": "node --test supabase/tests/agent/kv2-penggajian-v2.test.mjs"
```

---

## 2. Desain Tabel, Pemicu, & RPC

### 2.1 Dokter Penanggung Jawab Medis (`users.is_medical_director`)
- Kolom `public.users.is_medical_director boolean not null default false`.
- Constraint `users_medical_director_hanya_dokter`: hanya peran `'dokter'` yang boleh `is_medical_director = true`.
- Indeks unik parsial `users_satu_medical_director_per_klinik (clinic_id) where is_medical_director = true`: maksimal 1 dokter PJ medis per klinik.
- RPC admin `public.set_penanggung_jawab_medis(p_user_id uuid)` (`security definer`, `set search_path = ''`): memvalidasi admin klinik sendiri, target berstatus dokter aktif di klinik sama, mencopot PJ lama secara atomik, serta mencatat `audit_logs` (`SET_MEDICAL_DIRECTOR`, `HIGH`).

### 2.2 Perluasan Profil Kompensasi, Tier Progresif, & Aturan Bonus
- `public.staff_compensation_profiles` ditambah:
  - `fee_basis text not null default 'cash_collected' check (fee_basis in ('cash_collected', 'production'))`
  - `discount_policy text not null default 'shared_net' check (discount_policy in ('shared_net', 'clinic_absorbs'))`
  - `nominal_per_recall_idr numeric(12,2) not null default 0 check (nominal_per_recall_idr >= 0)`
  - `default_fee_type` diperluas menerima `'nominal_per_recall'`.
- `public.staff_fee_tiers`: `id, clinic_id, staff_profile_id, min_basis_idr, max_basis_idr, fee_percent (0..100), tier_order, created_at`. RLS: admin CRUD klinik sendiri, staf hanya baca miliknya sendiri; pemicu `zz_audit_tenant_relations`.
- `public.clinic_bonus_rules`: `id, clinic_id, staff_profile_id (nullable), rule_type ('revenue_target_pct'|'profit_share_pct'|'team_target_flat'|'recall_arrival_flat'), target_idr, bonus_value, require_payment (default true), eligible_categories, split_method ('equal'|'weighted'), is_active, notes, created_at, updated_at`. RLS: khusus admin klinik sendiri; pemicu `zz_audit_tenant_relations`.

### 2.3 Atribusi Recall Otomatis (Non-Breaking)
- `public.recall_jadwal` ditambah `ditangani_oleh uuid` & `ditangani_at timestamptz`:
  - Diisi oleh `recall_ubah_status()` (saat resepsionis mengubah status ke `diingatkan`/`dikonfirmasi`/`minta_ganti`/`dibooking`) dan `recall_ikuti_kunjungan()` (saat resepsionis membuat jadwal `scheduled`).
  - **Tidak pernah di-reset** oleh bot WA (`recall_wa_jawab`) maupun cron (`recall_harian`).
- `public.visits` ditambah `recall_handled_by`, `recall_jadwal_id`, `recall_contact_id` + indeks unik parsial (`where recall_jadwal_id is not null`, `where recall_contact_id is not null`) agar 1 recall tidak pernah diklaim 2 kunjungan.
- Pemicu `BEFORE INSERT OR UPDATE` `trg_visits_atribusi_recall` saat `status = 'completed'`:
  - Prioritas 1: `recall_jadwal` terbuka yang ditangani resepsionis (`ditangani_oleh`).
  - Prioritas 2: `recall_contacts` 30 hari terakhir yang dihubungi resepsionis dan belum diklaim.
  - Hanya staf berperan `'resepsionis'` yang mendapat atribusi (bot WA, cron, dokter, admin tidak).
- Guard `to_regclass('public.recall_jadwal')` dipasang agar `db:smoke` (baseline sintetis yang melewati `recall_sop.sql`) tetap lulus.

### 2.4 Mesin Penggajian Cash-Basis (`payroll_rincian`, `hitung_payroll_periode`, `estimasi_fee_saya`)
- `payroll_items.auto_bonus_idr` memisahkan bonus otomatis (`clinic_bonus_rules`) dari `manual_bonus_idr`, sehingga hitung ulang mempertahankan bonus manual, dan `payroll_runs.total_bonus_idr = sum(auto_bonus_idr + manual_bonus_idr)`.
- `payroll_fee_details` ditambah `detail_kind ('tindakan'|'per_pasien'|'paket_cicilan'|'tier_adjustment'|'bonus')` dan `payment_receipt_id` (tanpa kolom PHI).
- **Cash-basis (`fee_basis = 'cash_collected'`)**: agregasi `public.payment_receipts` periode (WIB, termasuk koreksi negatif), proporsi `p_ratio = least(net_received / total_bayar, 1)`. Baris tindakan, bahan, overhead, dan lab kunjungan (`treatment_plan_stage_id is null`) dipotong proporsional `p_ratio`. Saat lunas penuh dalam periode (`p_ratio = 1`), hasil 100% identik dengan K5 (`db:fase4`).
- **Cicilan paket K3**: alokasi `treatment_plan_installment_payments` (`voided_at is null`) pada periode dihitung terpisah untuk `treatment_plan_cases.doctor_id` dengan potongan lab paket (`dental_lab_orders.treatment_plan_stage_id`) proporsional `amount_idr / total_agreed_idr`. Tidak ada hitung ganda dengan `biaya_tambahan`.
- **Tier progresif (`staff_fee_tiers`)**: diterapkan secara progresif berjenjang atas total basis default `persen_net`; override `staff_treatment_fee_rules` tetap didahulukan dan tidak ikut tier.
- **Aturan bonus (`clinic_bonus_rules`)**: mendukung `revenue_target_pct` (dokter PJ medis / profil spesifik), `profit_share_pct` (kelebihan target omzet atau estimasi laba, bagi rata/berbobot), `team_target_flat`, dan `recall_arrival_flat` (menghormati `require_payment`).

---

## 3. Keputusan Desain
1. **Kolom `payroll_items.auto_bonus_idr` terpisah dari `manual_bonus_idr`**: agar bonus dari `clinic_bonus_rules` tercatat bersih di `payroll_runs.total_bonus_idr` tanpa menimpa/merusak bonus manual saat admin menekan "Hitung Ulang", sekaligus menjaga kompatibilitas 100% dengan tes K5 (`fase4-penggajian.test.mjs`).
2. **Pemisahan lab kunjungan vs lab paket K3 (`o.treatment_plan_stage_id is null`)**: mencegah order lab yang terikat pada tahap paket K3 terpotong dua kali (di jalur kunjungan dan di jalur cicilan paket).
3. **Baris `detail_kind = 'tier_adjustment'` per tier**: saat profil memiliki `staff_fee_tiers`, tiap tier yang terisi dicatat sebagai baris rincian tersendiri (dengan `basis_fee_idr = 0` agar basis tidak dihitung ganda), menghilangkan galat pembulatan dan memudahkan audit slip.

---

## 4. Hasil Pengujian
*(Akan diperbarui setelah gerbang tes Tahap 2 selesai dijalankan di bawah kunci berat.)*

---

## 5. Pertanyaan untuk Ketua
- Tidak ada halangan/ambiguitas kontrak yang tersisa pada backend KV2.
