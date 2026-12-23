-- Uji klinik ramai 24 Des 2026 (F10, F12, F13, F15, S4).
-- Satu aturan pembagian jam, satu sumber "jam terisi", dan satu nomor antrean untuk semua layar.

-- F15: jam praktik ÷ kapasitas, dibulatkan turun ke 60/30/15/10/5 menit supaya jam bulat (10.00, 10.30) selalu ada.
create or replace function public.menit_per_slot(p_mulai time, p_selesai time, p_kapasitas integer)
returns integer language sql immutable set search_path = ''
as $function$
  select case
    when coalesce(p_kapasitas, 0) <= 0 or p_selesai <= p_mulai then 30
    else coalesce((select max(m) from unnest(array[5, 10, 15, 30, 60]) m
                    where m <= floor(extract(epoch from (p_selesai - p_mulai)) / 60 / p_kapasitas)), 5)
  end
$function$;

create or replace function private.slot_sama(p_a time, p_b time, p_mulai time, p_selesai time, p_kapasitas integer)
returns boolean language sql immutable set search_path = ''
as $function$
  select p_a = p_b or (p_a >= p_mulai and p_b >= p_mulai and p_a < p_selesai and p_b < p_selesai
    and floor(extract(epoch from (p_a - p_mulai)) / 60 / public.menit_per_slot(p_mulai, p_selesai, p_kapasitas))
      = floor(extract(epoch from (p_b - p_mulai)) / 60 / public.menit_per_slot(p_mulai, p_selesai, p_kapasitas)))
$function$;

-- F10: booking yang sudah didaftarkan menunjuk ke kunjungannya, jadi tidak dihitung dua kali.
alter table public.booking_requests add column if not exists visit_id uuid references public.visits(id) on delete set null;
create index if not exists idx_booking_requests_visit on public.booking_requests (visit_id) where visit_id is not null;

-- Kunjungan yang tidak batal + booking menunggu/dikonfirmasi yang belum menjadi kunjungan.
create or replace function private.jadwal_terisi_klinik(p_clinic uuid, p_dari date, p_sampai date)
returns table (dokter_id uuid, tanggal date, jam time, sumber text, ref_id uuid)
language sql stable security definer set search_path = ''
as $function$
  select v.dokter_id, v.tanggal_kunjungan, v.jam_kunjungan::time, 'kunjungan', v.id
    from public.visits v
   where v.clinic_id = p_clinic and v.deleted_at is null and coalesce(v.status, 'scheduled') <> 'cancelled'
     and v.tanggal_kunjungan between p_dari and p_sampai
  union all
  select b.dokter_id, b.requested_date, b.requested_time, case b.status when 'confirmed' then 'booking' else 'menunggu' end, b.id
    from public.booking_requests b
   where b.clinic_id = p_clinic and b.status in ('pending', 'confirmed') and b.visit_id is null
     and b.requested_date between p_dari and p_sampai
     and not exists (select 1 from public.visits v
                      where v.clinic_id = p_clinic and v.dokter_id = b.dokter_id and v.deleted_at is null
                        and coalesce(v.status, 'scheduled') <> 'cancelled'
                        and v.tanggal_kunjungan = b.requested_date and v.jam_kunjungan::time = b.requested_time)
$function$;

create or replace function public.jadwal_terisi(p_dari date, p_sampai date)
returns table (dokter_id uuid, tanggal date, jam time, sumber text, ref_id uuid)
language plpgsql stable security definer set search_path = ''
as $function$
begin
  if public.get_user_clinic_id() is null or coalesce(public.get_user_role(), '') not in ('resepsionis', 'dokter') then
    raise exception 'Akses ditolak' using errcode = '42501';
  end if;
  if p_dari is null or p_sampai is null or p_sampai < p_dari or p_sampai > p_dari + 100 then
    raise exception 'Rentang tanggal tidak valid' using errcode = '22023';
  end if;
  return query select * from private.jadwal_terisi_klinik(public.get_user_clinic_id(), p_dari, p_sampai);
end;
$function$;

