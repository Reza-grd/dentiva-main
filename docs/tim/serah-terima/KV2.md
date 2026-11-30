# Serah Terima KV2 · Penggajian Cash-Basis, Tier Progresif, Bonus & Atribusi Recall (Backend)

- **Agen:** Agen B · Pengembang Backend KV2 (tindak lanjut tinjauan silang oleh Agen A · Koordinator)
- **Cabang Gabungan:** `antigravity/KV-keuangan-v2` (dari `antigravity/KV2-backend`)
- **Status:** Backend KV2 (Tahap 1 & Tahap 2) + perbaikan tinjauan silang Agen D siap ditinjau Ketua.

---

## 1. Berkas Migrasi & Tes Baru
1. `supabase/migrations/20261222090000_kv2_penggajian_recall_struktur.sql` (Tahap 1 — struktur, dokter PJ medis, tier progresif + validasi anti-overlap, aturan bonus, atribusi recall)
2. `supabase/migrations/20261222120000_kv2_penggajian_cash_basis.sql` (Tahap 2 — mesin hitung penggajian cash-basis, production, diskon, cicilan paket K3, tier progresif, aturan bonus; dipindah dari `20261223090000` agar slot `20261223*` tetap bersih untuk KV3)
3. `supabase/tests/agent/kv2-penggajian-v2.test.mjs` (uji PGlite lengkap pada skema produksi asli)
4. Skrip `"db:kv2"` sudah ditambahkan ke `package.json` root dan `.github/workflows/ci.yml`.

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
- `public.staff_fee_tiers`: `id, clinic_id, staff_profile_id, min_basis_idr, max_basis_idr, fee_percent (0..100), tier_order, created_at`. RLS: admin CRUD klinik sendiri, staf hanya baca miliknya sendiri; pemicu `zz_audit_tenant_relations` dan `sft_cek_tidak_tumpang_tindih` (menolak braket yang saling beririsan).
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
- **Aturan bonus (`clinic_bonus_rules`)**: mendukung `revenue_target_pct` (dokter PJ medis / profil spesifik), `profit_share_pct` (kelebihan target omzet atau estimasi laba dengan `kategori <> 'Gaji'` & `sumber <> 'penggajian'`, bagi rata/berbobot), `team_target_flat`, dan `recall_arrival_flat` (menghormati `require_payment`).

---

## 3. Keputusan Desain & Penyelarasan Tinjauan Silang (Agen D)

1. **Pemetaan nama kolom & enum terhadap catatan awal §2.3 KV2 (untuk Ketua & Frontend KV2):**

| Tabel | Nama di draf §2.3 | Nama final di migrasi KV2 | Alasan |
|---|---|---|---|
| `staff_fee_tiers` | `min_net_idr`, `max_net_idr` | `min_basis_idr`, `max_basis_idr` | Mendukung basis net maupun gross sesuai skema profil |
| `clinic_bonus_rules.rule_type` | `manager_target_percent`, `team_over_target_share`, `recall_arrival_flat` | `revenue_target_pct`, `profit_share_pct`, `team_target_flat`, `recall_arrival_flat` | Memisahkan bonus % omzet PJ medis, % kelebihan target/laba, flat target tim, dan flat recall |
| `clinic_bonus_rules` | `target_threshold_idr`, `bonus_rate` | `target_idr`, `bonus_value`, `require_payment`, `staff_profile_id` | Satu kolom `bonus_value` menampung % atau Rp sesuai `rule_type`, plus toggle `require_payment` untuk recall |

2. **Pembatalan / koreksi lintas bulan (`having sum(pr.amount_idr) > 0` + T3 `koreksi_lintas_periode`):** Jika pasien membayar pada bulan N (fee sudah dibayarkan pada payroll bulan N) lalu pembayaran dibatalkan pada bulan N+1, `receipt_agg` memfilter `having sum(pr.amount_idr) > 0` sehingga fee tindakan tidak otomatis menjadi minus (non-clawback otomatis); admin dapat menyesuaikan via `manual_deduction_idr` pada slip bila diperlukan. Sebagai dukungan visibilitas (**T3**), `hitung_payroll_periode` kini mengembalikan array JSONB `koreksi_lintas_periode` berisi `{ payment_id, tanggal, delta_idr, staf_terkait }` (tanpa nama pasien & data klinis) untuk setiap receipt koreksi negatif di periode berjalan yang fee tagihannya sudah dihitung pada periode sebelumnya. Sementara `klinik_metrik.total_kas` tetap memperhitungkan baris koreksi negatif untuk akurasi omzet kas periode berjalan.
3. **Kolom `payroll_items.auto_bonus_idr` terpisah dari `manual_bonus_idr`**: menjaga kompatibilitas 100% dengan tes K5 (`fase4-penggajian.test.mjs`) dan mencegah bonus manual terhapus saat hitung ulang.
4. **Pemisahan lab kunjungan vs lab paket K3 (`o.treatment_plan_stage_id is null`)**: mencegah order lab paket K3 terpotong dua kali.
5. **Baris `detail_kind = 'tier_adjustment'` per tier**: memudahkan audit slip dan menghilangkan galat pembulatan.
6. **Validasi anti-overlap `staff_fee_tiers`**: trigger `sft_cek_tidak_tumpang_tindih` mencegah admin memasukkan dua braket beririsan yang dapat menghitung ganda basis tier.

---

## 4. Hasil Pengujian (PGlite pada Skema Produksi)

| Suite | Hasil |
|---|---|
| `npm run db:smoke` | 246 lulus, 0 gagal |
| `npm run db:kv2` | 8/8 lulus (termasuk uji anti-overlap `staff_fee_tiers`) |
| `npm run db:fase4` (kompatibilitas K5, tidak diubah) | 6/6 lulus |
| `npm run db:recall` (tidak diubah) | 11/11 lulus |
| `npm run db:recall-wa` (tidak diubah) | 8/8 lulus |
| `npm run db:kv0` & `npm run db:kv1` | 3/3 & 10/10 lulus |

---

## 5. Pertanyaan untuk Ketua
- Mohon konfirmasi penamaan kolom/enum `staff_fee_tiers` & `clinic_bonus_rules` pada tabel §3.1 di atas untuk dipakai langsung oleh paket UI KV2 berikutnya.
