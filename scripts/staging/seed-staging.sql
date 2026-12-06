-- =============================================================================
-- Seed STAGING Dentiva (SOP-05 lampiran §4): Klinik Uji Alpha (A), Beta (B), Gamma (C, suspended).
-- 100% data fiktif. NIK 9999…, email @staging.dentiva.test, telepon 0800….
-- Sandi akun diambil dari setting sesi `staging.sandi` (diisi oleh skrip penerap dari berkas lokal yang
-- di-gitignore). Tanpa setting itu, seed ditolak supaya tidak ada sandi bawaan yang bocor.
-- Idempoten: aman dijalankan ulang (on conflict do nothing).
-- DILARANG dijalankan ke produksi (api.dentiva.id / 202.74.74.163).
-- =============================================================================
do $$
begin
  if coalesce(current_setting('staging.sandi', true), '') = '' then
    raise exception 'staging.sandi belum diisi';
  end if;
end $$;

insert into public.clinics (id, name, slug, status, phone, email, address, city, province, activated_at, suspended_at, suspended_reason, kode_wa) values
  ('5a600000-0000-4000-8000-00000000000a', 'Klinik Uji Alpha (Fiktif)', 'uji-a', 'active', '0800-0000-1001', 'klinik-a@staging.dentiva.test', 'Jl. Fiktif Alpha No. 1', 'Banda Aceh', 'Aceh', now(), null, null, 'UJIA'),
  ('5a600000-0000-4000-8000-00000000000b', 'Klinik Uji Beta (Fiktif)', 'uji-b', 'active', '0800-0000-1002', 'klinik-b@staging.dentiva.test', 'Jl. Fiktif Beta No. 2', 'Banda Aceh', 'Aceh', now(), null, null, 'UJIB'),
  ('5a600000-0000-4000-8000-00000000000c', 'Klinik Uji Gamma (Fiktif, ditangguhkan)', 'uji-c', 'suspended', '0800-0000-1003', 'klinik-c@staging.dentiva.test', 'Jl. Fiktif Gamma No. 3', 'Banda Aceh', 'Aceh', now(), now(), 'Uji penolakan token klinik nonaktif', 'UJIC')
on conflict (id) do nothing;

insert into public.clinic_subscriptions (id, clinic_id, plan_id, status, current_period_start, current_period_end, billing_cycle)
select ('5a60000f-0000-4000-8000-00000000000' || k)::uuid, ('5a600000-0000-4000-8000-00000000000' || k)::uuid,
       '1ab0000f-0000-4000-8000-000000000001', 'active', now(), now() + interval '10 years', 'yearly'
from unnest(array['a', 'b', 'c']) k
on conflict (id) do nothing;

-- Akun: <peran>.<klinik>@staging.dentiva.test, id 5a6000u0-…-<klinik><kode peran>
create temp table _akun (id uuid, email text, nama text, peran text, klinik uuid) on commit drop;
insert into _akun
select ('5a6000a0-0000-4000-8000-0000000000' || k || p.kode)::uuid,
       p.peran || '.' || k || '@staging.dentiva.test',
       initcap(p.peran) || ' Uji ' || upper(k),
       p.peran,
       ('5a600000-0000-4000-8000-00000000000' || k)::uuid
from unnest(array['a', 'b']) k,
     (values ('admin', '1'), ('dokter', '2'), ('resepsionis', '3')) p(peran, kode);
insert into _akun values ('5a6000a0-0000-4000-8000-0000000000c1', 'admin.c@staging.dentiva.test', 'Admin Uji C', 'admin', '5a600000-0000-4000-8000-00000000000c');

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select a.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', a.email,
       crypt(current_setting('staging.sandi'), gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('full_name', a.nama), now(), now()
from _akun a
on conflict (id) do nothing;

do $$
declare c text;
begin
  foreach c in array array['confirmation_token', 'recovery_token', 'email_change_token_new', 'email_change', 'email_change_token_current', 'phone_change', 'phone_change_token', 'reauthentication_token'] loop
    if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'users' and column_name = c) then
      execute format('update auth.users set %I = coalesce(%I, '''') where email like ''%%@staging.dentiva.test''', c, c);
    end if;
  end loop;
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  select u.id::text, u.id, jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), 'email', now(), now(), now()
  from auth.users u where u.email like '%@staging.dentiva.test'
    and not exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email');
end $$;

insert into public.users (id, email, full_name, role, clinic_id, status, is_active, jenis_dokter, practitioner_type)
select a.id, a.email, a.nama, a.peran, a.klinik, 'active', true,
       case when a.peran = 'dokter' then 'umum' end, case when a.peran = 'dokter' then 'dentist' end
