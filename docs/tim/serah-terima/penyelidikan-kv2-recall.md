# Penyelidikan KV2 — Penandaan Pasien Recall Datang & Atribusi Staf

- Peneliti: Agen Peneliti 2 (read-only) · Tanggal: 2026-11-29

## Ringkasan Temuan
1. **Dua jalur recall yang ada di skema:**
   - `public.recall_jadwal` (`20261128090000_recall_sop.sql`, `20261130090000_recall_wa.sql`): sudah punya `ditutup_oleh_visit_id` yang diisi otomatis oleh trigger `trg_recall_ikuti_kunjungan` saat `visits.status = 'completed'`. **Kelemahan atribusi:** kolom `status_diubah_oleh` bersifat mutabel dan di-reset ke `NULL` oleh `recall_wa_jawab()` (`20261130090000_recall_wa.sql:206`), serta satu kunjungan bisa menutup >1 `recall_jadwal`.
   - `public.recall_contacts` (`20261009054849_ai_phase_cde.sql`): mencatat `contacted_by = auth.uid()` secara append-only, tetapi **belum memiliki tautan ke `visits`** maupun deteksi kedatangan.
2. **Usulan skema non-breaking untuk KV2 (`recall_arrival_flat`):**
   - Tambah pada `public.visits`: `recall_handled_by uuid references public.users(id) on delete set null`, `recall_jadwal_id uuid references public.recall_jadwal(id) on delete set null`, `recall_contact_id uuid references public.recall_contacts(id) on delete set null`, dengan partial unique index masing-masing (`where ... is not null and deleted_at is null`) agar 1 recall tidak pernah diklaim 2 kunjungan dan 1 kunjungan hanya memberi maksimal 1 bonus.
   - Tambah pada `public.recall_jadwal`: `ditangani_oleh uuid references public.users(id) on delete set null`, `ditangani_at timestamptz` — diisi saat staf mengubah status (`diingatkan`/`dikonfirmasi`/`dibooking`) atau menjadwalkan kunjungan, dan **tidak pernah dihapus** oleh WA bot (`recall_wa_jawab`) atau cron (`recall_harian`).
   - Pasang trigger `BEFORE INSERT OR UPDATE` pada `public.visits` saat `status = 'completed'` & `recall_handled_by IS NULL`: cek prioritas 1 (`recall_jadwal` terbuka dengan `ditangani_oleh IS NOT NULL` yang cocok jendela `tanggal_target - 14`), lalu prioritas 2 (`recall_contacts` dalam 30 hari terakhir yang belum diklaim).
   - Pada KV2 payroll, bonus `recall_arrival_flat` cukup menghitung baris `visits` dengan `status = 'completed' AND deleted_at IS NULL AND recall_handled_by IS NOT NULL` pada periode bulan.
