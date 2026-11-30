-- =============================================================================
-- KV2 · Tahap 1: Struktur Penggajian v2, Dokter Penanggung Jawab Medis, & Atribusi Recall
-- -----------------------------------------------------------------------------
-- 1. public.users.is_medical_director + indeks unik parsial (maks 1 per klinik)
--    + validasi hanya peran 'dokter' + RPC admin set_penanggung_jawab_medis.
-- 2. Perluasan public.staff_compensation_profiles:
--    fee_basis ('cash_collected' | 'production'),
--    discount_policy ('shared_net' | 'clinic_absorbs'),
--    nominal_per_recall_idr, serta default_fee_type ditambah 'nominal_per_recall'.
-- 3. Tabel public.staff_fee_tiers (tier fee progresif berjenjang) + RLS + audit tenant.
-- 4. Tabel public.clinic_bonus_rules (bonus target omzet/laba/tim/recall) + RLS + audit tenant.
-- 5. Atribusi recall otomatis (non-breaking terhadap recall_sop & recall_wa):
--    * recall_jadwal.ditangani_oleh & ditangani_at (hanya diisi saat resepsionis
--      menindaklanjuti/membukingkan; tidak pernah di-reset oleh WA bot / cron).
--    * visits.recall_handled_by, recall_jadwal_id, recall_contact_id + indeks unik parsial.
--    * Trigger BEFORE INSERT OR UPDATE pada visits saat status = 'completed':
--      prioritas 1 recall_jadwal (ditangani resepsionis), prioritas 2 recall_contacts
--      30 hari terakhir (dihubungi resepsionis) yang belum diklaim.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Dokter Penanggung Jawab Medis (is_medical_director)
-- ---------------------------------------------------------------------------
alter table public.users
  add column if not exists is_medical_director boolean not null default false;

alter table public.users drop constraint if exists users_medical_director_hanya_dokter;
alter table public.users add constraint users_medical_director_hanya_dokter
  check (not is_medical_director or role = 'dokter');

create unique index if not exists users_satu_medical_director_per_klinik
  on public.users (clinic_id)
  where is_medical_director = true;

