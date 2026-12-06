-- =============================================================================
-- Perbaikan form Pemeriksaan (MedicalRecordForm), temuan AG-C KMK 1423 · 6 Des 2026.
-- -----------------------------------------------------------------------------
-- Sejak awal, isian Tanda Vital, Ekstra Oral, dan Intra Oral di form ditulis ke state yang tidak pernah
-- disimpan, sehingga hilang saat Simpan. Frontend (Antigravity L12) akan menulis ke tabel yang benar. Migrasi
-- ini menyediakan kolom yang belum ada dan tabel tanda vital per pengukuran (riwayat, bisa ditautkan ke
-- kunjungan, cocok dengan Observation vital-signs SATUSEHAT).
-- =============================================================================

-- (Dijaga to_regclass: basis uji lama tidak punya kedua tabel ini; produksi punya.)
do $$
begin
  if to_regclass('public.extra_oral_data') is not null then
    alter table public.extra_oral_data
      add column if not exists wajah_keterangan text,
      add column if not exists kgb_kiri_konsistensi text,
      add column if not exists kgb_kanan_konsistensi text;
  end if;
  if to_regclass('public.intra_oral_data') is not null then
    alter table public.intra_oral_data
      add column if not exists risiko_karies_regio text,
      add column if not exists lain_lain_regio text,
      add column if not exists hubungan_rahang_lain text;
  end if;
end $$;

create table if not exists public.tanda_vital (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete cascade,
  patient_id uuid not null references public.patients (id) on delete cascade,
  visit_id uuid references public.visits (id) on delete set null,
  sistol smallint check (sistol between 40 and 300),
  diastol smallint check (diastol between 20 and 200),
  nadi smallint check (nadi between 20 and 250),
  pernapasan smallint check (pernapasan between 4 and 80),
  suhu numeric(4, 1) check (suhu between 30 and 45),
  diukur_pada timestamptz not null default now(),
  diukur_oleh uuid default auth.uid(),
  created_at timestamptz not null default now(),
  constraint tanda_vital_ada_isi check (num_nonnulls(sistol, diastol, nadi, pernapasan, suhu) > 0),
  constraint tanda_vital_td_berpasangan check ((sistol is null) = (diastol is null))
);
comment on table public.tanda_vital is 'Tanda vital per pengukuran (TD sistol/diastol mmHg, nadi & pernapasan x/menit, suhu °C).';

create index if not exists tanda_vital_pasien on public.tanda_vital (patient_id, diukur_pada desc);
create index if not exists tanda_vital_kunjungan on public.tanda_vital (visit_id) where visit_id is not null;

drop trigger if exists trg_tenant_fill_clinic_id on public.tanda_vital;
create trigger trg_tenant_fill_clinic_id before insert on public.tanda_vital
  for each row execute function public.tenant_fill_clinic_id();

-- Pasien & kunjungan harus milik klinik yang sama.
create or replace function public.tanda_vital_cek()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.patients p where p.id = new.patient_id and p.clinic_id = new.clinic_id) then
    raise exception 'Pasien tidak ditemukan di klinik ini' using errcode = '42501';
  end if;
  if new.visit_id is not null and not exists (
    select 1 from public.visits v where v.id = new.visit_id and v.clinic_id = new.clinic_id and v.patient_id = new.patient_id
  ) then
    raise exception 'Kunjungan tidak cocok dengan pasien' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and auth.uid() is not null then
    new.diukur_oleh := auth.uid();
  end if;
  return new;
end $$;
revoke all on function public.tanda_vital_cek() from public, anon, authenticated;

drop trigger if exists zz_tanda_vital_cek on public.tanda_vital;
create trigger zz_tanda_vital_cek before insert or update on public.tanda_vital
  for each row execute function public.tanda_vital_cek();

alter table public.tanda_vital enable row level security;

drop policy if exists tenant_default_access on public.tanda_vital;
create policy tenant_default_access on public.tanda_vital for all to authenticated
  using (clinic_id = (select public.get_user_clinic_id()))
  with check (clinic_id = (select public.get_user_clinic_id()));

drop policy if exists tenant_isolation on public.tanda_vital;
create policy tenant_isolation on public.tanda_vital as restrictive for all to public
  using (clinic_id = (select public.get_user_clinic_id()))
  with check (clinic_id = (select public.get_user_clinic_id()));

drop policy if exists medical_dokter_only on public.tanda_vital;
create policy medical_dokter_only on public.tanda_vital as restrictive for all to authenticated
  using ((select public.is_medical_reader())) with check ((select public.is_medical_reader()));

revoke all on public.tanda_vital from anon, authenticated;
grant select, delete on public.tanda_vital to authenticated;
grant insert (patient_id, visit_id, sistol, diastol, nadi, pernapasan, suhu, diukur_pada) on public.tanda_vital to authenticated;
grant update (visit_id, sistol, diastol, nadi, pernapasan, suhu, diukur_pada) on public.tanda_vital to authenticated;
grant all on public.tanda_vital to service_role;
