# SOP-05 Lampiran — Lingkungan Staging Dentiva

_Dokumen pendamping SOP Perubahan & Rilis Dentiva (Kontrol #6 Asesmen Keamanan SATUSEHAT)._  
_Disusun: 6 Desember 2026 · Berlaku efektif: setelah demo lomba 8 Desember 2026 (≥ 9 Desember 2026)._

---

## 1. Tujuan & Prinsip Pemisahan

Lingkungan **staging** disediakan terpisah penuh dari produksi (`api.dentiva.id`, `app.dentiva.id`, `console.dentiva.id`) untuk:
1. Memverifikasi migrasi database, kebijakan RLS, dan perubahan aplikasi sebelum rilis ke produksi.
2. Menjalankan uji keamanan aktif (`scripts/pentest/` dan OWASP ZAP Baseline/API Scan) tanpa risiko mengganggu layanan atau data klinik nyata.

> **Larangan Keras (UU PDP & Permenkes 24/2022):**  
> **DILARANG** menyalin, memulihkan backup, atau memasukkan data pasien produksi (NIK, nama pasien nyata, nomor WA, foto klinis, atau catatan rekam medis asli) ke lingkungan staging. Seluruh data di staging wajib 100% fiktif/sintetis.

---

## 2. Arsitektur Staging

| Komponen | Produksi | Staging (Aktif ≥ 9 Des 2026) |
|---|---|---|
| **Database & Auth (Supabase)** | VPS Biznet Gio (`api.dentiva.id`) | Proyek Supabase terpisah (`bpbgqillwkuhknjqzyfi`, dijadwalkan diaktifkan Ketua setelah demo lomba 8 Des 2026) |
| **Aplikasi Klinik (`apps/clinic`)** | Vercel Production (`app.dentiva.id`) | Vercel Preview Environment dengan `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` staging |
| **Aplikasi Console (`apps/console`)** | Vercel Production (`console.dentiva.id`) | Vercel Preview Environment dengan kredensial staging |
| **Integrasi Eksternal** | Midtrans Prod, WA Prod, SATUSEHAT Prod | Midtrans Sandbox, WA nonaktif/uji, SATUSEHAT Sandbox (`api-satusehat-stg.dto.kemkes.go.id`) |
| **Data** | Data klinik nyata (terenkripsi) | 100% fixture fiktif (Klinik A & Klinik B) |

---

## 3. Prosedur Menerapkan Migrasi ke Staging

Dilaksanakan oleh Ketua / PIC Teknis setelah proyek lab `bpbgqillwkuhknjqzyfi` dibuka kembali (≥ 9 Desember 2026):

1. **Verifikasi lokal lebih dulu** sebelum mendorong ke staging:
   ```bash
   npm run db:smoke
   npm run db:keamanan-k1
   ```
2. **Tautkan proyek staging** (gunakan profil/token khusus staging, jangan menimpa link produksi):
   ```bash
   supabase link --project-ref bpbgqillwkuhknjqzyfi
   ```
3. **Reset & terapkan seluruh rantai migrasi** dari `supabase/migrations/`:
   ```bash
   supabase db push
   ```
4. **Verifikasi isolasi tenant (RLS)** pada database staging:
   - Jalankan `supabase/snippets/verify_tenant_isolation.sql` terhadap database staging; pastikan **0 baris pelanggaran** dikembalikan.
5. **Terapkan Edge Functions staging** dengan rahasia sandbox (tidak boleh memakai secret produksi Midtrans/WA/SATUSEHAT).

---

## 4. Spesifikasi Seed Fixture Dua Klinik (Klinik A & Klinik B)

Untuk menguji isolasi multi-tenant (RLS/IDOR), staging diisi tepat **dua klinik fiktif** yang sepenuhnya terpisah:

| Entitas | Klinik A (Penguji / Pemohon) | Klinik B (Target Isolasi) |
|---|---|---|
| **Nama Klinik** | `Klinik Uji Alpha (Fiktif)` | `Klinik Uji Beta (Fiktif)` |
| **Kode Klinik** | `UJI-A` | `UJI-B` |
| **Status Klinik** | `active` | `active` (+ 1 akun/klinik uji `suspended` untuk uji penolakan token) |
| **Manajer Klinik (`admin`)** | `admin.a@staging.dentiva.test` | `admin.b@staging.dentiva.test` |
| **Dokter (`dokter`)** | `dokter.a@staging.dentiva.test` | `dokter.b@staging.dentiva.test` |
| **Resepsionis (`resepsionis`)** | `resepsionis.a@staging.dentiva.test` | `resepsionis.b@staging.dentiva.test` |
| **Data Pasien Fiktif** | 3 pasien sintetis (NIK fiktif `9999000000000001–0003`) | 3 pasien sintetis (NIK fiktif `9999000000000101–0103`) |
| **Kunjungan, RM, Pembayaran, Media** | Minimal 2 kunjungan + 1 media di bucket privat | Minimal 2 kunjungan + 1 media di bucket privat + 1 `informed_consents` + 1 `satusehat_outbox` |

**Catatan keamanan kredensial staging:**
- Kata sandi akun fixture staging tidak boleh ditulis di repositori Git; simpan di pengelola rahasia tim atau GitHub Secrets (`STAGING_*`).
- Setelah siklus uji keamanan selesai, data uji tambahan dapat di-reset ulang dari skrip seed fiktif.