create or replace function public.set_penanggung_jawab_medis(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid        uuid := public.get_user_clinic_id();
  v_prev_id  uuid;
  v_target   record;
begin
  if cid is null or public.get_user_role() is distinct from 'admin' then
    raise exception 'Hanya admin yang dapat menetapkan dokter penanggung jawab medis' using errcode = '42501';
  end if;

  select id into v_prev_id
  from public.users
  where clinic_id = cid and is_medical_director = true
  limit 1;

  if p_user_id is not null then
    select id, full_name, role, status
    into v_target
    from public.users
    where id = p_user_id and clinic_id = cid;

    if not found then
      raise exception 'Pengguna tidak ditemukan di klinik ini' using errcode = '22023';
    end if;

    if v_target.role is distinct from 'dokter' then
      raise exception 'Penanggung jawab medis harus memiliki peran dokter' using errcode = '22023';
    end if;

    if coalesce(v_target.status, 'active') <> 'active' then
      raise exception 'Dokter yang dipilih tidak berstatus aktif' using errcode = '22023';
    end if;
  end if;

  update public.users
  set is_medical_director = false
  where clinic_id = cid and is_medical_director = true
    and (p_user_id is null or id <> p_user_id);

  if p_user_id is not null then
    update public.users
    set is_medical_director = true
    where id = p_user_id and clinic_id = cid;
  end if;

  insert into public.audit_logs (
    user_id, user_role, clinic_id, module, action, previous_value, new_value, risk_level
  ) values (
    auth.uid(),
    'admin',
    cid,
    'CLINIC',
    'SET_MEDICAL_DIRECTOR',
    jsonb_build_object('medical_director_id', v_prev_id),
    jsonb_build_object('medical_director_id', p_user_id, 'full_name', case when p_user_id is not null then v_target.full_name end),
    'HIGH'
  );

  return jsonb_build_object(
    'clinic_id', cid,
    'previous_user_id', v_prev_id,
    'medical_director_id', p_user_id,
    'full_name', case when p_user_id is not null then v_target.full_name end
  );
end;
$$;

revoke all on function public.set_penanggung_jawab_medis(uuid) from public, anon;
grant execute on function public.set_penanggung_jawab_medis(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Perluasan Profil Kompensasi Staf (staff_compensation_profiles)
-- ---------------------------------------------------------------------------
alter table public.staff_compensation_profiles
  add column if not exists fee_basis text not null default 'cash_collected',
  add column if not exists discount_policy text not null default 'shared_net',
  add column if not exists nominal_per_recall_idr numeric(12,2) not null default 0;

alter table public.staff_compensation_profiles drop constraint if exists scp_fee_basis_check;
alter table public.staff_compensation_profiles add constraint scp_fee_basis_check
  check (fee_basis in ('cash_collected', 'production'));

alter table public.staff_compensation_profiles drop constraint if exists scp_discount_policy_check;
alter table public.staff_compensation_profiles add constraint scp_discount_policy_check
  check (discount_policy in ('shared_net', 'clinic_absorbs'));

alter table public.staff_compensation_profiles drop constraint if exists scp_nominal_per_recall_check;
alter table public.staff_compensation_profiles add constraint scp_nominal_per_recall_check
  check (nominal_per_recall_idr >= 0);

alter table public.staff_compensation_profiles drop constraint if exists staff_compensation_profiles_default_fee_type_check;
alter table public.staff_compensation_profiles add constraint staff_compensation_profiles_default_fee_type_check
  check (default_fee_type in ('persen_net', 'nominal_per_tindakan', 'nominal_per_pasien', 'nominal_per_recall'));

-- ---------------------------------------------------------------------------
-- 3. Tabel Tier Fee Progresif (staff_fee_tiers)
-- ---------------------------------------------------------------------------
create table if not exists public.staff_fee_tiers (
  id               uuid primary key default gen_random_uuid(),
  clinic_id        uuid not null default public.get_user_clinic_id() references public.clinics (id) on delete cascade,
  staff_profile_id uuid not null references public.staff_compensation_profiles (id) on delete cascade,
  min_basis_idr    numeric(14,2) not null default 0 check (min_basis_idr >= 0),
  max_basis_idr    numeric(14,2) check (max_basis_idr is null or max_basis_idr > min_basis_idr),
  fee_percent      numeric(5,2) not null check (fee_percent >= 0 and fee_percent <= 100),
  tier_order       int not null check (tier_order >= 1),
  created_at       timestamptz not null default now(),
  unique (staff_profile_id, tier_order)
);

create index if not exists sft_clinic_profile_order
  on public.staff_fee_tiers (clinic_id, staff_profile_id, tier_order);

-- Cegah interval braket tier yang saling tumpang tindih pada profil staf yang sama
create or replace function public.validasi_tier_tidak_tumpang_tindih()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.staff_fee_tiers t
    where t.staff_profile_id = new.staff_profile_id
      and t.id is distinct from new.id
      and (new.max_basis_idr is null or t.min_basis_idr < new.max_basis_idr)
      and (t.max_basis_idr is null or t.max_basis_idr > new.min_basis_idr)
  ) then
    raise exception 'Rentang nominal tier (Rp % - %) bertumpuk dengan tier lain pada profil staf ini',
      new.min_basis_idr, coalesce(new.max_basis_idr::text, 'tak terbatas')
      using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function public.validasi_tier_tidak_tumpang_tindih() from public, anon, authenticated;

drop trigger if exists sft_cek_tidak_tumpang_tindih on public.staff_fee_tiers;
create trigger sft_cek_tidak_tumpang_tindih
  after insert or update on public.staff_fee_tiers
  for each row execute function public.validasi_tier_tidak_tumpang_tindih();

-- ---------------------------------------------------------------------------
-- 4. Tabel Aturan Bonus Klinik (clinic_bonus_rules)
-- ---------------------------------------------------------------------------
create table if not exists public.clinic_bonus_rules (
  id                  uuid primary key default gen_random_uuid(),
  clinic_id           uuid not null default public.get_user_clinic_id() references public.clinics (id) on delete cascade,
  staff_profile_id    uuid references public.staff_compensation_profiles (id) on delete cascade,
  rule_type           text not null check (rule_type in (
                        'revenue_target_pct',
                        'profit_share_pct',
                        'team_target_flat',
                        'recall_arrival_flat'
                      )),
  target_idr          numeric(14,2) not null default 0 check (target_idr >= 0),
  bonus_value         numeric(14,2) not null default 0 check (bonus_value >= 0),
  require_payment     boolean not null default true,
  eligible_categories text[],
  split_method        text not null default 'equal' check (split_method in ('equal', 'weighted')),
  is_active           boolean not null default true,
  notes               text check (notes is null or length(notes) <= 1000),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint cbr_persen_wajar check (
    rule_type not in ('revenue_target_pct', 'profit_share_pct') or bonus_value <= 100
  )
);

create index if not exists cbr_clinic_active
  on public.clinic_bonus_rules (clinic_id, rule_type)
  where is_active = true;

drop trigger if exists cbr_diperbarui on public.clinic_bonus_rules;
create trigger cbr_diperbarui
  before update on public.clinic_bonus_rules
  for each row execute function public.staf_diperbarui();

-- Audit relasi lintas klinik pada tabel baru KV2
do $$
declare t text;
begin
  foreach t in array array['staff_fee_tiers', 'clinic_bonus_rules'] loop
    execute format('drop trigger if exists zz_audit_tenant_relations on public.%I', t);
    execute format('create trigger zz_audit_tenant_relations before insert or update on public.%I for each row execute function public.audit_tenant_relations()', t);
  end loop;
end $$;

-- Hak akses & RLS untuk staff_fee_tiers & clinic_bonus_rules
alter table public.staff_fee_tiers    enable row level security;
alter table public.clinic_bonus_rules enable row level security;

revoke all on public.staff_fee_tiers, public.clinic_bonus_rules from anon, authenticated;
grant all on public.staff_fee_tiers, public.clinic_bonus_rules to service_role;

grant select, insert, update, delete on public.staff_fee_tiers, public.clinic_bonus_rules to authenticated;

drop policy if exists sft_admin on public.staff_fee_tiers;
create policy sft_admin on public.staff_fee_tiers
  for all to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = 'admin')
  with check (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = 'admin');

