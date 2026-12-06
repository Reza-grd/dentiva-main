-- =============================================================================
-- KMK HK.01.07/MENKES/1423/2022, Lampiran B Rawat Jalan: paket P1 (verifikasi Ketua, 6 Des 2026)
-- Rujukan: docs/tim/penyelidikan/kmk-1423-verifikasi-ketua.md · frontend: Antigravity L13.
-- K-1 identitas pasien · K-2 general consent · K-3 tingkat kesadaran · K-4 diagnosis awal/primer/sekunder
-- K-5 informed consent setuju/tolak + saksi 2 (versi 3) · K-6 waktu & petugas tindakan · K-7 resep terstruktur
-- Semua kolom baru nullable/berdefault sehingga data lama tetap sah.
-- =============================================================================

-- K-1 · Identitas pasien -------------------------------------------------------
alter table public.patients
  add column if not exists nama_ibu_kandung text,
  add column if not exists rt text,
  add column if not exists rw text,
  add column if not exists kode_pos text,
  add column if not exists negara text default 'ID',
  add column if not exists kode_provinsi text,
  add column if not exists kode_kabupaten text,
  add column if not exists kode_kecamatan text,
  add column if not exists kode_desa text;

alter table public.patients drop constraint if exists patients_kmk_format;
alter table public.patients add constraint patients_kmk_format check (
  (rt is null or rt ~ '^[0-9]{1,3}$')
  and (rw is null or rw ~ '^[0-9]{1,3}$')
  and (kode_pos is null or kode_pos ~ '^[0-9]{5}$')
  and (negara is null or negara ~ '^[A-Z]{2}$')
  and (kode_provinsi is null or kode_provinsi ~ '^[0-9]{2}$')
  and (kode_kabupaten is null or kode_kabupaten ~ '^[0-9]{4}$')
  and (kode_kecamatan is null or kode_kecamatan ~ '^[0-9]{6}$')
  and (kode_desa is null or kode_desa ~ '^[0-9]{10}$')
  and (nama_ibu_kandung is null or length(nama_ibu_kandung) <= 150)
) not valid;
-- NOT VALID: baris lama tidak diperiksa ulang (kolomnya baru, isinya null), baris baru/ubahan diperiksa.

-- K-2 · General consent ----------------------------------------------------------
create table if not exists public.general_consents (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete cascade,
  patient_id uuid not null references public.patients (id) on delete cascade,
  disetujui_pada timestamptz not null default now(),
  penanggung_jawab_nama text not null,
  penanggung_jawab_hubungan text not null
    check (penanggung_jawab_hubungan in ('diri_sendiri', 'orang_tua', 'suami_istri', 'anak', 'wali', 'lainnya')),
  butir jsonb not null,
  keluarga_boleh_diberi_info jsonb not null default '[]'::jsonb,
  ttd_penanggung_jawab text not null,
  petugas_nama text not null,
  ttd_petugas text not null,
  isi_sha256 text,
  dicabut_pada timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
comment on table public.general_consents is 'General Consent (KMK 1423/2022 Rawat Jalan bagian III). Hanya lewat RPC simpan_general_consent; tidak diubah, versi lama diberi dicabut_pada.';
create index if not exists general_consents_pasien on public.general_consents (patient_id, disetujui_pada desc);
create unique index if not exists general_consents_satu_aktif on public.general_consents (patient_id) where dicabut_pada is null;

drop trigger if exists trg_tenant_fill_clinic_id on public.general_consents;
create trigger trg_tenant_fill_clinic_id before insert on public.general_consents
  for each row execute function public.tenant_fill_clinic_id();

alter table public.general_consents enable row level security;
drop policy if exists tenant_default_access on public.general_consents;
create policy tenant_default_access on public.general_consents for select to authenticated
  using (clinic_id = (select public.get_user_clinic_id()));
drop policy if exists tenant_isolation on public.general_consents;
create policy tenant_isolation on public.general_consents as restrictive for all to public
  using (clinic_id = (select public.get_user_clinic_id()))
  with check (clinic_id = (select public.get_user_clinic_id()));
revoke all on public.general_consents from anon, authenticated;
grant all on public.general_consents to service_role;

-- Final: hash isi dihitung server saat insert; setelah itu hanya dicabut_pada (sekali) yang boleh berubah.
create or replace function public.general_consents_kunci()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.disetujui_pada := now();
    new.dicabut_pada := null;
    new.isi_sha256 := encode(extensions.digest(
      public.json_kanonik(to_jsonb(new) - 'isi_sha256' - 'dicabut_pada' - 'created_at'), 'sha256'), 'hex');
    return new;
  end if;
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.patients p where p.id = old.patient_id) then return old; end if;
    raise exception 'General consent tidak dapat dihapus' using errcode = '42501';
  end if;
  if old.dicabut_pada is not null
     or (to_jsonb(new) - 'dicabut_pada') is distinct from (to_jsonb(old) - 'dicabut_pada') then
    raise exception 'General consent yang sudah ditandatangani tidak dapat diubah' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.general_consents_kunci() from public, anon, authenticated;
