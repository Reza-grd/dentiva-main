-- =============================================================================
-- K5 · Fase 4: Penggajian & pembagian fee staf (dokter, perawat/asisten, resepsionis)
-- -----------------------------------------------------------------------------
-- Keputusan pemilik:
--   * Fee hanya dari pembayaran berstatus LUNAS ('paid') pada periode (tanggal_pembayaran WIB).
--   * Diskon invoice dipotong PROPORSIONAL ke tiap baris sebelum fee dihitung:
--       harga_jual_net = subtotal − diskon × subtotal / (total_bayar + diskon).
--   * Pengeluaran gaji dicatat dengan kategori yang sudah ada: 'Gaji'.
-- Rumus basis fee (modal_deduction_mode):
--   bahan_dan_lab           = max(0, net − bahan − lab)
--   bahan_lab_dan_overhead  = max(0, net − bahan − lab − overhead)
--   bruto                   = max(0, net)
--   bahan & overhead dari treatment_cost_snapshot; lab = total lab_cost_idr order lab (≠ batal)
--   pada kunjungan itu, dibagi proporsional subtotal baris.
-- Penerima fee per kunjungan: dokter (visits.dokter_id → profil user), asisten
-- (visits.asisten_staff_id), kasir (payments.processed_by → profil user).
-- Prioritas aturan: override treatment_id → override kategori tindakan → default profil.
-- 'nominal_per_pasien' (default profil) dibayar sekali per kunjungan lunas.
-- Batasan yang diketahui: uang cicilan paket (Fase 2, lewat biaya_tambahan) tidak
-- menghasilkan fee otomatis; gunakan bonus manual bila klinik memberi fee paket.
--
-- Admin menghitung lewat RPC SECURITY DEFINER tanpa membaca visits/patients. Hasil
-- (payroll_fee_details) tidak memuat nama/NIK/diagnosis pasien. Staf hanya melihat slip
-- miliknya sendiri setelah periode disetujui.
-- =============================================================================

alter table public.expenses drop constraint if exists expenses_sumber_check;
alter table public.expenses add constraint expenses_sumber_check
  check (sumber in ('manual', 'ai_nota', 'ai_agen', 'lab_gigi', 'penggajian'));

-- 1. Profil kompensasi ---------------------------------------------------------------
create table if not exists public.staff_compensation_profiles (
  id                        uuid primary key default gen_random_uuid(),
  clinic_id                 uuid not null references public.clinics (id) on delete cascade,
  user_id                   uuid references public.users (id) on delete set null,
  full_name                 text not null check (length(trim(full_name)) between 2 and 120),
  staff_category            text not null check (staff_category in ('dokter', 'perawat', 'resepsionis', 'manajer', 'lainnya')),
  compensation_scheme       text not null default 'gaji_saja' check (compensation_scheme in ('gaji_saja', 'fee_saja', 'fee_plus_gaji')),
  base_salary_idr           numeric(12,2) not null default 0 check (base_salary_idr >= 0),
  fixed_allowance_idr       numeric(12,2) not null default 0 check (fixed_allowance_idr >= 0),
  modal_deduction_mode      text not null default 'bahan_dan_lab' check (modal_deduction_mode in ('bahan_dan_lab', 'bahan_lab_dan_overhead', 'bruto')),
  default_fee_type          text not null default 'persen_net' check (default_fee_type in ('persen_net', 'nominal_per_tindakan', 'nominal_per_pasien')),
  default_fee_value         numeric(12,2) not null default 0 check (default_fee_value >= 0),
  min_revenue_threshold_idr numeric(12,2) not null default 0 check (min_revenue_threshold_idr >= 0),
  is_active                 boolean not null default true,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  constraint scp_persen_wajar check (default_fee_type <> 'persen_net' or default_fee_value <= 100)
);
create unique index if not exists scp_user_unik on public.staff_compensation_profiles (clinic_id, user_id) where user_id is not null;