drop policy if exists sft_sendiri on public.staff_fee_tiers;
create policy sft_sendiri on public.staff_fee_tiers
  for select to authenticated
  using (
    clinic_id = (select public.get_user_clinic_id())
    and exists (
      select 1 from public.staff_compensation_profiles sp
      where sp.id = staff_profile_id and sp.user_id = (select auth.uid())
    )
  );

drop policy if exists cbr_admin on public.clinic_bonus_rules;
create policy cbr_admin on public.clinic_bonus_rules
  for all to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = 'admin')
  with check (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = 'admin');

-- ---------------------------------------------------------------------------
-- 5. Atribusi Recall Otomatis (recall_jadwal & visits)
-- ---------------------------------------------------------------------------
alter table public.visits
  add column if not exists recall_handled_by uuid references public.users (id) on delete set null,
  add column if not exists recall_contact_id uuid references public.recall_contacts (id) on delete set null;

create unique index if not exists visits_recall_contact_unik
  on public.visits (recall_contact_id)
  where recall_contact_id is not null;

create index if not exists visits_recall_handled_idx
  on public.visits (clinic_id, recall_handled_by)
  where recall_handled_by is not null;

-- Bagian yang bergantung pada public.recall_jadwal dilindungi guard to_regclass
-- agar baseline uji smoke sintetis (yang melewati 20261128090000_recall_sop.sql) tetap lulus.
do $$
begin
  if to_regclass('public.recall_jadwal') is null then
    return;
  end if;

  alter table public.recall_jadwal
    add column if not exists ditangani_oleh uuid references public.users (id) on delete set null,
    add column if not exists ditangani_at   timestamptz;

  alter table public.visits
    add column if not exists recall_jadwal_id uuid references public.recall_jadwal (id) on delete set null;

  create unique index if not exists visits_recall_jadwal_unik
    on public.visits (recall_jadwal_id)
    where recall_jadwal_id is not null;