drop trigger if exists zz_general_consents_kunci on public.general_consents;
create trigger zz_general_consents_kunci before insert or update or delete on public.general_consents
  for each row execute function public.general_consents_kunci();

create or replace function public.simpan_general_consent(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid uuid := public.get_user_clinic_id();
  v_patient uuid := nullif(p ->> 'patient_id', '')::uuid;
  v_butir jsonb := p -> 'butir';
  v_kel jsonb := coalesce(p -> 'keluarga_boleh_diberi_info', '[]'::jsonb);
  v_ttd text := p ->> 'ttd_penanggung_jawab';
  v_ttd_p text := p ->> 'ttd_petugas';
  k text;
  r public.general_consents;
begin
  if cid is null or coalesce(public.get_user_role(), '') not in ('admin', 'dokter', 'resepsionis') then
    raise exception 'Akses ditolak' using errcode = '42501';
  end if;
  if v_patient is null or not exists (select 1 from public.patients where id = v_patient and clinic_id = cid) then
    raise exception 'Pasien tidak ditemukan' using errcode = '22023';
  end if;
  if length(trim(coalesce(p ->> 'penanggung_jawab_nama', ''))) < 2 or length(trim(coalesce(p ->> 'petugas_nama', ''))) < 2 then
    raise exception 'Nama penanggung jawab dan petugas wajib diisi' using errcode = '22023';
  end if;
  if jsonb_typeof(v_butir) is distinct from 'object' then
    raise exception 'Butir persetujuan tidak valid' using errcode = '22023';
  end if;
  foreach k in array array['ketentuan_pembayaran', 'hak_kewajiban', 'tata_tertib', 'kebutuhan_penerjemah',
                           'kebutuhan_rohaniawan', 'pelepasan_info_penjamin', 'pelepasan_info_fasyankes_rujukan'] loop
    if jsonb_typeof(v_butir -> k) is distinct from 'boolean' then
      raise exception 'Butir persetujuan "%" wajib dijawab Ya/Tidak', k using errcode = '22023';
    end if;
  end loop;
  if jsonb_typeof(v_kel) is distinct from 'array' or jsonb_array_length(v_kel) > 20 then
    raise exception 'Daftar keluarga tidak valid' using errcode = '22023';
  end if;
  if v_ttd is null or v_ttd !~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$' or length(v_ttd) > 600000
     or v_ttd_p is null or v_ttd_p !~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$' or length(v_ttd_p) > 600000 then
    raise exception 'Tanda tangan penanggung jawab dan petugas wajib ada' using errcode = '22023';
  end if;

  update public.general_consents set dicabut_pada = now()
   where patient_id = v_patient and clinic_id = cid and dicabut_pada is null;

  insert into public.general_consents (clinic_id, patient_id, penanggung_jawab_nama, penanggung_jawab_hubungan, butir,
    keluarga_boleh_diberi_info, ttd_penanggung_jawab, petugas_nama, ttd_petugas)
  values (cid, v_patient, trim(p ->> 'penanggung_jawab_nama'), coalesce(nullif(p ->> 'penanggung_jawab_hubungan', ''), 'diri_sendiri'),
    v_butir, v_kel, v_ttd, trim(p ->> 'petugas_nama'), v_ttd_p)
  returning * into r;
  return to_jsonb(r);
end;
$$;

create or replace function public.general_consent_aktif(p_patient_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select to_jsonb(g)
  from public.general_consents g
  where g.patient_id = p_patient_id
    and g.clinic_id = public.get_user_clinic_id()
    and g.dicabut_pada is null
    and coalesce(public.get_user_role(), '') in ('admin', 'dokter', 'resepsionis')
  limit 1;
$$;

revoke all on function public.simpan_general_consent(jsonb) from public, anon;
grant execute on function public.simpan_general_consent(jsonb) to authenticated;
revoke all on function public.general_consent_aktif(uuid) from public, anon;
grant execute on function public.general_consent_aktif(uuid) to authenticated;

-- K-3 · Tingkat kesadaran (EWS 0–5) ----------------------------------------------
alter table public.tanda_vital add column if not exists kesadaran smallint check (kesadaran between 0 and 5);
alter table public.tanda_vital drop constraint if exists tanda_vital_ada_isi;
alter table public.tanda_vital add constraint tanda_vital_ada_isi
  check (num_nonnulls(sistol, diastol, nadi, pernapasan, suhu, kesadaran) > 0);
grant insert (kesadaran) on public.tanda_vital to authenticated;
grant update (kesadaran) on public.tanda_vital to authenticated;

-- K-4 · Diagnosis awal / primer / sekunder ---------------------------------------
create table if not exists public.visit_diagnosa (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics (id) on delete cascade,
  visit_id uuid not null references public.visits (id) on delete cascade,
  jenis text not null check (jenis in ('awal', 'primer', 'sekunder')),
  kode_icd10 text not null check (kode_icd10 ~ '^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$'),
  keterangan text,
  urutan smallint not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists visit_diagnosa_kunjungan on public.visit_diagnosa (visit_id, jenis, urutan);
create unique index if not exists visit_diagnosa_satu_primer on public.visit_diagnosa (visit_id) where jenis = 'primer';

drop trigger if exists trg_tenant_fill_clinic_id on public.visit_diagnosa;
create trigger trg_tenant_fill_clinic_id before insert on public.visit_diagnosa
  for each row execute function public.tenant_fill_clinic_id();

alter table public.visit_diagnosa enable row level security;
drop policy if exists tenant_default_access on public.visit_diagnosa;
create policy tenant_default_access on public.visit_diagnosa for select to authenticated
  using (clinic_id = (select public.get_user_clinic_id()));
drop policy if exists tenant_isolation on public.visit_diagnosa;
create policy tenant_isolation on public.visit_diagnosa as restrictive for all to public
  using (clinic_id = (select public.get_user_clinic_id()))
  with check (clinic_id = (select public.get_user_clinic_id()));
drop policy if exists medical_dokter_only on public.visit_diagnosa;
create policy medical_dokter_only on public.visit_diagnosa as restrictive for all to authenticated
  using ((select public.is_medical_reader())) with check ((select public.is_medical_reader()));
revoke all on public.visit_diagnosa from anon, authenticated;
grant select on public.visit_diagnosa to authenticated;
grant all on public.visit_diagnosa to service_role;

create or replace function public.simpan_diagnosa_kunjungan(p_visit_id uuid, p_daftar jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid uuid := public.get_user_clinic_id();
  v public.visits%rowtype;
  e jsonb;
  i int := 0;
  v_primer text;
begin
  if cid is null or public.get_user_role() is distinct from 'dokter' then
    raise exception 'Hanya dokter yang dapat mengisi diagnosis' using errcode = '42501';
  end if;
  select * into v from public.visits where id = p_visit_id and clinic_id = cid and deleted_at is null;
  if not found then raise exception 'Kunjungan tidak ditemukan' using errcode = '22023'; end if;
  if coalesce(v.is_locked, false) then
    raise exception 'Kunjungan terkunci; buka kunci dahulu' using errcode = '42501';
  end if;
  if jsonb_typeof(p_daftar) is distinct from 'array' or jsonb_array_length(p_daftar) > 30 then
    raise exception 'Daftar diagnosis tidak valid' using errcode = '22023';
  end if;
  if (select count(*) from jsonb_array_elements(p_daftar) x where x ->> 'jenis' = 'primer') > 1 then
    raise exception 'Diagnosis primer hanya boleh satu' using errcode = '22023';
  end if;

  delete from public.visit_diagnosa where visit_id = p_visit_id;
  for e in select * from jsonb_array_elements(p_daftar) loop
    i := i + 1;
    insert into public.visit_diagnosa (clinic_id, visit_id, jenis, kode_icd10, keterangan, urutan)
    values (cid, p_visit_id, e ->> 'jenis', upper(trim(e ->> 'kode_icd10')), nullif(trim(coalesce(e ->> 'keterangan', '')), ''), i);
  end loop;

  select d.kode_icd10 into v_primer from public.visit_diagnosa d where d.visit_id = p_visit_id and d.jenis = 'primer';
  update public.visits set kode_icd10 = v_primer
   where id = p_visit_id and kode_icd10 is distinct from v_primer and v_primer is not null;
end;
$$;
revoke all on function public.simpan_diagnosa_kunjungan(uuid, jsonb) from public, anon;
grant execute on function public.simpan_diagnosa_kunjungan(uuid, jsonb) to authenticated;

-- K-5 · Informed consent: setuju/tolak, konsekuensi, pendamping, saksi 2 (versi 3) ----
alter table public.informed_consents
  add column if not exists keputusan text not null default 'setuju',
  add column if not exists konsekuensi text,
  add column if not exists petugas_pendamping text,
  add column if not exists dijelaskan_pada timestamptz,
  add column if not exists witness2_name text,
  add column if not exists witness2_signature_data text;
alter table public.informed_consents drop constraint if exists informed_consents_keputusan_check;
alter table public.informed_consents add constraint informed_consents_keputusan_check check (keputusan in ('setuju', 'tolak'));
alter table public.informed_consents drop constraint if exists informed_consents_versi_check;
alter table public.informed_consents add constraint informed_consents_versi_check check (versi in (1, 2, 3));

-- Kanonik versi 2 TIDAK berubah (hash consent lama tetap cocok); versi 3 menambah kolom baru.
create or replace function public.consent_isi_kanonik(c public.informed_consents)
returns text
language sql
stable
set search_path = ''
as $$
  select public.json_kanonik(jsonb_build_object(
    'clinic_id', c.clinic_id, 'patient_id', c.patient_id, 'visit_id', c.visit_id, 'template_id', c.template_id,
    'title', c.title, 'treatment_type', c.treatment_type, 'consent_content', c.consent_content,
    'patient_name', c.patient_name, 'doctor_name', c.doctor_name,
    'signer_role', c.signer_role, 'signer_name', c.signer_name, 'signer_relation', c.signer_relation,
    'signature_data', c.signature_data, 'doctor_signature_data', c.doctor_signature_data,
    'witness_name', c.witness_name, 'witness_signature_data', c.witness_signature_data,
    'photo_publication_consent', c.photo_publication_consent,
    'signed_by', c.signed_by,
    'signed_at', to_char(c.signed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  ) || case when c.versi >= 3 then jsonb_build_object(
    'keputusan', c.keputusan, 'konsekuensi', c.konsekuensi, 'petugas_pendamping', c.petugas_pendamping,
    'dijelaskan_pada', to_char(c.dijelaskan_pada at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'witness2_name', c.witness2_name, 'witness2_signature_data', c.witness2_signature_data
  ) else '{}'::jsonb end);
$$;
revoke all on function public.consent_isi_kanonik(public.informed_consents) from public, anon, authenticated;

create or replace function public.consent_v2_kunci()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.versi >= 2 then
      new.signed_at := now();
      new.content_sha256 := encode(extensions.digest(public.consent_isi_kanonik(new), 'sha256'), 'hex');
    else
      new.content_sha256 := null;
    end if;
    return new;
  end if;
  if old.versi >= 2 then
    if tg_op = 'DELETE' and not exists (select 1 from public.patients p where p.id = old.patient_id) then
      return old;
    end if;
    raise exception 'Informed consent yang sudah ditandatangani tidak dapat diubah atau dihapus' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;

create or replace function public.simpan_consent_v2(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid uuid := public.get_user_clinic_id();
  v_patient uuid := nullif(p ->> 'patient_id', '')::uuid;
  v_visit uuid := nullif(p ->> 'visit_id', '')::uuid;
  v_template uuid := nullif(p ->> 'template_id', '')::uuid;
  v_role text := coalesce(nullif(p ->> 'signer_role', ''), 'pasien');
  v_sig text := p ->> 'signature_data';
  v_doc_sig text := p ->> 'doctor_signature_data';
  v_wit_name text := nullif(trim(coalesce(p ->> 'witness_name', '')), '');
  v_wit_sig text := nullif(p ->> 'witness_signature_data', '');
  v_wit2_name text := nullif(trim(coalesce(p ->> 'witness2_name', '')), '');
  v_wit2_sig text := nullif(p ->> 'witness2_signature_data', '');
  v_keputusan text := coalesce(nullif(p ->> 'keputusan', ''), 'setuju');
  v_konsekuensi text := nullif(trim(coalesce(p ->> 'konsekuensi', '')), '');
  v_dijelaskan timestamptz := coalesce(nullif(p ->> 'dijelaskan_pada', '')::timestamptz, now());
  v_doc_name text;
  r public.informed_consents;
begin
  if cid is null or public.get_user_role() is distinct from 'dokter' then
    raise exception 'Hanya dokter yang dapat membuat informed consent' using errcode = '42501';
  end if;
  if v_patient is null or not exists (select 1 from public.patients where id = v_patient and clinic_id = cid) then
    raise exception 'Pasien tidak ditemukan' using errcode = '22023';
  end if;
  if v_visit is not null and not exists (select 1 from public.visits where id = v_visit and patient_id = v_patient and clinic_id = cid) then
    raise exception 'Kunjungan tidak cocok dengan pasien' using errcode = '22023';
  end if;
  if v_template is not null and not exists (
       select 1 from public.consent_templates t where t.id = v_template and t.is_active and (t.clinic_id is null or t.clinic_id = cid)) then
    raise exception 'Templat consent tidak valid' using errcode = '22023';
  end if;
  if length(trim(coalesce(p ->> 'title', ''))) < 3 or length(trim(coalesce(p ->> 'treatment_type', ''))) < 2
     or length(trim(coalesce(p ->> 'patient_name', ''))) < 2 then
    raise exception 'Judul, jenis tindakan, dan nama pasien wajib diisi' using errcode = '22023';
  end if;
  if jsonb_typeof(p -> 'consent_content') is distinct from 'object' then
    raise exception 'Isi persetujuan tidak valid' using errcode = '22023';
  end if;
  if v_role not in ('pasien', 'wali', 'keluarga') then
    raise exception 'Peran penanda tangan tidak valid' using errcode = '22023';
  end if;
  if v_role <> 'pasien' and (length(trim(coalesce(p ->> 'signer_name', ''))) < 2 or length(trim(coalesce(p ->> 'signer_relation', ''))) < 2) then
    raise exception 'Nama dan hubungan wali/keluarga wajib diisi' using errcode = '22023';
  end if;
  if v_keputusan not in ('setuju', 'tolak') then
    raise exception 'Keputusan harus setuju atau tolak' using errcode = '22023';
  end if;
  if v_keputusan = 'tolak' and v_konsekuensi is null then
    raise exception 'Konsekuensi penolakan wajib diisi' using errcode = '22023';
  end if;
  if v_dijelaskan > now() + interval '5 minutes' then
    raise exception 'Waktu penjelasan tidak boleh di masa depan' using errcode = '22023';
  end if;
  if v_sig is null or v_sig !~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$' or length(v_sig) > 600000
     or v_doc_sig is null or v_doc_sig !~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$' or length(v_doc_sig) > 600000 then
    raise exception 'Tanda tangan pasien/wali dan dokter wajib ada' using errcode = '22023';
  end if;
  if (v_wit_name is null) <> (v_wit_sig is null)
     or (v_wit_sig is not null and (v_wit_sig !~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$' or length(v_wit_sig) > 600000))
     or (v_wit2_name is null) <> (v_wit2_sig is null)
     or (v_wit2_sig is not null and (v_wit2_sig !~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$' or length(v_wit2_sig) > 600000)) then
    raise exception 'Nama dan tanda tangan saksi harus diisi bersamaan' using errcode = '22023';
  end if;

  select u.full_name into v_doc_name from public.users u where u.id = auth.uid();

  insert into public.informed_consents (
    clinic_id, patient_id, visit_id, template_id, versi, title, treatment_type, patient_name, doctor_name,
    consent_content, signer_role, signer_name, signer_relation, signature_data, doctor_signature_data,
    witness_name, witness_signature_data, photo_publication_consent, signed_by,
    keputusan, konsekuensi, petugas_pendamping, dijelaskan_pada, witness2_name, witness2_signature_data)
  values (
    cid, v_patient, v_visit, v_template, 3, trim(p ->> 'title'), trim(p ->> 'treatment_type'), trim(p ->> 'patient_name'),
    coalesce(v_doc_name, 'Dokter'), p -> 'consent_content', v_role,
    case when v_role = 'pasien' then null else trim(p ->> 'signer_name') end,
    case when v_role = 'pasien' then null else trim(p ->> 'signer_relation') end,
    v_sig, v_doc_sig, v_wit_name, v_wit_sig, coalesce((p ->> 'photo_publication_consent')::boolean, false), auth.uid(),
    v_keputusan, v_konsekuensi, nullif(trim(coalesce(p ->> 'petugas_pendamping', '')), ''), v_dijelaskan, v_wit2_name, v_wit2_sig)
  returning * into r;

  return jsonb_build_object('id', r.id, 'versi', r.versi, 'keputusan', r.keputusan, 'content_sha256', r.content_sha256,
                            'signed_at', r.signed_at, 'doctor_name', r.doctor_name);
end;
$$;
revoke all on function public.simpan_consent_v2(jsonb) from public, anon;
grant execute on function public.simpan_consent_v2(jsonb) to authenticated;

create or replace function public.verifikasi_consent(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare r public.informed_consents; hitung text;
begin
  if public.get_user_role() is distinct from 'dokter' then
    raise exception 'Hanya dokter' using errcode = '42501';
  end if;
  select * into r from public.informed_consents where id = p_id and clinic_id = public.get_user_clinic_id();
  if not found then raise exception 'Consent tidak ditemukan' using errcode = '22023'; end if;
  if r.versi < 2 then return jsonb_build_object('versi', r.versi, 'utuh', null); end if;
  hitung := encode(extensions.digest(public.consent_isi_kanonik(r), 'sha256'), 'hex');
  return jsonb_build_object('versi', r.versi, 'utuh', hitung = r.content_sha256, 'content_sha256', r.content_sha256, 'signed_at', r.signed_at);
end;
$$;

drop function if exists public.ringkasan_consent_pasien(uuid);
create function public.ringkasan_consent_pasien(p_patient_id uuid)
returns table (id uuid, title text, treatment_type text, versi smallint, signed_at timestamptz,
               photo_publication_consent boolean, keputusan text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.title, c.treatment_type, c.versi, coalesce(c.signed_at, c.created_at), c.photo_publication_consent, c.keputusan
  from public.informed_consents c
  where c.patient_id = p_patient_id
    and c.clinic_id = public.get_user_clinic_id()
    and public.get_user_role() in ('dokter', 'resepsionis')
  order by coalesce(c.signed_at, c.created_at) desc;
$$;
revoke all on function public.ringkasan_consent_pasien(uuid) from public, anon;
grant execute on function public.ringkasan_consent_pasien(uuid) to authenticated;

-- K-6 · Tindakan: petugas, waktu, alat --------------------------------------------
alter table public.visit_treatments
  add column if not exists petugas_id uuid references public.users (id) on delete set null,
  add column if not exists mulai_pada timestamptz,
  add column if not exists selesai_pada timestamptz,
  add column if not exists alat_medis text;
alter table public.visit_treatments drop constraint if exists visit_treatments_waktu_check;
alter table public.visit_treatments add constraint visit_treatments_waktu_check
  check (selesai_pada is null or mulai_pada is null or selesai_pada >= mulai_pada);

create or replace function public.visit_treatments_cek_petugas()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.petugas_id is not null and not exists (
    select 1 from public.users u where u.id = new.petugas_id and u.clinic_id = new.clinic_id) then
    raise exception 'Petugas bukan staf klinik ini' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.visit_treatments_cek_petugas() from public, anon, authenticated;
drop trigger if exists zz_visit_treatments_cek_petugas on public.visit_treatments;
create trigger zz_visit_treatments_cek_petugas before insert or update of petugas_id on public.visit_treatments
  for each row execute function public.visit_treatments_cek_petugas();

-- RPC simpan tindakan ikut membawa kolom baru (sebelumnya baris dihapus-tulis ulang → kolom baru akan hilang).
create or replace function public.replace_visit_treatments(p_visit_id uuid, p_treatments jsonb)
returns void language plpgsql security definer set search_path to 'public', 'extensions'
as $$
declare r text := public.get_user_role(); v public.visits%rowtype;
begin
  if r is null or r not in ('dokter', 'resepsionis') then
    raise exception 'Akses ditolak' using errcode = 'insufficient_privilege';
  end if;
  select * into v from public.visits where id = p_visit_id and clinic_id = public.get_user_clinic_id() and deleted_at is null;
  if not found then raise exception 'Kunjungan tidak ditemukan' using errcode = 'no_data_found'; end if;
  if r <> 'dokter' and v.status = 'completed' then
    raise exception 'Tindakan kunjungan yang sudah selesai hanya dapat diubah dokter' using errcode = '42501';
  end if;
  if exists (select 1 from public.payments where visit_id = p_visit_id and status_pembayaran = 'paid') then
    raise exception 'Tindakan tidak dapat diubah setelah pembayaran lunas' using errcode = '42501';
  end if;
  delete from visit_treatments where visit_id = p_visit_id;
  if jsonb_array_length(p_treatments) > 0 then
    insert into visit_treatments (visit_id, treatment_id, tooth_number, quantity, harga_satuan, subtotal, notes,
                                  petugas_id, mulai_pada, selesai_pada, alat_medis)
    select p_visit_id, (elem->>'treatment_id')::uuid, (elem->>'tooth_number')::integer, (elem->>'quantity')::integer,
           (elem->>'harga_satuan')::numeric, (elem->>'subtotal')::numeric, elem->>'notes',
           nullif(elem->>'petugas_id', '')::uuid, nullif(elem->>'mulai_pada', '')::timestamptz,
           nullif(elem->>'selesai_pada', '')::timestamptz, nullif(trim(coalesce(elem->>'alat_medis', '')), '')
    from jsonb_array_elements(p_treatments) as elem
    where exists (select 1 from public.treatments t where t.id = (elem->>'treatment_id')::uuid and t.clinic_id = public.get_user_clinic_id());
  end if;
end;
$$;

-- K-7 · Resep terstruktur ---------------------------------------------------------
alter table public.visit_obat
  add column if not exists nomor_resep text,
  add column if not exists sediaan text,
  add column if not exists rute text,
  add column if not exists unit_dosis text,
  add column if not exists aturan_tambahan text,
  add column if not exists status text not null default 'pending',
  add column if not exists diresepkan_pada timestamptz not null default now();
alter table public.visit_obat drop constraint if exists visit_obat_kmk_check;
alter table public.visit_obat add constraint visit_obat_kmk_check check (
  status in ('pending', 'diberikan')
  and (rute is null or rute in ('oral', 'topikal', 'kumur', 'sublingual', 'injeksi', 'lainnya'))
  and (sediaan is null or length(sediaan) <= 50)
  and (unit_dosis is null or length(unit_dosis) <= 30)
  and (aturan_tambahan is null or length(aturan_tambahan) <= 300)
);

-- Nomor resep per kunjungan diisi server; dosis/rute/sediaan/aturan hanya dokter (memperluas guard B06).
create or replace function public.guard_visit_obat_clinical()
returns trigger language plpgsql security definer set search_path = public
as $$
declare v_no text;
begin
  if tg_op = 'INSERT' then
    select 'R-' || coalesce(to_jsonb(v) ->> 'visit_number', left(v.id::text, 8)) into v_no from public.visits v where v.id = new.visit_id;
    new.nomor_resep := v_no;
  else
    new.nomor_resep := old.nomor_resep;
  end if;
  if auth.uid() is null or public.get_user_role() = 'dokter' then return new; end if;
  if tg_op = 'INSERT' then
    new.dosis := null; new.frekuensi := null;
    new.sediaan := null; new.rute := null; new.unit_dosis := null; new.aturan_tambahan := null;
  else
    new.dosis := old.dosis; new.frekuensi := old.frekuensi;
    new.sediaan := old.sediaan; new.rute := old.rute; new.unit_dosis := old.unit_dosis; new.aturan_tambahan := old.aturan_tambahan;
  end if;
  return new;
end;
$$;
