# Staging Dentiva (proyek Supabase `bpbgqillwkuhknjqzyfi`)

Sejak 6 Des 2026, bekas proyek lab lomba dipakai sebagai **staging** (SOP-05 lampiran). Isinya 100% data fiktif.

| Bagian | Isi |
|---|---|
| Skema | baseline CI + seluruh `supabase/migrations` (dicatat di `riset_lab.berkas_diterapkan`) |
| `seed-staging.sql` | Klinik Uji Alpha (A), Beta (B), Gamma (C, ditangguhkan) + akun `<peran>.<a/b/c>@staging.dentiva.test`, 3 pasien fiktif per klinik A/B (NIK 9999…), kunjungan, media, consent, outbox |
| Data lama lab | klinik "Senyum Lestari (Lab Riset)" + 300 pasien sintetis + skema `riset` (sisa lomba, tetap fiktif) |

- **Sandi akun fixture** tidak ada di repo. Sandi dibuat acak dan disimpan di berkas lokal Ketua yang di-gitignore (`scripts/riset/.alat/staging.env` di worktree copilot-ketua). Seed menolak jalan tanpa setting `staging.sandi`.
- **Menerapkan migrasi baru ke staging:** Ketua menjalankan penerap staging (mode `--cek` / `--uji` / `--terapkan`). Penerap hanya mau ke ref `bpbgqillwkuhknjqzyfi` dan menolak host produksi.
- **Jangan pernah** memasukkan data produksi ke staging.
