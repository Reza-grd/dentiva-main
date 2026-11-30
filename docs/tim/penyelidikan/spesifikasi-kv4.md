# Spesifikasi Teknis KV4 — Simulator Skema Gaji & Audit Acak 5 Rekam Medis (Modul D)

- **Penyusun:** Agen D · Peneliti & Penguji Silang
- **Tanggal:** 2026-11-30
- **Rujukan:** `D:\dentiva\ketua-K1\docs\tim\prompts\antigravity\GABUNGAN-B2-B5-dan-keuangan-v2.md` (§2.0, §2.1, §2.3 KV4, §2.4)
- **Target Worktree & Cabang (nanti setelah tinjauan silang UI KV2 & KV3):** `D:\dentiva\antigravity-agen4` · cabang `antigravity/KV4`
- **Target Migrasi:** `supabase/migrations/20261225090000_kv4_audit_klinis.sql`

---

## 1. Bagian A — Simulator Skema Gaji (`PayrollSimulator.jsx`, 100% di Klien)

### 1.1 Tujuan & Ruang Lingkup
- Membantu pemilik klinik (`admin`) membandingkan **2 skema kompensasi dokter** secara berdampingan pada 3 skenario kondisi klinik (**Sepi**, **Sedang**, **Rame**) sebelum mengubah pengaturan penggajian sungguhan.
- **100% di klien** (tidak menulis ke database, tidak membuat migrasi baru untuk simulator).
- Wajib menampilkan label jelas **"Simulasi — Perkiraan saja, tidak mengubah data penggajian"** pada header dan setiap kartu hasil.

### 1.2 Pengisian Otomatis dari Rata-Rata 6 Bulan (`report_pnl`)
- Saat halaman dimuat, komponen memanggil `report_pnl(start, end)` untuk 6 bulan kalender terakhir (atau 1 panggilan rentang 6 bulan dibagi 6 / 6 panggilan paralel per bulan yang ada datanya) untuk mengisi nilai default:
  - **Skenario Sedang:** rata-rata uang masuk bulanan 6 bulan terakhir (fallback default `Rp 60.000.000` bila belum ada data).
  - **Skenario Sepi:** `70% × Sedang` (dibulatkan ke kelipatan Rp 1.000.000, dapat diedit bebas).
  - **Skenario Rame:** `140% × Sedang` (dibulatkan ke kelipatan Rp 1.000.000, dapat diedit bebas).
  - **Asumsi Biaya Klinik (dapat diedit):** rasio bahan (default `8%` atau dari rata-rata 6 bulan), rasio lab (default `10%`), biaya operasional tetap + gaji tim non-dokter bulanan (default dari rata-rata 6 bulan atau `Rp 18.000.000`).

### 1.3 Parameter 2 Skema yang Dibandingkan
Masing-masing Skema A dan Skema B memiliki kontrol yang dapat diubah langsung:
- **Nama Skema** (default Skema A: `"Bagi Hasil 40%"`, Skema B: `"Gaji Pokok Rp5 jt + Tier 25%/35%"`).
- **Gaji Pokok + Tunjangan Tetap (Rp/bulan):** default A = `0`, B = `5.000.000`.
- **Mode Potong Modal:** `'bahan_dan_lab'` (default) | `'bruto'`.
- **Tipe Fee:**
  - `'persen_datar'` (contoh Skema A: `40%`)
  - `'tier_progresif'` (contoh Skema B: Tier 1 `0 – 45 jt = 25%`, Tier 2 `> 45 jt = 35%`, batas & persen bisa diedit).

### 1.4 Rumus Perhitungan (Murni Fungsi JS Teruji Vitest — `payrollSimulatorCalc.js`)
Untuk setiap skenario dengan uang masuk `omzet`:
1. `biaya_bahan = round(omzet × rasio_bahan_pct / 100)`
2. `biaya_lab = round(omzet × rasio_lab_pct / 100)`
3. `basis_fee = mode === 'bruto' ? omzet : max(0, omzet - biaya_bahan - biaya_lab)`
4. `fee_dokter`:
   - Jika `persen_datar`: `round(basis_fee × rate / 100)`
   - Jika `tier_progresif`: `round(min(basis_fee, batas_tier) × rate1 / 100) + round(max(0, basis_fee - batas_tier) × rate2 / 100)`
5. `pendapatan_dokter = gaji_pokok + fee_dokter`
6. `laba_owner = omzet - biaya_bahan - biaya_lab - operasional_tetap - pendapatan_dokter`
7. `selisih_laba_owner = laba_owner_B - laba_owner_A` (menunjukkan skema mana yang lebih menguntungkan owner dan dokter pada tiap skenario).

### 1.5 Lokasi Integrasi UI
- Komponen: `apps/clinic/src/components/payroll/PayrollSimulator.jsx` + modul hitung murni `apps/clinic/src/utils/payrollSimulatorCalc.js`.
- Dipasang sebagai tab/sub-panel **"Simulator Gaji"** di halaman Penggajian Admin (`PayrollRunPage` / `StaffCompensationSettings`, dikoordinasikan dengan Koordinator).