-- 2. Override fee per tindakan / kategori -----------------------------------------
create table if not exists public.staff_treatment_fee_rules (
  id                   uuid primary key default gen_random_uuid(),
  clinic_id            uuid not null references public.clinics (id) on delete cascade,
  staff_profile_id     uuid not null references public.staff_compensation_profiles (id) on delete cascade,
  treatment_id         uuid references public.treatments (id) on delete cascade,
  treatment_category   text check (treatment_category is null or length(treatment_category) <= 100),
  fee_type             text not null check (fee_type in ('persen_net', 'nominal_per_tindakan')),
  fee_value            numeric(12,2) not null check (fee_value >= 0),
  modal_deduction_mode text check (modal_deduction_mode is null or modal_deduction_mode in ('bahan_dan_lab', 'bahan_lab_dan_overhead', 'bruto')),
  created_at           timestamptz not null default now(),
  constraint stfr_satu_sasaran check ((treatment_id is null) <> (treatment_category is null)),
  constraint stfr_persen_wajar check (fee_type <> 'persen_net' or fee_value <= 100),
  unique (clinic_id, staff_profile_id, treatment_id)
);
create unique index if not exists stfr_kategori_unik on public.staff_treatment_fee_rules (staff_profile_id, lower(treatment_category)) where treatment_id is null;

-- 3. Asisten pendamping kunjungan -------------------------------------------------------
alter table public.visits add column if not exists asisten_staff_id uuid
  references public.staff_compensation_profiles (id) on delete set null;

-- 4. Periode, slip, rincian ------------------------------------------------------------
create table if not exists public.payroll_runs (
  id                    uuid primary key default gen_random_uuid(),
  clinic_id             uuid not null references public.clinics (id) on delete cascade,
  period_month          date not null check (period_month = date_trunc('month', period_month)::date),
  status                text not null default 'draft' check (status in ('draft', 'disetujui', 'dibayar')),
  total_base_salary_idr numeric(14,2) not null default 0,
  total_fee_idr         numeric(14,2) not null default 0,
  total_bonus_idr       numeric(14,2) not null default 0,
  total_deduction_idr   numeric(14,2) not null default 0,
  grand_total_idr       numeric(14,2) not null default 0,
  calculated_at         timestamptz,
  calculated_by         uuid references public.users (id) on delete set null,
  approved_by           uuid references public.users (id) on delete set null,
  approved_at           timestamptz,
  paid_at               timestamptz,
  expense_id            uuid references public.expenses (id) on delete set null,
  notes                 text check (notes is null or length(notes) <= 2000),
  created_at            timestamptz not null default now(),
  unique (clinic_id, period_month)
);

create table if not exists public.payroll_items (
  id                           uuid primary key default gen_random_uuid(),
  clinic_id                    uuid not null references public.clinics (id) on delete cascade,
  payroll_run_id               uuid not null references public.payroll_runs (id) on delete cascade,
  staff_profile_id             uuid not null references public.staff_compensation_profiles (id) on delete restrict,
  staff_name_snapshot          text not null,
  staff_category_snapshot      text not null,
  compensation_scheme_snapshot text not null,
  base_salary_idr              numeric(12,2) not null default 0,
  fixed_allowance_idr          numeric(12,2) not null default 0,
  patient_count                int not null default 0,
  treatment_count              int not null default 0,
  gross_revenue_idr            numeric(14,2) not null default 0,
  total_modal_deducted_idr     numeric(14,2) not null default 0,
  net_fee_basis_idr            numeric(14,2) not null default 0,
  total_fee_idr                numeric(14,2) not null default 0,
  threshold_reached            boolean not null default true,
  manual_bonus_idr             numeric(12,2) not null default 0 check (manual_bonus_idr >= 0),
  manual_deduction_idr         numeric(12,2) not null default 0 check (manual_deduction_idr >= 0),
  net_payout_idr               numeric(14,2) not null default 0,
  notes                        text check (notes is null or length(notes) <= 1000),
  unique (payroll_run_id, staff_profile_id),
  constraint pi_tidak_minus check (net_payout_idr >= 0)
);

create table if not exists public.payroll_fee_details (
  id                  uuid primary key default gen_random_uuid(),
  clinic_id           uuid not null references public.clinics (id) on delete cascade,
  payroll_item_id     uuid not null references public.payroll_items (id) on delete cascade,
  visit_id            uuid references public.visits (id) on delete set null,
  visit_treatment_id  uuid references public.visit_treatments (id) on delete set null,
  visit_date          date not null,
  treatment_name      text not null,
  quantity            int not null default 1,
  harga_jual_net_idr  numeric(14,2) not null default 0,
  biaya_bahan_idr     numeric(14,2) not null default 0,
  biaya_lab_idr       numeric(14,2) not null default 0,
  biaya_overhead_idr  numeric(14,2) not null default 0,
  basis_fee_idr       numeric(14,2) not null default 0,
  modal_mode_applied  text,
  fee_type_applied    text,
  fee_rate_applied    numeric(12,2),
  fee_amount_idr      numeric(14,2) not null default 0
);
create index if not exists pfd_item on public.payroll_fee_details (payroll_item_id);
create index if not exists pi_run on public.payroll_items (payroll_run_id);

