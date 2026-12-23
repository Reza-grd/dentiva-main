-- Revisi pemilik 23 Des 2026: aturan pakai bawaan per obat.
-- Saat dokter memilih obat di form resep, dosis, satuan dosis, sediaan, rute, frekuensi (aturan minum),
-- aturan tambahan, dan jumlah langsung terisi dari pengaturan obat (Inventori → Master Bahan), dan tetap
-- bisa diubah dokter. dosis_default & frekuensi_default sudah ada; kolom lainnya ditambahkan di sini.
-- Semua kolom opsional (NULL = tidak ada bawaan), tidak mengubah data lama.

alter table public.master_bahan
  -- Sudah ada di produksi (skema lama); "if not exists" agar lingkungan baru juga lengkap.
  add column if not exists dosis_default text,
  add column if not exists frekuensi_default text,
  add column if not exists unit_dosis_default text,
  add column if not exists sediaan_default text,
  add column if not exists rute_default text,
  add column if not exists aturan_tambahan_default text,
  add column if not exists qty_default integer;

alter table public.master_bahan drop constraint if exists master_bahan_aturan_pakai_bawaan_chk;
alter table public.master_bahan add constraint master_bahan_aturan_pakai_bawaan_chk check (
  (qty_default is null or qty_default between 1 and 999)
  and (dosis_default is null or char_length(dosis_default) <= 50)
  and (frekuensi_default is null or char_length(frekuensi_default) <= 50)
  and (unit_dosis_default is null or char_length(unit_dosis_default) <= 30)
  and (sediaan_default is null or char_length(sediaan_default) <= 30)
  and (rute_default is null or char_length(rute_default) <= 30)
  and (aturan_tambahan_default is null or char_length(aturan_tambahan_default) <= 200)
) not valid;

comment on column public.master_bahan.unit_dosis_default is 'Satuan dosis bawaan di form resep (mg, ml, tablet, ...)';
comment on column public.master_bahan.sediaan_default is 'Bentuk sediaan bawaan di form resep (tablet, kapsul, sirup, ...)';
comment on column public.master_bahan.rute_default is 'Rute pemberian bawaan di form resep (oral, topikal, kumur, ...)';
comment on column public.master_bahan.aturan_tambahan_default is 'Aturan tambahan bawaan, mis. "Sesudah makan, habiskan"';
comment on column public.master_bahan.qty_default is 'Jumlah bawaan yang diresepkan (satuan dasar)';
