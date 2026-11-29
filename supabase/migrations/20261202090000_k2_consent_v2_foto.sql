-- =============================================================================
-- K2 · Fase 1: Informed Consent v2 & Foto Klinis Before–After
-- -----------------------------------------------------------------------------
-- 1. informed_consents diperluas (kolom nullable, data lama tetap sah):
--    template, isi tersnapshot, penanda tangan pasien/wali/keluarga, tanda tangan dokter
--    & saksi, izin publikasi foto (UU PDP), waktu tanda tangan, hash integritas SHA-256.
--    Hash dihitung DATABASE (pemicu) dari JSON kanonik (kunci terurut) → tidak bisa dipalsukan
--    klien; consent v2 yang sudah ditandatangani tidak dapat diubah/dihapus.
-- 2. Consent hanya untuk dokter (sejajar tabel medis lain). Resepsionis melihat STATUS saja
--    lewat RPC ringkasan_consent_pasien (tanpa isi/tanda tangan).
-- 3. consent_templates: templat bawaan Dentiva (clinic_id NULL, baca saja) + templat klinik.
-- 4. RPC simpan_consent_v2 (validasi lengkap) & verifikasi_consent.
-- 5. patient_media: fase klinis, sudut foto, waktu ambil, label kasus, tautan paket perawatan.
-- =============================================================================

-- 1. Kolom baru informed_consents ---------------------------------------------
alter table public.informed_consents
  add column if not exists versi smallint not null default 1,
  add column if not exists template_id uuid,
  add column if not exists consent_content jsonb,
  add column if not exists signer_role text,
  add column if not exists signer_name text,
  add column if not exists signer_relation text,
  add column if not exists doctor_signature_data text,
  add column if not exists witness_name text,
  add column if not exists witness_signature_data text,
  add column if not exists photo_publication_consent boolean not null default false,
  add column if not exists signed_at timestamptz,
  add column if not exists signed_by uuid references public.users (id) on delete set null,
  add column if not exists content_sha256 text;

alter table public.informed_consents drop constraint if exists informed_consents_signer_role_check;
alter table public.informed_consents add constraint informed_consents_signer_role_check
  check (signer_role is null or signer_role in ('pasien', 'wali', 'keluarga'));
alter table public.informed_consents drop constraint if exists informed_consents_versi_check;
alter table public.informed_consents add constraint informed_consents_versi_check check (versi in (1, 2));

-- 2. Templat consent -------------------------------------------------------------
create table if not exists public.consent_templates (
  id                 uuid primary key default gen_random_uuid(),
  clinic_id          uuid references public.clinics (id) on delete cascade, -- NULL = templat bawaan Dentiva
  title              text not null check (length(trim(title)) between 3 and 200),
  treatment_category text not null default 'lainnya',
  body_markdown      text not null default '',
  risks              jsonb not null default '[]'::jsonb check (jsonb_typeof(risks) = 'array'),
  alternatives       jsonb not null default '[]'::jsonb check (jsonb_typeof(alternatives) = 'array'),
  is_active          boolean not null default true,
  created_by         uuid references public.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists consent_templates_clinic on public.consent_templates (clinic_id, is_active);

-- template_id sengaja TANPA foreign key: templat bawaan ber-clinic_id NULL akan ditolak pemicu
-- audit_tenant_relations (relasi lintas klinik). Keabsahannya diperiksa simpan_consent_v2; isi templat
-- tetap tersnapshot di consent_content sehingga consent tidak bergantung pada templat.

alter table public.consent_templates enable row level security;
revoke all on public.consent_templates from anon, authenticated;
grant select, insert, update, delete on public.consent_templates to authenticated;
grant all on public.consent_templates to service_role;

drop policy if exists consent_templates_baca on public.consent_templates;
create policy consent_templates_baca on public.consent_templates for select to authenticated
  using ((select public.get_user_clinic_id()) is not null
         and (clinic_id is null or clinic_id = (select public.get_user_clinic_id()))
         and (select public.get_user_role()) in ('admin', 'dokter'));
drop policy if exists consent_templates_tulis_i on public.consent_templates;
create policy consent_templates_tulis_i on public.consent_templates for insert to authenticated
  with check (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) in ('admin', 'dokter'));