end $$;

-- Perbarui recall_ubah_status agar mengisi ditangani_oleh / ditangani_at bila resepsionis menindaklanjuti.
-- Nilai ditangani_oleh tidak pernah di-reset oleh WA bot (recall_wa_jawab) maupun cron (recall_harian).
do $$
begin
  if to_regclass('public.recall_jadwal') is null then
    return;
  end if;

  execute $fn$
  create or replace function public.recall_ubah_status(p_id uuid, p_status text, p_catatan text default null)
  returns public.recall_jadwal
  language plpgsql
  security definer
  set search_path = ''
  as $body$
  declare
    v_clinic  uuid := public.get_user_clinic_id();
    v_role    text := public.get_user_role();
    v_hasil   public.recall_jadwal;
    v_catatan text := nullif(left(btrim(coalesce(p_catatan, '')), 500), '');
    v_catat_penangan boolean := (
      v_role = 'resepsionis'
      and auth.uid() is not null
      and p_status in ('diingatkan', 'dikonfirmasi', 'minta_ganti', 'dibooking')
    );
  begin
    if v_role not in ('admin', 'dokter', 'resepsionis') or v_clinic is null then
      raise exception 'Tidak diizinkan' using errcode = 'insufficient_privilege';
    end if;
    if p_status not in ('menunggu', 'diingatkan', 'dikonfirmasi', 'minta_ganti', 'dibooking', 'selesai', 'tidak_jadi') then
      raise exception 'Status recall tidak dikenal' using errcode = '22023';
    end if;
    if p_status = 'tidak_jadi' and (v_catatan is null or char_length(v_catatan) < 3) then
      raise exception 'Tuliskan alasan recall tidak jadi' using errcode = '22023';
    end if;

    update public.recall_jadwal set
      status             = p_status,
      catatan            = coalesce(v_catatan, case when p_status = status then catatan end),
      status_diubah_oleh = auth.uid(),
      status_diubah_at   = now(),
      ditangani_oleh     = case when v_catat_penangan then auth.uid() else ditangani_oleh end,
      ditangani_at       = case when v_catat_penangan then now() else ditangani_at end,
      updated_at         = now()
    where id = p_id and clinic_id = v_clinic and keputusan = 'perlu'
    returning * into v_hasil;
    if not found then
      raise exception 'Recall tidak ditemukan' using errcode = 'P0002';
    end if;
    return v_hasil;
  end;
  $body$;
  $fn$;

  revoke all on function public.recall_ubah_status(uuid, text, text) from public, anon;
  grant execute on function public.recall_ubah_status(uuid, text, text) to authenticated;
end $$;

