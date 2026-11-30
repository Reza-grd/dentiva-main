# Tinjauan Silang Agen B — Backend KV2 (Tahap 1 & Tahap 2)

- **Peninjau:** Agen D · Peneliti & Penguji Silang (read-only)
- **Tanggal:** 2026-11-30
- **Berkas Ditinjau (`D:\dentiva\antigravity-agen3`):**
  - `supabase/migrations/20261222090000_kv2_penggajian_recall_struktur.sql`
  - `supabase/migrations/20261223090000_kv2_penggajian_cash_basis.sql`
  - `supabase/tests/agent/kv2-penggajian-v2.test.mjs`
  - `docs/tim/serah-terima/KV2.md`
- **Status Umum:** **Sangat solid secara mesin hitung, namun ada 2 temuan kritis/koordinasi wajib diselesaikan sebelum merge** (tabrakan timestamp migrasi dengan KV3 dan penyelarasan nama enum/kolom `clinic_bonus_rules` & `staff_fee_tiers` dengan spesifikasi Ketua & Frontend KV2).

---

## 1. Ringkasan Hasil Pemeriksaan Per Area

| Area | Status | Catatan Singkat |
|---|---|---|
| **Timestamp Migrasi** | ❌ **KRITIS** | Migrasi Tahap 2 memakai `20261223090000` yang merupakan slot KV3! |
| **Kontrak Nama Enum/Kolom vs Prompt §2.3 KV2** | ⚠️ **KRITIS / KOORDINASI** | Nama enum `clinic_bonus_rules.rule_type` & beberapa nama kolom berbeda dari teks prompt; wajib dicatat ke Ketua & disinkronkan dengan Agen C (UI). |
| **Dokter PJ Medis (`is_medical_director`)** | ✅ Lulus | Maks 1 dokter aktif/klinik via partial unique index + check constraint + RPC admin + `audit_logs HIGH`. |
| **Atribusi Recall (`recall_jadwal` & `recall_contacts`)** | ✅ Lulus | Hanya peran `resepsionis`, kebal WA bot & cron, anti klaim ganda via 2 partial unique index, guard `to_regclass` untuk smoke baseline. |
| **Cash-Basis, Diskon, Cicilan Paket K3** | ✅ Baik (2 catatan sedang/minor) | Rumus proporsional `p_ratio`, `shared_net` vs `clinic_absorbs`, dan pemisahan lab kunjungan (`treatment_plan_stage_id is null`) vs lab paket K3 sudah akurat & anti hitung ganda. |
| **Tier Progresif (`staff_fee_tiers`)** | ⚠️ Perlu penguatan (1 sedang) | Rumus braket progresif akurat & override didahulukan; belum ada pencegahan interval tier yang tumpang tindih. |
| **Aturan Bonus (`clinic_bonus_rules`)** | ✅ Baik (1 catatan sedang) | Semua 4 jenis bonus bekerja & angka tes manual cocok 100%; catatan pada mode laba (`target_idr = 0`) terkait kategori `'Gaji'` manual. |
| **Kompatibilitas K5 (`db:fase4`), `db:recall`, `db:recall-wa`** | ✅ Lulus secara analisis statis | `p_ratio = 1` saat lunas penuh, `auto_bonus_idr` terpisah dari `manual_bonus_idr`, `recall_ubah_status` & `recall_ikuti_kunjungan` mempertahankan kontrak lama. |
| **RLS, GRANT, Anti-PHI, Isolasi Tenant** | ✅ Lulus | RLS aktif, `zz_audit_tenant_relations` terpasang, `payroll_rincian` di-revoke dari `authenticated`, `payroll_fee_details` bebas kolom PHI. |

---

## 2. Daftar Temuan Rinci