-- F13: nomor urut menurut jam kunjungan; yang batal tidak dihitung. Dipakai layar TV dan dasbor.
create or replace function private.nomor_antrean(p_clinic uuid, p_tanggal date)
returns table (visit_id uuid, nomor integer)
language sql stable security definer set search_path = ''
as $function$
  select v.id, (row_number() over (order by v.jam_kunjungan nulls last, v.created_at, v.id))::integer
    from public.visits v
   where v.clinic_id = p_clinic and v.tanggal_kunjungan = p_tanggal and v.deleted_at is null
     and coalesce(v.status, 'scheduled') <> 'cancelled'
$function$;

revoke all on function private.slot_sama(time, time, time, time, integer), private.jadwal_terisi_klinik(uuid, date, date),
  private.nomor_antrean(uuid, date) from public, anon, authenticated;
revoke all on function public.jadwal_terisi(date, date) from public, anon;
grant execute on function public.jadwal_terisi(date, date) to authenticated;

CREATE OR REPLACE FUNCTION public.get_booking_page(p_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_clinic record;
  v_name text;
  v_doctors jsonb;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  select c.id, c.name, c.phone, c.address, c.city into v_clinic
  from public.clinics c
  where c.slug = lower(trim(p_slug)) and c.status in ('trial', 'active');
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if not exists (select 1 from public.clinic_settings
                 where clinic_id = v_clinic.id and key = 'online_booking_enabled' and value = 'true') then
    return jsonb_build_object('ok', false, 'reason', 'disabled');
  end if;
  select coalesce(nullif(trim(value), ''), v_clinic.name) into v_name
  from public.clinic_settings where clinic_id = v_clinic.id and key = 'clinic_name';
  select coalesce(jsonb_agg(d order by d->>'name'), '[]'::jsonb) into v_doctors
  from (
    select jsonb_build_object(
      'id', u.id,
      'name', trim(concat_ws(' ', nullif(trim(u.gelar_depan), ''), u.full_name))
              || coalesce(', ' || nullif(trim(u.gelar_belakang), ''), ''),
      'schedules', (select coalesce(jsonb_agg(jsonb_build_object(
                       'hari', s.hari, 'mulai', to_char(s.jam_mulai, 'HH24:MI'), 'selesai', to_char(s.jam_selesai, 'HH24:MI'),
                       'menit', public.menit_per_slot(s.jam_mulai, s.jam_selesai, s.kapasitas_pasien_per_hari))
                       order by s.hari, s.jam_mulai), '[]'::jsonb)
                    from public.doctor_schedules s
                    where s.dokter_id = u.id and s.clinic_id = v_clinic.id and coalesce(s.is_active, true)),
      -- Jam & tanggal yang sudah terisi (hanya waktunya, tanpa data pasien) agar tidak ditawarkan lagi.
      'terisi', (select coalesce(jsonb_agg(distinct to_char(j.tanggal, 'YYYY-MM-DD') || ' ' || to_char(j.jam, 'HH24:MI')), '[]'::jsonb)
                   from private.jadwal_terisi_klinik(v_clinic.id, v_today, v_today + 60) j where j.dokter_id = u.id and j.jam is not null),
      'penuh', (select coalesce(jsonb_agg(to_char(p.tanggal, 'YYYY-MM-DD')), '[]'::jsonb)
                  from (select j.tanggal, count(*) n from private.jadwal_terisi_klinik(v_clinic.id, v_today, v_today + 60) j
                         where j.dokter_id = u.id group by j.tanggal) p
                 where p.n >= (select max(coalesce(s.kapasitas_pasien_per_hari, 100000)) from public.doctor_schedules s
                                where s.dokter_id = u.id and s.clinic_id = v_clinic.id and coalesce(s.is_active, true)
                                  and s.hari = extract(dow from p.tanggal)::int))
    ) as d
    from public.users u
    where u.clinic_id = v_clinic.id and u.role = 'dokter' and u.status in ('invited', 'active')
  ) x
  where jsonb_array_length(d->'schedules') > 0;
  return jsonb_build_object(
    'ok', true,
    'clinic', jsonb_build_object(
      'name', coalesce(v_name, v_clinic.name),
      'phone', (select value from public.clinic_settings where clinic_id = v_clinic.id and key = 'clinic_phone'),
      'address', coalesce((select nullif(value, '') from public.clinic_settings where clinic_id = v_clinic.id and key = 'clinic_address'), v_clinic.address),
      'city', v_clinic.city),
    'doctors', v_doctors,
    'today', (now() at time zone 'Asia/Jakarta')::date);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.submit_booking_request(p_slug text, p_dokter_id uuid, p_date date, p_time text, p_name text, p_phone text, p_complaint text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_clinic uuid;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_time time;
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_hash text;
  v_sched record;
  v_ref text;
begin
  select c.id into v_clinic from public.clinics c
  where c.slug = lower(trim(p_slug)) and c.status in ('trial', 'active');
  if v_clinic is null or not exists (select 1 from public.clinic_settings
       where clinic_id = v_clinic and key = 'online_booking_enabled' and value = 'true') then
    raise exception 'Booking online tidak tersedia untuk klinik ini' using errcode = 'no_data_found';
  end if;
  if length(trim(coalesce(p_name, ''))) not between 2 and 100 then
    raise exception 'Nama wajib diisi (2–100 karakter)' using errcode = 'check_violation';
  end if;
  if v_phone !~ '^(0|62)8[0-9]{7,12}$' then
    raise exception 'Nomor WhatsApp tidak valid' using errcode = 'check_violation';
  end if;
  if length(coalesce(p_complaint, '')) > 500 then
    raise exception 'Keluhan maksimal 500 karakter' using errcode = 'check_violation';
  end if;
  if p_date is null or p_date < v_today or p_date > v_today + 60 then
    raise exception 'Tanggal harus antara hari ini dan 60 hari ke depan' using errcode = 'check_violation';
  end if;
  begin
    v_time := p_time::time;
  exception when others then
    raise exception 'Jam tidak valid' using errcode = 'check_violation';
  end;
  if p_date = v_today and v_time <= (now() at time zone 'Asia/Jakarta')::time then
    raise exception 'Jam sudah lewat' using errcode = 'check_violation';
  end if;
  select s.* into v_sched
  from public.doctor_schedules s
  join public.users u on u.id = s.dokter_id
  where s.dokter_id = p_dokter_id and s.clinic_id = v_clinic and coalesce(s.is_active, true)
    and u.role = 'dokter' and u.status in ('invited', 'active')
    and s.hari = extract(dow from p_date)::int
    and v_time >= s.jam_mulai and v_time < s.jam_selesai
  limit 1;
  if not found then
    raise exception 'Dokter tidak praktik pada tanggal & jam tersebut' using errcode = 'check_violation';
  end if;
  -- Dua orang yang memesan jam sama pada saat bersamaan: yang kedua menunggu lalu ditolak.
  perform pg_advisory_xact_lock(hashtextextended(p_dokter_id::text || ':' || p_date::text, 0));
  if exists (select 1 from private.jadwal_terisi_klinik(v_clinic, p_date, p_date) j
              where j.dokter_id = p_dokter_id and j.jam is not null
                and private.slot_sama(j.jam, v_time, v_sched.jam_mulai, v_sched.jam_selesai, v_sched.kapasitas_pasien_per_hari)) then
    raise exception 'Jam tersebut baru saja terisi. Silakan pilih jam lain.' using errcode = 'check_violation';
  end if;
  -- Kunjungan yang dibatalkan tidak lagi menghabiskan kuota.
  if v_sched.kapasitas_pasien_per_hari is not null and (
       select count(*) from private.jadwal_terisi_klinik(v_clinic, p_date, p_date) j where j.dokter_id = p_dokter_id
     ) >= v_sched.kapasitas_pasien_per_hari then
    raise exception 'Kuota dokter pada tanggal tersebut sudah penuh' using errcode = 'check_violation';
  end if;
  v_phone := regexp_replace(v_phone, '^62', '0');
  v_hash := encode(extensions.digest(v_clinic::text || ':' || v_phone, 'sha256'), 'hex');
  if (select count(*) from public.booking_requests
      where clinic_id = v_clinic and phone_hash = v_hash and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'Terlalu banyak permintaan dari nomor ini. Hubungi klinik langsung.' using errcode = 'too_many_connections';
  end if;
  if (select count(*) from public.booking_requests
      where clinic_id = v_clinic and created_at > now() - interval '24 hours') >= 150 then
    raise exception 'Booking online sedang penuh. Hubungi klinik langsung.' using errcode = 'too_many_connections';
  end if;
  v_ref := 'BK-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));
  insert into public.booking_requests (clinic_id, dokter_id, requested_date, requested_time,
    patient_name, patient_phone, phone_hash, complaint, reference_code)
  values (v_clinic, p_dokter_id, p_date, v_time,
    private.encrypt_envelope(trim(p_name),v_clinic,false), private.encrypt_envelope(v_phone,v_clinic,false), v_hash,
    private.encrypt_envelope(nullif(trim(coalesce(p_complaint, '')), ''),v_clinic,false), v_ref);
  return jsonb_build_object('ok', true, 'reference', v_ref);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.get_queue_display(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_link  public.queue_display_links%rowtype;
  v_name  text;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_rows  jsonb;
  v_hours jsonb;
begin
  if p_token is null or length(p_token) < 32 or length(p_token) > 64 then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  select l.* into v_link
  from public.queue_display_links l
  where l.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');

  if not found or v_link.revoked_at is not null then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  select coalesce(nullif(trim(s.value), ''), c.name) into v_name
  from public.clinics c
  left join public.clinic_settings s on s.clinic_id = c.id and s.key = 'clinic_name'
  where c.id = v_link.clinic_id and c.status in ('trial', 'active');

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'inactive');
  end if;

  if v_link.last_seen_at is null or v_link.last_seen_at < now() - interval '5 minutes' then
    update public.queue_display_links set last_seen_at = now() where id = v_link.id;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'no',       q.no,
           'kunci',    q.kunci,
           'initials', q.initials,
           'doctor',   q.doctor,
           'time',     q.jam,
           'status',   q.status,
           'kid',      q.kid
         ) order by q.no), '[]'::jsonb)
  into v_rows
  from (
    select a.nomor as no,
           left(md5(v.id::text || v_today::text), 12) as kunci,
           public.queue_initials(private.decrypt_for_clinic(p.nama_lengkap::text,v_link.clinic_id)) as initials,
           u.full_name as doctor,
           to_char(v.jam_kunjungan, 'HH24:MI') as jam,
           case
             when v.status = 'ongoing' then 'ongoing'
             when v.status = 'completed' then 'completed'
             when v.status is null or v.status = 'scheduled' then 'waiting'
             else 'other'
           end as status,
           coalesce(p.tanggal_lahir > (v_today - interval '12 years')::date, false) as kid
    from private.nomor_antrean(v_link.clinic_id, v_today) a
    join public.visits v on v.id = a.visit_id
    left join public.patients p on p.id = v.patient_id
    left join public.users u on u.id = v.dokter_id
  ) q;

  select case when count(*) = 0 then null else jsonb_build_object(
           'open',  to_char(min(ds.jam_mulai), 'HH24:MI'),
           'close', to_char(max(ds.jam_selesai), 'HH24:MI')) end
  into v_hours
  from public.doctor_schedules ds
  where ds.clinic_id = v_link.clinic_id
    and ds.is_active is not false
    and ds.hari = extract(dow from v_today)::smallint;

  return jsonb_build_object('ok', true, 'clinic_name', v_name, 'date', v_today,
                            'hours', v_hours, 'visits', v_rows);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.queue_today()
 RETURNS TABLE(nomor integer, jam time without time zone, dokter text, status text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
begin
  if public.get_user_clinic_id() is null or public.get_user_role() not in ('admin', 'dokter', 'resepsionis') then
    raise exception 'Akses ditolak' using errcode = '42501';
  end if;
  return query
    select a.nomor, v.jam_kunjungan,
           nullif(btrim(concat_ws(' ', u.gelar_depan, u.full_name)), ''), v.status::text
      from private.nomor_antrean(public.get_user_clinic_id(), (now() at time zone 'Asia/Jakarta')::date) a
      join public.visits v on v.id = a.visit_id
      left join public.users u on u.id = v.dokter_id
     order by a.nomor;
end;
$function$
;