---

## 2. Bagian B — Audit Acak 5 Rekam Medis (`clinical_audits`)

### 2.1 Skema Tabel `public.clinical_audits`

```sql
create table if not exists public.clinical_audits (
  id           uuid primary key default gen_random_uuid(),
  clinic_id    uuid not null references public.clinics (id) on delete cascade,
  period_month date not null check (period_month = date_trunc('month', period_month)::date),
  visit_id     uuid not null references public.visits (id) on delete cascade,
  auditor_id   uuid not null references public.users (id) on delete restrict,
  checklist    jsonb not null default '{
    "diagnosis_sesuai_tindakan": null,
    "consent_tindakan_berisiko": null,
    "rencana_disetujui_pasien": null,
    "dokumentasi_lengkap": null
  }'::jsonb,
  skor         smallint check (skor is null or skor between 0 and 100),
  catatan      text check (catatan is null or length(catatan) <= 2000),
  status       text not null default 'draft' check (status in ('draft', 'selesai')),
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (clinic_id, period_month, visit_id)
);

create index if not exists ca_clinic_period
  on public.clinical_audits (clinic_id, period_month desc, status);
```

- Pasang pemicu `zz_audit_tenant_relations` (`BEFORE INSERT OR UPDATE`) karena tabel memiliki FK satu kolom ke `visits` dan `users`.

### 2.2 Hak Akses & RLS Ketat (Anti-PHI Admin)
- `alter table public.clinical_audits enable row level security;`
- `revoke all on public.clinical_audits from anon, authenticated;`
- `grant all on public.clinical_audits to service_role;`
- `grant select, insert, update on public.clinical_audits to authenticated;` *(tanpa `DELETE` untuk klien agar jejak audit tidak dapat dihapus)*.
- **Policy tunggal (ketat — HANYA dokter `is_medical_director = true` di klinik sendiri):**
  ```sql
  create policy clinical_audits_pj_medis on public.clinical_audits
    for all to authenticated
    using (
      clinic_id = (select public.get_user_clinic_id())
      and (select public.get_user_role()) = 'dokter'
      and exists (
        select 1 from public.users u
        where u.id = (select auth.uid())
          and u.clinic_id = clinic_id
          and u.is_medical_director = true
      )
    )
    with check (
      clinic_id = (select public.get_user_clinic_id())
      and (select public.get_user_role()) = 'dokter'
      and exists (
        select 1 from public.users u
        where u.id = (select auth.uid())
          and u.clinic_id = clinic_id
          and u.is_medical_director = true
      )
    );
  ```
- **Verifikasi isolasi:**
  - `admin`: 0 baris saat `SELECT` langsung ke `clinical_audits` (hanya melihat agregat skor bulanan via RPC `ringkasan_audit_klinis_admin`).
  - `dokter` non-PJ, `resepsionis`, `anon`, dokter PJ klinik lain: 0 baris dan ditolak pada seluruh RPC tulis/pilih.

### 2.3 Kontrak RPC KV4

Semua fungsi: `language plpgsql`, `security definer`, `set search_path = ''`, nama objek penuh `public.*`, `revoke all from public, anon`, `grant execute to authenticated`.

1. **`public.pilih_audit_acak(p_period_month date default null) returns jsonb`**
   - **Akses:** Hanya dokter `is_medical_director = true` pada klinik sendiri (`42501` untuk selainnya).
   - **Periode:** `v_period := date_trunc('month', coalesce(p_period_month, (now() at time zone 'Asia/Jakarta')::date))::date`. Tolak jika periode di masa depan (`22023`).
   - **Idempoten per bulan:** Kunci baris klinik atau cek apakah sudah ada `clinical_audits` untuk `(cid, v_period)`. Jika sudah ada (`>= 1` baris), **jangan mengacak ulang** — langsung kembalikan daftar yang sudah ada (`sudah_ada: true`).
   - **Pemilihan 5 kunjungan acak:**
     - Sumber: `public.visits v` dengan `v.clinic_id = cid`, `v.deleted_at is null`, `v.status = 'completed'`, `v.tanggal_kunjungan >= v_period` dan `v.tanggal_kunjungan < (v_period + interval '1 month')::date`.
     - **Prioritas non-self-audit:** Urutkan dengan `ORDER BY (v.dokter_id IS NOT DISTINCT FROM auth.uid()) ASC, random()` lalu `LIMIT 5`.
       - Jika ada ≥ 5 kunjungan dokter lain → 100% bukan kunjungan dokter PJ sendiri.
       - Jika kunjungan dokter lain < 5 (mis. klinik solo dokter) → sisanya otomatis diisi dari kunjungan dokter PJ sendiri agar target 5 sampel tetap terpenuhi bila tersedia.
   - Insert ke `public.clinical_audits` dengan `auditor_id = auth.uid()`, `status = 'draft'`, dan catat `audit_logs` (`module = 'CLINICAL'`, `action = 'CLINICAL_AUDIT_GENERATED'`, `risk_level = 'LOW'`).
   - Kembalikan JSONB berisi `period_month`, `sudah_ada`, `jumlah_dipilih`, dan `items` (id audit, `visit_id`, `tanggal_kunjungan`, `nama_pasien`, `no_rm`, `nama_dokter`, `checklist`, `skor`, `catatan`, `status`).