### [KRITIS-1] Tabrakan Timestamp Migrasi Tahap 2 KV2 dengan Slot KV3 (`20261223090000`)
- **Lokasi:** `supabase/migrations/20261223090000_kv2_penggajian_cash_basis.sql`
- **Detail:** Sesuai pembagian timestamp di `GABUNGAN-B2-B5-dan-keuangan-v2.md` §0.9 baris 48, `20261222090000` adalah slot KV2 dan `20261223090000` adalah slot **KV3**. Memakai `20261223090000` untuk Tahap 2 KV2 akan bertabrakan langsung dengan migrasi KV3.
- **Rekomendasi (Wajib sebelum merge):** Ganti nama file menjadi `20261222120000_kv2_penggajian_cash_basis.sql` (dan perbarui referensinya di `docs/tim/serah-terima/KV2.md`).

### [KRITIS-2 / KOORDINASI] Perbedaan Nama Enum & Kolom `clinic_bonus_rules` dan `staff_fee_tiers` terhadap Prompt §2.3 KV2
- **Lokasi:** `20261222090000_kv2_penggajian_recall_struktur.sql:137–177`
- **Detail:**
  - Di prompt §2.3 KV2:
    - `staff_fee_tiers`: `min_net_idr`, `max_net_idr`
    - `clinic_bonus_rules`: `rule_type ('manager_target_percent'|'team_over_target_share'|'recall_arrival_flat')`, `target_threshold_idr`, `bonus_rate`
  - Di implementasi Agen B:
    - `staff_fee_tiers`: `min_basis_idr`, `max_basis_idr`
    - `clinic_bonus_rules`: `rule_type ('revenue_target_pct'|'profit_share_pct'|'team_target_flat'|'recall_arrival_flat')`, `target_idr`, `bonus_value`, `require_payment`, `staff_profile_id`
- **Dampak:** Secara fungsional desain Agen B lebih fleksibel dan memenuhi seluruh skenario uji (bonus PJ medis 2% target 80 jt, bonus tim 10% kelebihan 70 jt, recall Rp10.000/pasien datang), **tetapi** berisiko menyebabkan mismatch dengan Frontend KV2 (Agen C) atau tinjauan Ketua bila tidak didokumentasikan secara eksplisit.
- **Rekomendasi:**
  1. Cantumkan tabel pemetaan nama enum/kolom ini di bagian **Keputusan Desain** pada `docs/tim/serah-terima/KV2.md` agar Ketua langsung melihat alasannya.
  2. Pastikan Agen C (Frontend KV2) menggunakan nama kolom & enum persis sesuai migrasi Agen B (`min_basis_idr`/`max_basis_idr`, `revenue_target_pct`/`profit_share_pct`/`team_target_flat`/`recall_arrival_flat`, `target_idr`, `bonus_value`, `require_payment`).

### [SEDANG-1] `staff_fee_tiers` belum mencegah interval braket yang tumpang tindih (overlap)
- **Lokasi:** `20261222090000_kv2_penggajian_recall_struktur.sql:137–147` & `20261223090000_kv2_penggajian_cash_basis.sql:384–395`
- **Detail:** Jika admin tidak sengaja memasukkan 2 tier yang saling beririsan (mis. Tier 1 `0–50 jt` 25%, Tier 2 `40 jt–null` 35%), rumus `least(bt.total_basis, coalesce(sft.max_basis_idr, bt.total_basis)) - sft.min_basis_idr` akan **menghitung ganda** porsi `40–50 jt` pada kedua tier.
- **Rekomendasi:** Tambahkan trigger `BEFORE INSERT OR UPDATE` pada `public.staff_fee_tiers` yang memvalidasi tidak ada interval `[min_basis_idr, coalesce(max_basis_idr, infinity))` lain untuk `staff_profile_id` yang saling beririsan (`new.min < old.max AND new.max > old.min`).

### [SEDANG-2] Koreksi / pembatalan pembayaran lintas bulan (`receipt_agg` `HAVING SUM(amount_idr) > 0`)
- **Lokasi:** `20261223090000_kv2_penggajian_cash_basis.sql:123–135`
- **Detail:** Jika pasien membayar DP pada bulan N (fee sudah dibayarkan ke dokter pada payroll bulan N), lalu pembayaran dibatalkan pada bulan N+1 (baris `payment_receipts` negatif di bulan N+1), maka `having sum(pr.amount_idr) > 0` membuang baris negatif tersebut (tidak ada clawback fee otomatis di bulan N+1), sementara `klinik_metrik.total_kas` (baris 450) tetap menguranginya.
- **Rekomendasi:** Perilaku non-clawback otomatis (menggunakan `manual_deduction_idr` bila perlu) sebenarnya wajar agar fee tindakan tidak minus tak terduga, tetapi **wajib dicatat secara eksplisit** di `docs/tim/serah-terima/KV2.md` sebagai keputusan desain.