-- Perbarui recall_ikuti_kunjungan agar saat resepsionis menjadwalkan kunjungan ('scheduled'),
-- ditangani_oleh terisi (jika belum ada penangan sebelumnya) tanpa pernah mereset ditangani_oleh.
create or replace function public.recall_ikuti_kunjungan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_resep uuid;
begin
  if new.patient_id is null then
    return new;
  end if;

  -- Kunjungan asal recall dihapus → recall ditutup.
  if tg_op = 'UPDATE' and new.deleted_at is not null and old.deleted_at is null then
    update public.recall_jadwal set
      status = 'tidak_jadi', catatan = 'Kunjungan asal dihapus', updated_at = now(), status_diubah_at = now()
    where visit_id = new.id and keputusan = 'perlu'
      and status in ('menunggu', 'diingatkan', 'dikonfirmasi', 'minta_ganti', 'dibooking', 'terlewat');
  end if;

  -- Pasien datang (kunjungan selesai) → recall lama yang jatuh temponya <= 14 hari lagi dianggap terpenuhi.
  if new.status = 'completed' and new.deleted_at is null
     and (tg_op = 'INSERT' or old.status is distinct from new.status or old.tanggal_kunjungan is distinct from new.tanggal_kunjungan) then
    update public.recall_jadwal r set
      status = 'selesai', ditutup_oleh_visit_id = new.id, updated_at = now(), status_diubah_at = now()
    from public.visits asal
    where asal.id = r.visit_id
      and r.patient_id = new.patient_id and r.clinic_id = new.clinic_id and r.visit_id <> new.id
      and r.keputusan = 'perlu' and r.status in ('menunggu', 'diingatkan', 'dikonfirmasi', 'minta_ganti', 'dibooking', 'terlewat')
      and new.tanggal_kunjungan > asal.tanggal_kunjungan
      and new.tanggal_kunjungan >= r.tanggal_target - 14;
  end if;

  -- Jadwal kunjungan dibuat → recall terbuka di sekitar tanggal target menjadi "dibooking".
  -- Bila yang menjadwalkan adalah resepsionis klinik ini, catat ditangani_oleh (jika belum terisi).
  if new.status = 'scheduled' and new.deleted_at is null
     and (tg_op = 'INSERT' or old.status is distinct from new.status or old.tanggal_kunjungan is distinct from new.tanggal_kunjungan) then
    if auth.uid() is not null then
      select u.id into v_resep
      from public.users u
      where u.id = auth.uid() and u.clinic_id = new.clinic_id and u.role = 'resepsionis';
    end if;

    update public.recall_jadwal r set
      status           = 'dibooking',
      ditangani_oleh   = coalesce(r.ditangani_oleh, v_resep),
      ditangani_at     = case when r.ditangani_oleh is null and v_resep is not null then now() else r.ditangani_at end,
      updated_at       = now(),
      status_diubah_at = now()
    from public.visits asal
    where asal.id = r.visit_id
      and r.patient_id = new.patient_id and r.clinic_id = new.clinic_id and r.visit_id <> new.id
      and r.keputusan = 'perlu' and r.status in ('menunggu', 'diingatkan', 'dikonfirmasi', 'minta_ganti', 'terlewat')
      and new.tanggal_kunjungan > asal.tanggal_kunjungan
      and new.tanggal_kunjungan >= r.tanggal_target - 14;
  end if;

  -- Jadwal dibatalkan/dihapus → recall "dibooking" kembali "menunggu" bila tidak ada jadwal pengganti.
  if tg_op = 'UPDATE' and old.status = 'scheduled'
     and (new.status = 'cancelled' or (new.deleted_at is not null and old.deleted_at is null)) then
    update public.recall_jadwal r set status = 'menunggu', updated_at = now(), status_diubah_at = now()
    where r.patient_id = new.patient_id and r.clinic_id = new.clinic_id
      and r.keputusan = 'perlu' and r.status = 'dibooking'
      and not exists (
        select 1 from public.visits f
        where f.patient_id = new.patient_id and f.clinic_id = new.clinic_id and f.id <> new.id
          and f.deleted_at is null and f.status = 'scheduled' and f.tanggal_kunjungan >= r.tanggal_target - 14
      );
  end if;
  return new;
end;
$$;
revoke all on function public.recall_ikuti_kunjungan() from public, anon, authenticated;