-- 5. Mesin hitung (internal) -----------------------------------------------------------
create or replace function public.payroll_rincian(p_clinic uuid, p_period date)
returns table (staff_profile_id uuid, visit_id uuid, visit_treatment_id uuid, visit_date date, treatment_name text, quantity int,
               harga_jual_net_idr numeric, biaya_bahan_idr numeric, biaya_lab_idr numeric, biaya_overhead_idr numeric,
               basis_fee_idr numeric, modal_mode_applied text, fee_type_applied text, fee_rate_applied numeric,
               fee_amount_idr numeric, threshold_reached boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  -- plpgsql (bukan sql) agar tidak divalidasi saat dibuat di baseline uji sintetis.
  return query
  with pay as (
    select distinct on (p.visit_id) p.visit_id, p.processed_by, coalesce(p.diskon, 0) diskon,
           p.total_bayar + coalesce(p.diskon, 0) gross, (p.tanggal_pembayaran at time zone 'Asia/Jakarta')::date tgl
    from public.payments p
    where p.clinic_id = p_clinic and p.status_pembayaran = 'paid' and p.visit_id is not null
      and (p.tanggal_pembayaran at time zone 'Asia/Jakarta')::date >= p_period
      and (p.tanggal_pembayaran at time zone 'Asia/Jakarta')::date < (p_period + interval '1 month')::date
    order by p.visit_id, p.tanggal_pembayaran desc
  ),
  kunj as (
    select pay.*, v.dokter_id, v.asisten_staff_id
    from pay join public.visits v on v.id = pay.visit_id and v.clinic_id = p_clinic and v.deleted_at is null
  ),
  -- Penugasan staf per kunjungan (dokter, asisten, kasir); satu profil sekali per kunjungan.
  tugas as (
    select distinct k.visit_id, sp.id profile_id
    from kunj k
    join public.staff_compensation_profiles sp
      on sp.clinic_id = p_clinic and sp.is_active and sp.compensation_scheme <> 'gaji_saja'
     and (sp.user_id = k.dokter_id or sp.id = k.asisten_staff_id or sp.user_id = k.processed_by)
  ),
  baris as (
    select vt.id vtid, vt.visit_id, coalesce(vt.quantity, 1) qty, k.tgl,
           t.id tid, coalesce(t.nama_treatment, 'Tindakan')::text nama, t.kategori::text kategori,
           round(vt.subtotal - case when k.gross > 0 then k.diskon * vt.subtotal / k.gross else 0 end, 2) net,
           coalesce(s.total_biaya_bahan, 0) bahan, coalesce(s.overhead_allocated, 0) overhead,
           round(coalesce(lab.total, 0) * vt.subtotal / nullif(sum(vt.subtotal) over (partition by vt.visit_id), 0), 2) lab
    from kunj k
    join public.visit_treatments vt on vt.visit_id = k.visit_id
    left join public.treatments t on t.id = vt.treatment_id
    left join public.treatment_cost_snapshot s on s.visit_treatment_id = vt.id
    left join lateral (select sum(o.lab_cost_idr) total from public.dental_lab_orders o
                       where o.visit_id = vt.visit_id and o.status <> 'batal') lab on true
  ),
  per_baris as (
    select tg.profile_id, b.*, sp.default_fee_type, sp.default_fee_value, sp.modal_deduction_mode prof_mode,
           r.fee_type r_type, r.fee_value r_value, r.modal_deduction_mode r_mode
    from tugas tg
    join baris b on b.visit_id = tg.visit_id
    join public.staff_compensation_profiles sp on sp.id = tg.profile_id
    left join lateral (
      select x.fee_type, x.fee_value, x.modal_deduction_mode from public.staff_treatment_fee_rules x
      where x.staff_profile_id = tg.profile_id
        and (x.treatment_id = b.tid or (x.treatment_id is null and lower(x.treatment_category) = lower(b.kategori)))
      order by (x.treatment_id is not null) desc limit 1) r on true
  ),
  hitung as (
    select pb.profile_id, pb.visit_id, pb.vtid, pb.tgl, pb.nama, pb.qty, pb.net, pb.bahan, pb.lab, pb.overhead,
           m.mode, f.tipe, f.nilai,
           greatest(0, pb.net - case m.mode when 'bruto' then 0
                                            when 'bahan_dan_lab' then pb.bahan + pb.lab
                                            else pb.bahan + pb.lab + pb.overhead end) basis
    from per_baris pb
    cross join lateral (select coalesce(pb.r_mode, pb.prof_mode) mode) m
    cross join lateral (select coalesce(pb.r_type, nullif(pb.default_fee_type, 'nominal_per_pasien')) tipe,
                               case when pb.r_type is not null then pb.r_value
                                    when pb.default_fee_type <> 'nominal_per_pasien' then pb.default_fee_value end nilai) f
  ),
  semua as (
    select h.profile_id, h.visit_id, h.vtid, h.tgl, h.nama, h.qty, h.net, h.bahan, h.lab, h.overhead, h.basis, h.mode, h.tipe, h.nilai,
           case h.tipe when 'persen_net' then round(h.basis * h.nilai / 100, 0)
                       when 'nominal_per_tindakan' then h.nilai * h.qty
                       else 0 end fee
    from hitung h
    union all
    -- Fee per pasien: sekali per kunjungan lunas.
    select tg.profile_id, k.visit_id, null, k.tgl, 'Per pasien', 1, 0, 0, 0, 0, 0, null, 'nominal_per_pasien', sp.default_fee_value, sp.default_fee_value
    from tugas tg
    join kunj k on k.visit_id = tg.visit_id
    join public.staff_compensation_profiles sp on sp.id = tg.profile_id
    where sp.default_fee_type = 'nominal_per_pasien' and sp.default_fee_value > 0
  ),
  ambang as (
    select s.*, sp.min_revenue_threshold_idr = 0 or sum(s.net) over (partition by s.profile_id) >= sp.min_revenue_threshold_idr capai
    from semua s join public.staff_compensation_profiles sp on sp.id = s.profile_id
  )
  select a.profile_id, a.visit_id, a.vtid, a.tgl, a.nama, a.qty, a.net, a.bahan, a.lab, a.overhead, a.basis, a.mode, a.tipe, a.nilai,
         case when a.capai then a.fee else 0 end, a.capai
  from ambang a;
end;
$$;

-- 6. Pemicu ------------------------------------------------------------------------
create or replace function public.payroll_item_hitung()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_status text;
begin
  select status into v_status from public.payroll_runs where id = coalesce(new.payroll_run_id, old.payroll_run_id);
  if tg_op = 'DELETE' and v_status is null then return old; end if; -- cascade dari penghapusan klinik
  if v_status is distinct from 'draft' then
    raise exception 'Periode penggajian sudah disetujui; slip tidak dapat diubah' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  new.net_payout_idr := new.base_salary_idr + new.fixed_allowance_idr + new.total_fee_idr + new.manual_bonus_idr - new.manual_deduction_idr;
  if new.net_payout_idr < 0 then
    raise exception 'Potongan melebihi total gaji & fee (Rp %)', new.base_salary_idr + new.fixed_allowance_idr + new.total_fee_idr + new.manual_bonus_idr
      using errcode = '22023';
  end if;
  return new;
end;
$$;

create or replace function public.payroll_run_total(p_run uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.payroll_runs r set
    total_base_salary_idr = coalesce(x.gaji, 0), total_fee_idr = coalesce(x.fee, 0), total_bonus_idr = coalesce(x.bonus, 0),
    total_deduction_idr = coalesce(x.potong, 0), grand_total_idr = coalesce(x.total, 0)
  from (select sum(base_salary_idr + fixed_allowance_idr) gaji, sum(total_fee_idr) fee, sum(manual_bonus_idr) bonus,
               sum(manual_deduction_idr) potong, sum(net_payout_idr) total
        from public.payroll_items where payroll_run_id = p_run) x
  where r.id = p_run;
$$;

create or replace function public.payroll_item_sesudah()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_trigger_depth() = 1 then perform public.payroll_run_total(new.payroll_run_id); end if;
  return null;
end;
$$;

create or replace function public.payroll_detail_kunci()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_status text;
begin
  select r.status into v_status from public.payroll_items i join public.payroll_runs r on r.id = i.payroll_run_id
   where i.id = coalesce(new.payroll_item_id, old.payroll_item_id);
  if tg_op = 'DELETE' and v_status is null then return old; end if;
  if v_status is distinct from 'draft' then
    raise exception 'Periode penggajian sudah disetujui; rincian tidak dapat diubah' using errcode = '42501';
  end if;
  return coalesce(new, old);
end;
$$;

create or replace function public.payroll_run_kunci()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' and exists (select 1 from public.clinics c where c.id = old.clinic_id) then raise exception 'Periode yang sudah disetujui tidak dapat dihapus' using errcode = '42501'; end if;
    return old;
  end if;
  if old.status <> 'draft' and (new.period_month, new.total_base_salary_idr, new.total_fee_idr, new.total_bonus_idr,
       new.total_deduction_idr, new.grand_total_idr) is distinct from (old.period_month, old.total_base_salary_idr,
       old.total_fee_idr, old.total_bonus_idr, old.total_deduction_idr, old.grand_total_idr) then
    raise exception 'Periode penggajian sudah disetujui; angka terkunci' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.staf_diperbarui()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;

drop trigger if exists payroll_item_hitung on public.payroll_items;
create trigger payroll_item_hitung before insert or update or delete on public.payroll_items
  for each row execute function public.payroll_item_hitung();
drop trigger if exists payroll_item_sesudah on public.payroll_items;
create trigger payroll_item_sesudah after update on public.payroll_items
  for each row execute function public.payroll_item_sesudah();
drop trigger if exists payroll_detail_kunci on public.payroll_fee_details;
create trigger payroll_detail_kunci before insert or update or delete on public.payroll_fee_details
  for each row execute function public.payroll_detail_kunci();
drop trigger if exists payroll_run_kunci on public.payroll_runs;
create trigger payroll_run_kunci before update or delete on public.payroll_runs
  for each row execute function public.payroll_run_kunci();
drop trigger if exists staf_diperbarui on public.staff_compensation_profiles;
create trigger staf_diperbarui before update on public.staff_compensation_profiles
  for each row execute function public.staf_diperbarui();

do $$
declare t text;
begin
  foreach t in array array['staff_compensation_profiles', 'staff_treatment_fee_rules', 'payroll_runs', 'payroll_items', 'payroll_fee_details'] loop
    execute format('drop trigger if exists zz_audit_tenant_relations on public.%I', t);
    execute format('create trigger zz_audit_tenant_relations before insert or update on public.%I for each row execute function public.audit_tenant_relations()', t);
  end loop;
end $$;

-- 7. Hak akses & RLS ---------------------------------------------------------------------
alter table public.staff_compensation_profiles enable row level security;
alter table public.staff_treatment_fee_rules enable row level security;
alter table public.payroll_runs enable row level security;
alter table public.payroll_items enable row level security;
alter table public.payroll_fee_details enable row level security;

revoke all on public.staff_compensation_profiles, public.staff_treatment_fee_rules, public.payroll_runs,
  public.payroll_items, public.payroll_fee_details from anon, authenticated;
grant all on public.staff_compensation_profiles, public.staff_treatment_fee_rules, public.payroll_runs,
  public.payroll_items, public.payroll_fee_details to service_role;

grant select, insert, update, delete on public.staff_compensation_profiles, public.staff_treatment_fee_rules to authenticated;
grant select on public.payroll_runs, public.payroll_items, public.payroll_fee_details to authenticated;
grant update (notes) on public.payroll_runs to authenticated;
grant update (manual_bonus_idr, manual_deduction_idr, notes) on public.payroll_items to authenticated;

-- Admin mengelola profil & aturan; staf melihat profil/aturan miliknya sendiri.
drop policy if exists staf_admin on public.staff_compensation_profiles;
create policy staf_admin on public.staff_compensation_profiles for all to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = 'admin')
  with check (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = 'admin');
drop policy if exists staf_sendiri on public.staff_compensation_profiles;
create policy staf_sendiri on public.staff_compensation_profiles for select to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and user_id = (select auth.uid()));

