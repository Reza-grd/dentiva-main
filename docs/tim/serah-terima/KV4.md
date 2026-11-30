# Serah Terima KV4 · Audit Acak 5 Rekam Medis (Backend)

- **Agen:** Agen D · Pengembang Backend KV4 (setelah menyelesaikan seluruh tinjauan silang KV0–KV3 & T1–T3)
- **Worktree / Cabang:** `D:\dentiva\antigravity-agen4` · `antigravity/KV4`
- **Status:** KV4 backend siap ditinjau (UI `PayrollSimulator.jsx` 100% di klien & `ClinicalAuditWidget.jsx` menyusul di paket frontend).

---

## 1. Berkas Baru
1. `supabase/migrations/20261225090000_kv4_simulator_audit_5rm.sql`
2. `supabase/tests/agent/kv4-simulator-audit.test.mjs`
3. `docs/tim/serah-terima/KV4.md`

### Baris skrip `package.json` yang perlu ditambahkan Koordinator
Karena Agen D tidak mengubah `package.json`, mohon Koordinator menambahkan baris berikut pada `"scripts"` di `package.json` root:
```json
"db:kv4": "node --test supabase/tests/agent/kv4-simulator-audit.test.mjs"
```

---

## 2. Ringkasan Desain Tabel & RPC

### 2.1 Tabel `public.clinical_audits`
- Kolom: `id`, `clinic_id` (`default public.get_user_clinic_id()`), `period_month` (awal bulan `YYYY-MM-01`), `visit_id`, `auditor_id`, `checklist` (`jsonb` 4 indikator: `diagnosis_sesuai_tindakan`, `consent_tindakan_berisiko`, `rencana_disetujui_pasien`, `dokumentasi_lengkap`), `skor` (`smallint 0..100`), `catatan` (`<= 2000` karakter), `status` (`'draft' | 'selesai'`), `completed_at`, `created_at`, `updated_at`, `unique (clinic_id, period_month, visit_id)`.
- Pemicu `zz_audit_tenant_relations` terpasang untuk mencegah relasi lintas klinik.
- **RLS ketat (anti-PHI):**
  - `SELECT`, `INSERT`, `UPDATE` **hanya** untuk pengguna berperan `'dokter'` dengan `users.is_medical_director = true` di klinik sendiri (tanpa hak `DELETE` bagi klien agar jejak audit tidak dapat dihapus).
  - `admin`, dokter biasa (non-PJ), `resepsionis`, `anon`, dan dokter PJ klinik lain = **0 akses** langsung ke `clinical_audits`.

### 2.2 RPC KV4 (semua `language plpgsql`, `security definer set search_path = ''`)
1. **`public.pilih_audit_acak(p_period_month date default null) returns jsonb`**
   - Khusus dokter `is_medical_director = true` klinik sendiri (`42501`); menolak periode masa depan (`22023`).
   - Idempoten per `(clinic_id, period_month)` dengan `pg_advisory_xact_lock`: panggilan ulang pada bulan sama tidak mengacak ulang.
   - Memilih hingga 5 kunjungan `completed` (`deleted_at is null`) periode bulan tersebut WIB dengan prioritas bukan kunjungan dokter PJ sendiri (`order by (v.dokter_id is not distinct from v_uid) asc, random()`).
   - Mencatat `audit_logs` (`CLINICAL`, `CLINICAL_AUDIT_GENERATED`, `LOW`) tanpa PHI.
2. **`public.simpan_hasil_audit_klinis(p_audit_id uuid, p_checklist jsonb, p_catatan text default null, p_selesai boolean default false) returns jsonb`**
   - Khusus dokter `is_medical_director = true` klinik sendiri (`42501`).
   - Memvalidasi 4 kunci checklist bertipe boolean/null; jika `p_selesai = true`, seluruh 4 poin wajib diisi (`22023`).
   - Menghitung `skor = round((jumlah_true / 4) * 100)::smallint` (0/25/50/75/100) otomatis dan mencatat `audit_logs` (`CLINICAL`, `CLINICAL_AUDIT_COMPLETED`, `LOW`, tanpa catatan/PHI).
3. **`public.ringkasan_audit_klinis_admin(p_months int default 6) returns jsonb`**
   - Khusus `admin` atau dokter `is_medical_director = true` klinik sendiri (`42501`); validasi `p_months` `1..24` (`22023`).
   - Mengembalikan **hanya agregat bulanan** (`period_month`, `jumlah_sampel`, `jumlah_selesai`, `rata_rata_skor`, serta 4 persentase kepatuhan indikator bertipe `numeric` anti-overflow) — **0 PHI** (tanpa `visit_id`, `patient_id`, nama pasien, nama dokter, maupun `catatan`).

### 2.3 Catatan Simulator Skema Gaji (`PayrollSimulator.jsx`)
- Berjalan 100% di klien memakai rata-rata uang masuk 6 bulan dari `report_pnl` (KV3), sehingga tidak memerlukan tabel/RPC baru di KV4. Spesifikasi lengkap UI tersedia di `docs/tim/penyelidikan/spesifikasi-kv4.md`.

---

## 3. Hasil Pengujian
Dijalankan pada worktree `D:\dentiva\antigravity-agen4` (cabang `antigravity/KV4`) sambil memegang kunci berat `D:\dentiva\.kunci-berat` secara atomik (setelah `npm ci` bersih tanpa symlink):
- `npm run db:smoke`: **247 lulus, 0 gagal** (termasuk `20261225090000_kv4_simulator_audit_5rm.sql`)
- `node --test supabase/tests/agent/kv4-simulator-audit.test.mjs`: **4/4 lulus, 0 gagal** (durasi ~6,1 detik)
  - Akses & penolakan peran (`anon`, `admin`, dokter non-PJ, `resepsionis` ditolak `42501` pada `pilih_audit_acak`; periode masa depan ditolak `22023`).
  - Pemilihan 5 sampel acak: Klinik A (6 kunjungan dokter lain vs 3 dokter PJ → seluruh 5 sampel dari dokter lain), idempoten saat dipanggil 2× di bulan sama; Klinik B (2 dokter lain + 4 dokter PJ → tepat 2 dokter lain + 3 dokter PJ = 5).
  - RLS ketat `clinical_audits`: Dokter PJ A melihat 5 baris; Admin A, Dokter non-PJ A, Resepsionis A = 0 baris; Dokter PJ B hanya melihat 5 baris milik Klinik B.
  - Skor otomatis & ringkasan Admin: Audit 1 (4/4 = `100`), Audit 2 (3/4 = `75`, consent = `false`) → `jumlah_sampel = 5`, `jumlah_selesai = 2`, `rata_rata_skor = 87,50`, kepatuhan diagnosis `100%`, consent `50%`, rencana `100%`, dokumentasi `100%`, bebas PHI & bebas catatan klinis; `audit_logs` tercatat tanpa PHI.

---

## 4. Pertanyaan untuk Ketua
- Tidak ada hambatan atau ambiguitas kontrak pada backend KV4.