from _akun a
on conflict (id) do nothing;

-- Pasien fiktif: 3 per klinik A/B. NIK A 9999000000000001–3, B 9999000000000101–103.
insert into public.patients (id, no_rm, nama_lengkap, tanggal_lahir, jenis_kelamin, alamat, no_wa, nik, wa_consent, status, clinic_id)
select ('5a600001-0000-4000-8000-0000000000' || k || n)::uuid,
       'RM-UJI' || upper(k) || n,
       private.encrypt_envelope('Pasien Fiktif ' || upper(k) || n, ('5a600000-0000-4000-8000-00000000000' || k)::uuid, false),
       date '1990-01-01' + (n::int * 400),
       case when n::int % 2 = 0 then 'Perempuan' else 'Laki-laki' end,
       private.encrypt_envelope('Jl. Fiktif ' || upper(k) || ' No. ' || n, ('5a600000-0000-4000-8000-00000000000' || k)::uuid, false),
       private.encrypt_envelope('0800000' || case k when 'a' then '1' else '2' end || '000' || n, ('5a600000-0000-4000-8000-00000000000' || k)::uuid, false),
       private.encrypt_envelope('99990000000' || case k when 'a' then '000' else '001' end || '0' || n, ('5a600000-0000-4000-8000-00000000000' || k)::uuid, false),
       false, 'active', ('5a600000-0000-4000-8000-00000000000' || k)::uuid
from unnest(array['a', 'b']) k, unnest(array['1', '2', '3']) n
on conflict (id) do nothing;

-- Kunjungan: 2 per klinik (pasien 1).
insert into public.visits (id, patient_id, visit_number, tanggal_kunjungan, jam_kunjungan, keluhan, diagnosa, kode_icd10, terapi, status, dokter_id, clinic_id)
select ('5a600002-0000-4000-8000-0000000000' || k || n)::uuid,
       ('5a600001-0000-4000-8000-0000000000' || k || '1')::uuid,
       n::int, current_date - (n::int * 7), '09:00',
       private.encrypt_envelope('Keluhan fiktif ' || n, ('5a600000-0000-4000-8000-00000000000' || k)::uuid, false),
       'Diagnosis fiktif', 'K02.1', 'Terapi fiktif', 'completed',
       ('5a6000a0-0000-4000-8000-0000000000' || k || '2')::uuid,
       ('5a600000-0000-4000-8000-00000000000' || k)::uuid
from unnest(array['a', 'b']) k, unnest(array['1', '2']) n
on conflict (id) do nothing;

-- Media pasien (metadata; berkasnya diunggah terpisah bila perlu) 1 per klinik.
insert into public.patient_media (id, patient_id, visit_id, category, filename, file_url, file_type, clinic_id)
select ('5a600003-0000-4000-8000-00000000000' || k)::uuid,
       ('5a600001-0000-4000-8000-0000000000' || k || '1')::uuid,
       ('5a600002-0000-4000-8000-0000000000' || k || '1')::uuid,
       'intraoral', 'uji-' || k || '.png',
       ('5a600000-0000-4000-8000-00000000000' || k) || '/5a600001-0000-4000-8000-0000000000' || k || '1/uji-' || k || '.png',
       'image/png', ('5a600000-0000-4000-8000-00000000000' || k)::uuid
from unnest(array['a', 'b']) k
on conflict (id) do nothing;

-- Klinik B: 1 informed consent (versi 1 sederhana) + 1 antrean SATUSEHAT.
insert into public.informed_consents (id, patient_id, visit_id, title, treatment_type, patient_name, doctor_name, signature_data, clinic_id)
values ('5a600004-0000-4000-8000-00000000000b', '5a600001-0000-4000-8000-0000000000b1', '5a600002-0000-4000-8000-0000000000b1',
        'Persetujuan Tindakan (fiktif)', 'Penambalan', 'Pasien Fiktif B1', 'Dokter Uji B',
        'data:image/png;base64,iVBORw0KGgo=', '5a600000-0000-4000-8000-00000000000b')
on conflict (id) do nothing;

insert into public.satusehat_outbox (id, clinic_id, resource_type, related_visit_id, related_patient_id, payload, status)
values ('5a600005-0000-4000-8000-00000000000b', '5a600000-0000-4000-8000-00000000000b', 'Encounter',
        '5a600002-0000-4000-8000-0000000000b1', '5a600001-0000-4000-8000-0000000000b1', '{"uji": true}'::jsonb, 'pending')
on conflict (id) do nothing;