### [SEDANG-3] `klinik_metrik.total_biaya` pada mode laba `profit_share_pct` (`target_idr = 0`) tidak mengecualikan `kategori = 'Gaji'` manual
- **Lokasi:** `20261223090000_kv2_penggajian_cash_basis.sql:456–463`
- **Detail:** `where coalesce(e.sumber, 'manual') <> 'penggajian'` hanya memfilter pengeluaran gaji dari K5, bukan pengeluaran berkategori `'Gaji'` dari input manual. Untuk aturan bonus kelebihan target omzet (`target_idr > 0`, seperti 10% di atas 70 jt), `total_biaya` tidak dipakai sehingga 100% akurat.
- **Rekomendasi:** Dokumentasikan di `KV2.md` (atau tambahkan `and e.kategori <> 'Gaji'` bila ingin sejalan dengan aturan SSOT KV3).

### [MINOR-1] Proporsi diskon saat 1 tagihan mencampur tindakan kunjungan + `biaya_tambahan` cicilan paket K3
- **Lokasi:** `20261223090000_kv2_penggajian_cash_basis.sql:142, 246`
- **Detail:** `gross = p.total_bayar + coalesce(p.diskon, 0)` mencakup `biaya_tambahan`. Jika satu tagihan memiliki tindakan + `biaya_tambahan` (alokasi paket K3) sekaligus diberi diskon invoice, sebagian proporsi diskon jatuh ke `biaya_tambahan`, padahal `paket_baris` memakai `tpip.amount_idr` tanpa potongan diskon invoice. Dampaknya kecil (jarang terjadi bila diskon paket diberikan di `treatment_plan_cases.discount_idr`), namun baik dicatat.

### [MINOR-2] Verifikasi perhitungan angka manual pada `kv2-penggajian-v2.test.mjs`
- Seluruh angka pada `kv2-penggajian-v2.test.mjs` telah dihitung ulang secara manual dan **100% cocok**:
  - Behel 6 jt, DP 1,5 jt (`p_ratio = 0,25`), 40% → **Rp600.000** ✅
  - Crown 2,5 jt, lab 800 rb, bayar 50% (1,25 jt) → `40% × (1,25 jt − 400 rb)` = **Rp340.000**; pelunasan 100% → `40% × (2,5 jt − 800 rb)` = **Rp680.000** ✅
  - Scaling 300 rb diskon 10% → `shared_net`: **Rp108.000**; `clinic_absorbs`: **Rp120.000** ✅
  - Cicilan paket 2,5 jt dari 10 jt (lab paket 2 jt → potongan 500 rb → basis 2 jt), 40% → **Rp800.000** ✅
  - Total kas Klinik C: `1.500.000 + 2.500.000 + 270.000 + 2.500.000 + 60.000.000 + 10.000.000 + 13.230.000` = **Rp90.000.000** (tepat!) ✅
  - Tier progresif DOK_C2 (60 jt ikut tier + 10 jt override 50%): `45 jt × 25% (11,25 jt) + 15 jt × 35% (5,25 jt) + 10 jt × 50% (5 jt)` = **Rp21.500.000** ✅
  - Bonus PJ Medis 2% × 90 jt = **Rp1.800.000**; Bonus Tim 10% × (90 − 70 jt) ÷ 2 = **Rp1.000.000/org**; Flat Perawat = **Rp250.000**; Recall Rani = **Rp10.000** (`require_payment=true`) / **Rp20.000** (`require_payment=false`) ✅
- Catatan: Bagian `§4 Hasil Pengujian` pada `docs/tim/serah-terima/KV2.md` masih berupa placeholder — perlu dilengkapi setelah tes gerbang backend selesai dijalankan.