-- Trigger BEFORE INSERT OR UPDATE pada visits: atribusi recall otomatis saat kunjungan selesai.
-- Prioritas 1: recall_jadwal terbuka yang ditangani resepsionis (ditangani_oleh).
-- Prioritas 2: recall_contacts 30 hari terakhir oleh resepsionis yang belum diklaim kunjungan lain.
-- Hanya staf berperan 'resepsionis' yang berhak menerima atribusi (bot/cron/dokter/admin tidak).
create or replace function public.visits_atribusi_recall()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_jadwal_id  uuid;
  v_contact_id uuid;
  v_handler    uuid;
begin
  if new.patient_id is null or new.status <> 'completed' or new.deleted_at is not null then
    return new;
  end if;

  -- Jangan menimpa atribusi yang sudah ada.
  if new.recall_handled_by is not null or new.recall_jadwal_id is not null or new.recall_contact_id is not null then
    return new;
  end if;

  -- Hanya jalankan saat kunjungan baru langsung 'completed' atau transisi ke 'completed'.
  if tg_op = 'UPDATE' and old.status = 'completed' and old.deleted_at is null then
    return new;
  end if;

  -- Prioritas 1: recall_jadwal terbuka yang ditangani resepsionis klinik ini.
  select r.id, r.ditangani_oleh
  into v_jadwal_id, v_handler
  from public.recall_jadwal r
  join public.visits asal on asal.id = r.visit_id
  join public.users u on u.id = r.ditangani_oleh
  where r.clinic_id = new.clinic_id
    and r.patient_id = new.patient_id
    and r.visit_id <> new.id
    and r.keputusan = 'perlu'
    and r.status in ('menunggu', 'diingatkan', 'dikonfirmasi', 'minta_ganti', 'dibooking', 'terlewat')
    and new.tanggal_kunjungan > asal.tanggal_kunjungan
    and new.tanggal_kunjungan >= r.tanggal_target - 14
    and u.clinic_id = new.clinic_id
    and u.role = 'resepsionis'
    and not exists (
      select 1 from public.visits v2
      where v2.recall_jadwal_id = r.id and v2.id <> new.id
    )
  order by r.tanggal_target asc, r.ditangani_at desc nulls last
  limit 1;

  if v_jadwal_id is not null and v_handler is not null then
    new.recall_jadwal_id  := v_jadwal_id;
    new.recall_handled_by := v_handler;
    return new;
  end if;

  -- Prioritas 2: recall_contacts 30 hari terakhir oleh resepsionis yang belum diklaim.
  select rc.id, rc.contacted_by
  into v_contact_id, v_handler
  from public.recall_contacts rc
  join public.users u on u.id = rc.contacted_by
  where rc.clinic_id = new.clinic_id
    and rc.patient_id = new.patient_id
    and u.clinic_id = new.clinic_id
    and u.role = 'resepsionis'
    and (rc.created_at at time zone 'Asia/Jakarta')::date >= new.tanggal_kunjungan - 30
    and (rc.created_at at time zone 'Asia/Jakarta')::date <= new.tanggal_kunjungan
    and not exists (
      select 1 from public.visits v2
      where v2.recall_contact_id = rc.id and v2.id <> new.id
    )
  order by rc.created_at desc
  limit 1;

  if v_contact_id is not null and v_handler is not null then
    new.recall_contact_id := v_contact_id;
    new.recall_handled_by := v_handler;
  end if;

  return new;
end;
$$;
revoke all on function public.visits_atribusi_recall() from public, anon, authenticated;

do $$
begin
  if to_regclass('public.recall_jadwal') is null then
    return;
  end if;

  drop trigger if exists trg_visits_atribusi_recall on public.visits;
  create trigger trg_visits_atribusi_recall
    before insert or update of status, tanggal_kunjungan, deleted_at on public.visits
    for each row execute function public.visits_atribusi_recall();
end $$;
