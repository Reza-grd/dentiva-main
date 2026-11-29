-- =============================================================================
-- K1 · HIGH-1 (audit 29 Nov 2026): antrean SATUSEHAT tidak lagi membuka PHI ke klien
-- -----------------------------------------------------------------------------
-- Keputusan pemilik: admin hanya melihat STATUS antrean. Isi kiriman (payload FHIR: nama,
-- NIK, tanggal lahir, diagnosis) hanya dibaca sistem (service role), dan dikosongkan
-- otomatis begitu terkirim sukses.
--
-- 1. Hak akses per kolom: anon tidak punya akses sama sekali; authenticated hanya boleh
--    SELECT kolom status (tanpa payload, related_patient_id, triggered_by) dan UPDATE
--    kolom untuk tombol "Coba lagi". Tidak ada INSERT/DELETE dari klien.
-- 2. Policy: admin/dokter klinik sendiri boleh membaca; "Coba lagi" hanya untuk baris
--    gagal dan hanya mengembalikannya ke 'pending' (tidak bisa menandai sukses).
-- 3. Trigger: saat status menjadi 'success', payload diganti ringkasan tanpa PHI
--    (resourceType + kunci teknis yang dipakai prosesor). Pesan galat selalu disamarkan
--    dari deretan 16 digit (NIK) dan email.
-- 4. Baris sukses yang sudah ada disensor sekali jalan.
-- =============================================================================

-- 1. Hak akses ------------------------------------------------------------------
revoke all on table public.satusehat_outbox from anon, authenticated;
grant select (id, clinic_id, resource_type, related_visit_id, status, satusehat_resource_id,
              attempt_count, last_attempt_at, next_retry_at, last_error, created_at, updated_at,
              trigger_source)
  on public.satusehat_outbox to authenticated;
grant update (status, attempt_count, next_retry_at, updated_at)
  on public.satusehat_outbox to authenticated;
grant all on table public.satusehat_outbox to service_role;

-- 2. Policy ---------------------------------------------------------------------
drop policy if exists "Outbox_Clinic_Isolation" on public.satusehat_outbox;
drop policy if exists outbox_baca_status on public.satusehat_outbox;
drop policy if exists outbox_coba_lagi on public.satusehat_outbox;

create policy outbox_baca_status on public.satusehat_outbox
  for select to authenticated
  using (clinic_id = (select public.get_user_clinic_id())
         and (select public.get_user_role()) in ('admin', 'dokter'));

create policy outbox_coba_lagi on public.satusehat_outbox
  for update to authenticated
  using (clinic_id = (select public.get_user_clinic_id())
         and (select public.get_user_role()) in ('admin', 'dokter')
         and status in ('failed_retryable', 'failed_permanent'))
  with check (clinic_id = (select public.get_user_clinic_id())
              and status = 'pending');

-- 3. Sensor payload & pesan galat -----------------------------------------------
create or replace function public.outbox_samarkan_teks(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p is null then null else
    regexp_replace(
      regexp_replace(p, '[0-9]{16}', '[NIK]', 'g'),
      '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[email]', 'g')
  end;
$$;

-- Ringkasan payload tanpa PHI. Yang dipertahankan hanya yang dipakai prosesor/dedupe:
-- locationId & userId (uuid internal), dan identifier Observation (`<visit_id>-<kunci>`).
create or replace function public.outbox_payload_ringkas(p_resource_type text, p jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    '_disensor', true,
    'resourceType', coalesce(p ->> 'resourceType', p_resource_type),
    'locationId', p -> 'locationId',
    'userId', p -> 'userId',
    'identifier', case when p_resource_type = 'Observation'
                       then jsonb_build_array(jsonb_build_object('value', p -> 'identifier' -> 0 -> 'value'))
                  end
  ));
$$;

create or replace function public.outbox_sensor_sukses()
returns trigger
language plpgsql
security definer -- helper sensor tidak dibuka ke klien; pemicu tetap jalan untuk update "Coba lagi"
set search_path = ''
as $$
begin
  new.last_error := public.outbox_samarkan_teks(new.last_error);
  if new.status = 'success' and coalesce((new.payload ->> '_disensor')::boolean, false) is not true then
    new.payload := public.outbox_payload_ringkas(new.resource_type, new.payload);
  end if;
  return new;
end;
$$;

drop trigger if exists outbox_sensor_sukses on public.satusehat_outbox;
create trigger outbox_sensor_sukses
  before insert or update of status, payload, last_error on public.satusehat_outbox
  for each row execute function public.outbox_sensor_sukses();

revoke all on function public.outbox_samarkan_teks(text) from public, anon, authenticated;
revoke all on function public.outbox_payload_ringkas(text, jsonb) from public, anon, authenticated;
revoke all on function public.outbox_sensor_sukses() from public, anon, authenticated;

-- 4. Sensor baris lama ------------------------------------------------------------
update public.satusehat_outbox
   set payload = public.outbox_payload_ringkas(resource_type, payload)
 where status = 'success' and coalesce((payload ->> '_disensor')::boolean, false) is not true;

update public.satusehat_outbox
   set last_error = public.outbox_samarkan_teks(last_error)
 where last_error ~ '[0-9]{16}|@';