drop policy if exists consent_templates_tulis_u on public.consent_templates;
create policy consent_templates_tulis_u on public.consent_templates for update to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) in ('admin', 'dokter'))
  with check (clinic_id = (select public.get_user_clinic_id()));
drop policy if exists consent_templates_tulis_d on public.consent_templates;
create policy consent_templates_tulis_d on public.consent_templates for delete to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) in ('admin', 'dokter'));

create or replace function public.consent_templates_diperbarui()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;
drop trigger if exists consent_templates_diperbarui on public.consent_templates;
create trigger consent_templates_diperbarui before update on public.consent_templates
  for each row execute function public.consent_templates_diperbarui();

-- Templat bawaan (contoh umum; klinik WAJIB meninjau & menyesuaikan dengan kebijakan klinik & dokter).
insert into public.consent_templates (id, clinic_id, title, treatment_category, body_markdown, risks, alternatives)
values
  ('c0a5e000-0000-4000-8000-000000000001', null, 'Pencabutan Gigi', 'bedah',
   'Saya menyetujui tindakan pencabutan gigi sesuai penjelasan dokter, termasuk pemberian anestesi lokal.',
   '["Nyeri dan bengkak setelah tindakan","Perdarahan","Infeksi atau dry socket","Mati rasa sementara pada bibir/lidah","Fraktur akar atau gigi sebelah"]',
   '["Perawatan saluran akar bila gigi masih dapat dipertahankan","Tidak dilakukan tindakan (dengan risiko keluhan berlanjut)"]'),
  ('c0a5e000-0000-4000-8000-000000000002', null, 'Perawatan Saluran Akar', 'endodonti',
   'Saya menyetujui perawatan saluran akar yang dilakukan dalam beberapa kunjungan sesuai penjelasan dokter.',
   '["Nyeri setelah kunjungan","Instrumen patah di dalam saluran akar","Perawatan ulang atau pencabutan bila gagal","Gigi menjadi lebih rapuh dan memerlukan mahkota"]',
   '["Pencabutan gigi","Tidak dilakukan tindakan (dengan risiko infeksi berlanjut)"]'),
  ('c0a5e000-0000-4000-8000-000000000003', null, 'Ortodonti (Behel)', 'ortodonti',
   'Saya menyetujui perawatan ortodonti beserta jadwal kontrol berkala dan kewajiban menjaga kebersihan mulut.',
   '["Rasa tidak nyaman/nyeri setelah aktivasi","Dekalsifikasi (bercak putih) bila kebersihan kurang","Resorpsi akar","Relaps bila retainer tidak dipakai"]',
   '["Aligner transparan","Tidak dilakukan perawatan"]'),
  ('c0a5e000-0000-4000-8000-000000000004', null, 'Implan Gigi', 'implan',
   'Saya menyetujui tindakan pemasangan implan gigi beserta tahapan bedah dan prostetik sesuai penjelasan dokter.',
   '["Nyeri dan bengkak","Infeksi","Implan tidak menyatu dengan tulang","Cedera saraf atau sinus","Memerlukan cangkok tulang"]',
   '["Gigi tiruan jembatan","Gigi tiruan lepasan","Tidak dilakukan tindakan"]'),
  ('c0a5e000-0000-4000-8000-000000000005', null, 'Bleaching / Veneer', 'estetika',
   'Saya menyetujui tindakan estetika gigi dan memahami bahwa hasil warna/bentuk dapat berbeda dari perkiraan.',
   '["Gigi ngilu sementara","Hasil warna tidak merata","Veneer lepas atau retak","Pengurangan permukaan gigi (veneer)"]',
   '["Scaling dan polishing","Tidak dilakukan tindakan"]'),
  ('c0a5e000-0000-4000-8000-000000000006', null, 'Bedah Mulut Minor', 'bedah',
   'Saya menyetujui tindakan bedah mulut minor (mis. odontektomi) termasuk anestesi lokal dan penjahitan.',
   '["Nyeri, bengkak, dan memar","Perdarahan","Infeksi","Parestesi (kesemutan) sementara atau menetap","Trismus (sulit membuka mulut)"]',
   '["Rujukan ke spesialis bedah mulut","Observasi tanpa tindakan"]')