drop policy if exists aturan_admin on public.staff_treatment_fee_rules;
create policy aturan_admin on public.staff_treatment_fee_rules for all to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = 'admin')
  with check (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = 'admin');
drop policy if exists aturan_sendiri on public.staff_treatment_fee_rules;
create policy aturan_sendiri on public.staff_treatment_fee_rules for select to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and exists (
    select 1 from public.staff_compensation_profiles sp where sp.id = staff_profile_id and sp.user_id = (select auth.uid())));

-- Helper tanpa RLS agar policy runs ↔ items tidak saling memanggil (rekursi).
create or replace function public.payroll_status_run(p_run uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select r.status from public.payroll_runs r where r.id = p_run and r.clinic_id = public.get_user_clinic_id();
$$;
create or replace function public.slip_terbit_milik_saya(p_run uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.payroll_items i
                 join public.staff_compensation_profiles sp on sp.id = i.staff_profile_id
                 join public.payroll_runs r on r.id = i.payroll_run_id
                 where i.payroll_run_id = p_run and sp.user_id = auth.uid() and r.status <> 'draft'
                   and r.clinic_id = public.get_user_clinic_id());
$$;
revoke all on function public.payroll_status_run(uuid), public.slip_terbit_milik_saya(uuid) from public, anon;
grant execute on function public.payroll_status_run(uuid), public.slip_terbit_milik_saya(uuid) to authenticated;

drop policy if exists gaji_admin_baca on public.payroll_runs;
create policy gaji_admin_baca on public.payroll_runs for select to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = 'admin');
drop policy if exists gaji_admin_ubah on public.payroll_runs;
create policy gaji_admin_ubah on public.payroll_runs for update to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = 'admin')
  with check (clinic_id = (select public.get_user_clinic_id()));