2. **`public.simpan_hasil_audit_klinis(p_audit_id uuid, p_checklist jsonb, p_catatan text default null, p_selesai boolean default false) returns jsonb`**
   - **Akses:** Hanya dokter `is_medical_director = true` pada klinik sendiri (`42501`).
   - Validasi 4 kunci checklist (`diagnosis_sesuai_tindakan`, `consent_tindakan_berisiko`, `rencana_disetujui_pasien`, `dokumentasi_lengkap`).
   - Jika `p_selesai = true`: keempat poin wajib bernilai boolean (`true` atau `false`), bukan `null` (`22023`).
   - Hitung `skor` otomatis dari jumlah poin `true`: `round((jumlah_true::numeric / 4) * 100)::smallint` (0, 25, 50, 75, atau 100; `null` bila belum ada satu pun poin diisi dan masih `draft`).
   - Update `clinical_audits`, set `status = case when p_selesai then 'selesai' else 'draft' end`, `completed_at = case when p_selesai then now() else null end`, dan catat `audit_logs` (`CLINICAL_AUDIT_COMPLETED`, `LOW`) saat selesai.

3. **`public.ringkasan_audit_klinis_admin(p_months int default 6) returns jsonb`**
   - **Akses:** `admin` atau dokter `is_medical_director = true` pada klinik sendiri (`42501` untuk selainnya).
   - Validasi `p_months between 1 and 24` (`22023`).
   - Mengembalikan **hanya agregat per bulan** (`period_month`, `jumlah_sampel`, `jumlah_selesai`, `rata_rata_skor`, `kepatuhan_diagnosis_pct`, `kepatuhan_consent_pct`, `kepatuhan_rencana_pct`, `kepatuhan_dokumentasi_pct`) — **0 PHI** (tanpa `visit_id`, `patient_id`, nama pasien, nama dokter, maupun `catatan`).

### 2.4 Antarmuka `ClinicalAuditWidget.jsx`
- Service: `apps/clinic/src/services/clinicalAuditService.js`
- Komponen: `apps/clinic/src/components/clinical/ClinicalAuditWidget.jsx`
  - **Mode Dokter PJ Medis (`is_medical_director = true`):** pemilih bulan, tombol *"Pilih 5 Rekam Medis Acak"*, kartu progres (`x/5 selesai`, rata-rata skor), daftar 5 kunjungan dengan form 4 checklist (Ya / Tidak), catatan pembinaan, simpan draf / tandai selesai.
  - **Mode Admin:** hanya menampilkan grafik/tabel ringkasan agregat skor bulanan & persentase kepatuhan 4 indikator (dengan banner privasi bahwa detail rekam medis hanya diakses Dokter Penanggung Jawab Medis).

---

## 3. Rencana Pengujian Wajib KV4
1. **Tes PGlite (`supabase/tests/agent/kv4-audit-klinis.test.mjs` + skrip `db:kv4`):**
   - `pilih_audit_acak` hanya boleh dipanggil dokter `is_medical_director = true`; ditolak (`42501`) untuk admin, dokter non-PJ, resepsionis, anon.
   - Prioritas non-self-audit: dari 6 kunjungan dokter lain + 3 kunjungan dokter PJ sendiri → 5 yang terpilih seluruhnya bukan kunjungan dokter PJ sendiri; bila hanya 2 kunjungan dokter lain + 4 kunjungan dokter PJ → terpilih 2 dokter lain + 3 dokter PJ (total 5).
   - Idempoten: memanggil `pilih_audit_acak` 2 kali pada bulan sama menghasilkan 5 `visit_id` yang persis sama.
   - `simpan_hasil_audit_klinis`: skor otomatis (mis. 3/4 `true` = `75`, 4/4 `true` = `100`), tolak `p_selesai = true` bila ada poin checklist `null`.
   - `ringkasan_audit_klinis_admin`: admin mendapat agregat skor akurat (hitung manual), bebas PHI (`JSON.stringify` tidak mengandung nama pasien/RM/catatan/visit_id).
   - RLS: `SELECT` langsung ke `clinical_audits` oleh admin / dokter non-PJ / dokter PJ klinik B mengembalikan 0 baris.
2. **Tes Vitest:**
   - `payrollSimulatorCalc.test.js`: verifikasi manual Skema A (40% bruto / potong modal) vs Skema B (gaji 5 jt + tier 25%/35% di 45 jt) pada Sepi/Sedang/Rame.
   - `clinicalAuditWidget.test.jsx`: mode Dokter PJ vs mode Admin bebas PHI.
3. **Bukti visual:** tangkapan layar terang & gelap, desktop 1440 & mobile 375 untuk `PayrollSimulator` dan `ClinicalAuditWidget` (mode PJ & mode Admin).