on conflict (id) do nothing;

-- 3. Hash integritas -------------------------------------------------------------
-- JSON kanonik: kunci objek diurutkan (kolasi "C"), tanpa spasi. Padanan JS:
--   const kanonik = (v) => Array.isArray(v) ? `[${v.map(kanonik).join(',')}]`
--     : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + kanonik(v[k])).join(',')}}`
--     : JSON.stringify(v);
create or replace function public.json_kanonik(p jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare hasil text;
begin
  case jsonb_typeof(p)
    when 'object' then
      select '{' || coalesce(string_agg(to_jsonb(k)::text || ':' || public.json_kanonik(v), ',' order by k collate "C"), '') || '}'
        into hasil from jsonb_each(p) as e(k, v);
    when 'array' then
      select '[' || coalesce(string_agg(public.json_kanonik(v), ',' order by i), '') || ']'
        into hasil from jsonb_array_elements(p) with ordinality as e(v, i);
    else
      hasil := coalesce(p::text, 'null');
  end case;
  return hasil;
end;
$$;

-- Isi yang ditandatangani (semua kolom bermakna hukum) → teks kanonik.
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
  ));
$$;

create or replace function public.consent_v2_kunci()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.versi = 2 then
      new.signed_at := now();
      new.content_sha256 := encode(extensions.digest(public.consent_isi_kanonik(new), 'sha256'), 'hex');
    else
      new.content_sha256 := null;
    end if;
    return new;
  end if;
  -- UPDATE / DELETE: consent v2 yang sudah ditandatangani bersifat final.
  if old.versi = 2 then
    -- Hapus berantai karena pasiennya dihapus (ON DELETE CASCADE) tetap diizinkan.
    if tg_op = 'DELETE' and not exists (select 1 from public.patients p where p.id = old.patient_id) then
      return old;
    end if;
    raise exception 'Informed consent yang sudah ditandatangani tidak dapat diubah atau dihapus' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists zzz_consent_v2_kunci on public.informed_consents;
create trigger zzz_consent_v2_kunci before insert or update or delete on public.informed_consents
  for each row execute function public.consent_v2_kunci();

-- 4. Hanya dokter yang membaca/menulis consent (resepsionis: RPC status) -----------
drop policy if exists medical_dokter_only on public.informed_consents;
create policy medical_dokter_only on public.informed_consents as restrictive for all to authenticated
  using ((select public.is_medical_reader())) with check ((select public.is_medical_reader()));

-- 5. RPC -------------------------------------------------------------------------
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
  if v_sig is null or v_sig !~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$' or length(v_sig) > 600000
     or v_doc_sig is null or v_doc_sig !~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$' or length(v_doc_sig) > 600000 then
    raise exception 'Tanda tangan pasien/wali dan dokter wajib ada' using errcode = '22023';
  end if;
  if (v_wit_name is null) <> (v_wit_sig is null)
     or (v_wit_sig is not null and (v_wit_sig !~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$' or length(v_wit_sig) > 600000)) then
    raise exception 'Nama dan tanda tangan saksi harus diisi bersamaan' using errcode = '22023';
  end if;

  select u.full_name into v_doc_name from public.users u where u.id = auth.uid();

  insert into public.informed_consents (
    clinic_id, patient_id, visit_id, template_id, versi, title, treatment_type, patient_name, doctor_name,
    consent_content, signer_role, signer_name, signer_relation, signature_data, doctor_signature_data,
    witness_name, witness_signature_data, photo_publication_consent, signed_by)
  values (
    cid, v_patient, v_visit, v_template, 2, trim(p ->> 'title'), trim(p ->> 'treatment_type'), trim(p ->> 'patient_name'),
    coalesce(v_doc_name, 'Dokter'), p -> 'consent_content', v_role,
    case when v_role = 'pasien' then null else trim(p ->> 'signer_name') end,
    case when v_role = 'pasien' then null else trim(p ->> 'signer_relation') end,
    v_sig, v_doc_sig, v_wit_name, v_wit_sig, coalesce((p ->> 'photo_publication_consent')::boolean, false), auth.uid())
  returning * into r;

  return jsonb_build_object('id', r.id, 'content_sha256', r.content_sha256, 'signed_at', r.signed_at, 'doctor_name', r.doctor_name);
end;
$$;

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
  if r.versi <> 2 then return jsonb_build_object('versi', r.versi, 'utuh', null); end if;
  hitung := encode(extensions.digest(public.consent_isi_kanonik(r), 'sha256'), 'hex');
  return jsonb_build_object('versi', 2, 'utuh', hitung = r.content_sha256, 'content_sha256', r.content_sha256, 'signed_at', r.signed_at);
end;
$$;

-- Status consent untuk resepsionis/dokter: tanpa isi, tanpa tanda tangan.
create or replace function public.ringkasan_consent_pasien(p_patient_id uuid)
returns table (id uuid, title text, treatment_type text, versi smallint, signed_at timestamptz, photo_publication_consent boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.title, c.treatment_type, c.versi, coalesce(c.signed_at, c.created_at), c.photo_publication_consent
  from public.informed_consents c
  where c.patient_id = p_patient_id
    and c.clinic_id = public.get_user_clinic_id()
    and public.get_user_role() in ('dokter', 'resepsionis')
  order by coalesce(c.signed_at, c.created_at) desc;
$$;

revoke all on function public.json_kanonik(jsonb) from public, anon;
grant execute on function public.json_kanonik(jsonb) to authenticated, service_role;
revoke all on function public.consent_isi_kanonik(public.informed_consents) from public, anon, authenticated;
revoke all on function public.consent_v2_kunci() from public, anon, authenticated;
revoke all on function public.consent_templates_diperbarui() from public, anon, authenticated;
revoke all on function public.simpan_consent_v2(jsonb) from public, anon;
grant execute on function public.simpan_consent_v2(jsonb) to authenticated;
revoke all on function public.verifikasi_consent(uuid) from public, anon;
grant execute on function public.verifikasi_consent(uuid) to authenticated;
revoke all on function public.ringkasan_consent_pasien(uuid) from public, anon;
grant execute on function public.ringkasan_consent_pasien(uuid) to authenticated;

-- 6. Foto klinis before–after ----------------------------------------------------
alter table public.patient_media
  add column if not exists clinical_phase text,
  add column if not exists clinical_angle text,
  add column if not exists taken_at timestamptz,
  add column if not exists case_label text,
  add column if not exists treatment_plan_case_id uuid; -- FK ditambahkan di Fase 2 (treatment_plan_cases)

alter table public.patient_media drop constraint if exists patient_media_clinical_phase_check;
alter table public.patient_media add constraint patient_media_clinical_phase_check
  check (clinical_phase is null or clinical_phase in ('before', 'progress', 'after'));
alter table public.patient_media drop constraint if exists patient_media_clinical_angle_check;
alter table public.patient_media add constraint patient_media_clinical_angle_check
  check (clinical_angle is null or clinical_angle in
    ('frontal', 'smile', 'lateral_left', 'lateral_right', 'occlusal_upper', 'occlusal_lower', 'radiology', 'other'));
alter table public.patient_media drop constraint if exists patient_media_case_label_check;
alter table public.patient_media add constraint patient_media_case_label_check
  check (case_label is null or length(case_label) <= 120);
create index if not exists patient_media_fase on public.patient_media (patient_id, clinical_phase) where deleted_at is null;