drop policy if exists gaji_staf_baca on public.payroll_runs;
create policy gaji_staf_baca on public.payroll_runs for select to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and status <> 'draft' and public.slip_terbit_milik_saya(id));

drop policy if exists slip_admin_baca on public.payroll_items;
create policy slip_admin_baca on public.payroll_items for select to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = 'admin');
drop policy if exists slip_admin_ubah on public.payroll_items;
create policy slip_admin_ubah on public.payroll_items for update to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = 'admin')
  with check (clinic_id = (select public.get_user_clinic_id()));
drop policy if exists slip_sendiri on public.payroll_items;
create policy slip_sendiri on public.payroll_items for select to authenticated
  using (clinic_id = (select public.get_user_clinic_id())
         and exists (select 1 from public.staff_compensation_profiles sp where sp.id = staff_profile_id and sp.user_id = (select auth.uid()))
         and public.payroll_status_run(payroll_run_id) <> 'draft');

drop policy if exists rincian_admin on public.payroll_fee_details;
create policy rincian_admin on public.payroll_fee_details for select to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = 'admin');
drop policy if exists rincian_sendiri on public.payroll_fee_details;
create policy rincian_sendiri on public.payroll_fee_details for select to authenticated
  -- payroll_items sudah tersaring RLS (milik sendiri + periode terbit).
  using (clinic_id = (select public.get_user_clinic_id()) and exists (select 1 from public.payroll_items i where i.id = payroll_item_id));

-- 8. RPC ----------------------------------------------------------------------------
create or replace function public.hitung_payroll_periode(p_period_month date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid uuid := public.get_user_clinic_id();
  v_period date := date_trunc('month', p_period_month)::date;
  r public.payroll_runs;
  v_manual jsonb;
begin
  if cid is null or public.get_user_role() is distinct from 'admin' then
    raise exception 'Hanya admin yang dapat menghitung penggajian' using errcode = '42501';
  end if;
  if p_period_month is null or v_period > date_trunc('month', now() at time zone 'Asia/Jakarta')::date then
    raise exception 'Periode tidak valid' using errcode = '22023';
  end if;

  insert into public.payroll_runs (clinic_id, period_month) values (cid, v_period) on conflict (clinic_id, period_month) do nothing;
  select * into r from public.payroll_runs where clinic_id = cid and period_month = v_period for update;
  if r.status <> 'draft' then raise exception 'Periode % sudah disetujui; tidak dapat dihitung ulang', to_char(v_period, 'YYYY-MM') using errcode = '22023'; end if;

  -- Pertahankan bonus/potongan/catatan manual saat menghitung ulang.
  select coalesce(jsonb_object_agg(staff_profile_id::text, jsonb_build_object('b', manual_bonus_idr, 'd', manual_deduction_idr, 'n', notes)), '{}')
    into v_manual from public.payroll_items where payroll_run_id = r.id;
  delete from public.payroll_items where payroll_run_id = r.id;

  create temp table if not exists pg_temp._rincian on commit drop as select * from public.payroll_rincian(cid, v_period) limit 0;
  truncate pg_temp._rincian;
  insert into pg_temp._rincian select * from public.payroll_rincian(cid, v_period);

  insert into public.payroll_items (clinic_id, payroll_run_id, staff_profile_id, staff_name_snapshot, staff_category_snapshot,
    compensation_scheme_snapshot, base_salary_idr, fixed_allowance_idr, patient_count, treatment_count, gross_revenue_idr,
    total_modal_deducted_idr, net_fee_basis_idr, total_fee_idr, threshold_reached, manual_bonus_idr, manual_deduction_idr, notes)
  select cid, r.id, sp.id, sp.full_name, sp.staff_category, sp.compensation_scheme,
         case when sp.compensation_scheme = 'fee_saja' then 0 else sp.base_salary_idr end,
         case when sp.compensation_scheme = 'fee_saja' then 0 else sp.fixed_allowance_idr end,
         coalesce(x.pasien, 0), coalesce(x.tindakan, 0), coalesce(x.omzet, 0), coalesce(x.modal, 0), coalesce(x.basis, 0),
         coalesce(x.fee, 0), coalesce(x.capai, true),
         coalesce((v_manual -> sp.id::text ->> 'b')::numeric, 0), coalesce((v_manual -> sp.id::text ->> 'd')::numeric, 0),
         v_manual -> sp.id::text ->> 'n'
  from public.staff_compensation_profiles sp
  left join (
    select d.staff_profile_id, count(distinct d.visit_id)::int pasien,
           coalesce(sum(d.quantity) filter (where d.visit_treatment_id is not null), 0)::int tindakan,
           sum(d.harga_jual_net_idr) omzet, sum(d.harga_jual_net_idr - d.basis_fee_idr) modal, sum(d.basis_fee_idr) basis,
           sum(d.fee_amount_idr) fee, bool_and(d.threshold_reached) capai
    from pg_temp._rincian d group by d.staff_profile_id) x on x.staff_profile_id = sp.id
  where sp.clinic_id = cid and (sp.is_active or x.staff_profile_id is not null);

  insert into public.payroll_fee_details (clinic_id, payroll_item_id, visit_id, visit_treatment_id, visit_date, treatment_name, quantity,
    harga_jual_net_idr, biaya_bahan_idr, biaya_lab_idr, biaya_overhead_idr, basis_fee_idr, modal_mode_applied, fee_type_applied,
    fee_rate_applied, fee_amount_idr)
  select cid, i.id, d.visit_id, d.visit_treatment_id, d.visit_date, d.treatment_name, d.quantity, d.harga_jual_net_idr, d.biaya_bahan_idr,
         d.biaya_lab_idr, d.biaya_overhead_idr, d.basis_fee_idr, d.modal_mode_applied, d.fee_type_applied, d.fee_rate_applied, d.fee_amount_idr
  from pg_temp._rincian d join public.payroll_items i on i.payroll_run_id = r.id and i.staff_profile_id = d.staff_profile_id;

  update public.payroll_runs set calculated_at = now(), calculated_by = auth.uid() where id = r.id;
  perform public.payroll_run_total(r.id);
  select * into r from public.payroll_runs where id = r.id;

  return jsonb_build_object('payroll_run_id', r.id, 'period_month', r.period_month, 'status', r.status,
    'jumlah_staf', (select count(*) from public.payroll_items where payroll_run_id = r.id),
    'total_base_salary_idr', r.total_base_salary_idr, 'total_fee_idr', r.total_fee_idr, 'total_bonus_idr', r.total_bonus_idr,
    'total_deduction_idr', r.total_deduction_idr, 'grand_total_idr', r.grand_total_idr,
    -- Pengingat anti hitung ganda: gaji sudah dimasukkan sebagai biaya overhead bulanan.
    'ada_overhead_gaji', exists (select 1 from public.overhead_costs o where o.clinic_id = cid and coalesce(o.aktif, true)
                                  and (o.kategori ilike '%gaji%' or o.nama_biaya ilike '%gaji%')));
end;
$$;

create or replace function public.finalisasi_payroll(p_payroll_run_id uuid, p_catat_expense boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid uuid := public.get_user_clinic_id();
  r public.payroll_runs;
  v_exp uuid;
begin
  if cid is null or public.get_user_role() is distinct from 'admin' then
    raise exception 'Hanya admin yang dapat menyetujui penggajian' using errcode = '42501';
  end if;
  select * into r from public.payroll_runs where id = p_payroll_run_id and clinic_id = cid for update;
  if not found then raise exception 'Periode penggajian tidak ditemukan' using errcode = '22023'; end if;
  if r.calculated_at is null then raise exception 'Hitung penggajian terlebih dahulu' using errcode = '22023'; end if;
  if r.status = 'dibayar' then raise exception 'Periode ini sudah dibayar' using errcode = '22023'; end if;

  if r.status = 'draft' then
    update public.payroll_runs set status = 'disetujui', approved_by = auth.uid(), approved_at = now() where id = r.id;
    insert into public.audit_logs (user_id, user_role, clinic_id, module, action, new_value, risk_level)
    values (auth.uid(), 'admin', cid, 'FINANCE', 'PAYROLL_FINALIZED',
            jsonb_build_object('payroll_run_id', r.id, 'periode', to_char(r.period_month, 'YYYY-MM'), 'grand_total_idr', r.grand_total_idr), 'HIGH');
  end if;

  if p_catat_expense then
    if r.expense_id is null and r.grand_total_idr > 0 then
      insert into public.expenses (clinic_id, tanggal_expense, kategori, deskripsi, jumlah, sumber, nomor_nota, recorded_by)
      values (cid, (now() at time zone 'Asia/Jakarta')::date, 'Gaji',
              format('Gaji & fee staf periode %s', to_char(r.period_month, 'YYYY-MM')), r.grand_total_idr, 'penggajian',
              'PAYROLL-' || to_char(r.period_month, 'YYYYMM'), auth.uid())
      returning id into v_exp;
    end if;
    update public.payroll_runs set status = 'dibayar', paid_at = now(), expense_id = coalesce(expense_id, v_exp) where id = r.id;
    insert into public.audit_logs (user_id, user_role, clinic_id, module, action, new_value, risk_level)
    values (auth.uid(), 'admin', cid, 'FINANCE', 'PAYROLL_PAID',
            jsonb_build_object('payroll_run_id', r.id, 'expense_id', v_exp, 'grand_total_idr', r.grand_total_idr), 'HIGH');
  end if;

  select * into r from public.payroll_runs where id = r.id;
  return jsonb_build_object('payroll_run_id', r.id, 'status', r.status, 'approved_at', r.approved_at, 'paid_at', r.paid_at, 'expense_id', r.expense_id);
end;
$$;

-- Dropdown asisten pendamping (dokter/resepsionis/admin): hanya id & nama, tanpa angka gaji.
create or replace function public.daftar_asisten_pendamping()
returns table (id uuid, full_name text, staff_category text)
language sql
stable
security definer
set search_path = ''
as $$
  select sp.id, sp.full_name, sp.staff_category from public.staff_compensation_profiles sp
  where sp.clinic_id = public.get_user_clinic_id()
    and public.get_user_role() in ('admin', 'dokter', 'resepsionis')
    and sp.is_active and sp.staff_category in ('perawat', 'lainnya')
  order by sp.full_name;
$$;

-- Estimasi fee berjalan milik pengguna sendiri (angka agregat).
create or replace function public.estimasi_fee_saya(p_period_month date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cid uuid := public.get_user_clinic_id();
  v_period date := date_trunc('month', coalesce(p_period_month, (now() at time zone 'Asia/Jakarta')::date))::date;
  sp public.staff_compensation_profiles;
  x record;
begin
  if cid is null then return null; end if;
  select * into sp from public.staff_compensation_profiles where clinic_id = cid and user_id = auth.uid() and is_active;
  if not found then return null; end if;
  select count(distinct d.visit_id)::int pasien,
         coalesce(sum(d.quantity) filter (where d.visit_treatment_id is not null), 0)::int tindakan,
         coalesce(sum(d.harga_jual_net_idr), 0) omzet, coalesce(sum(d.fee_amount_idr), 0) fee, coalesce(bool_and(d.threshold_reached), true) capai
    into x from public.payroll_rincian(cid, v_period) d where d.staff_profile_id = sp.id;
  return jsonb_build_object('period_month', v_period, 'compensation_scheme', sp.compensation_scheme,
    'patient_count', x.pasien, 'treatment_count', x.tindakan, 'gross_revenue_idr', x.omzet, 'estimated_fee_idr', x.fee,
    'min_revenue_threshold_idr', sp.min_revenue_threshold_idr, 'threshold_reached', x.capai,
    'base_salary_idr', case when sp.compensation_scheme = 'fee_saja' then 0 else sp.base_salary_idr + sp.fixed_allowance_idr end);
end;
$$;

revoke all on function public.payroll_rincian(uuid, date), public.payroll_item_hitung(), public.payroll_run_total(uuid),
  public.payroll_item_sesudah(), public.payroll_detail_kunci(), public.payroll_run_kunci(), public.staf_diperbarui()
  from public, anon, authenticated;
revoke all on function public.hitung_payroll_periode(date), public.finalisasi_payroll(uuid, boolean),
  public.daftar_asisten_pendamping(), public.estimasi_fee_saya(date) from public, anon;
grant execute on function public.hitung_payroll_periode(date), public.finalisasi_payroll(uuid, boolean),
  public.daftar_asisten_pendamping(), public.estimasi_fee_saya(date) to authenticated;
