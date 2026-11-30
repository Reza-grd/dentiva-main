-- =============================================================================
-- KV2 · Tahap 2: Mesin Penggajian Cash-Basis, Tier Progresif, Diskon, Cicilan Paket K3, & Bonus
-- -----------------------------------------------------------------------------
-- Memperluas K5 (20261215090000_k5_penggajian_fee_staf.sql) secara non-breaking:
--   1. payroll_items.auto_bonus_idr & payroll_fee_details.detail_kind + payment_receipt_id.
--   2. payroll_rincian(p_clinic, p_period):
--      * fee_basis = 'cash_collected' (default): proporsi uang masuk aktual dari
--        public.payment_receipts pada periode (WIB), termasuk DP/cicilan/koreksi.
--        Saat pembayaran lunas penuh dalam periode, p_ratio = 1 (100% konsisten K5).
--      * fee_basis = 'production': berbasis kunjungan completed pada periode (WIB).
--      * discount_policy = 'shared_net' (default) vs 'clinic_absorbs' (diskon klinik
--        tidak memotong basis fee staf).
--      * Cicilan paket K3 (treatment_plan_installment_payments) dihitung terpisah untuk
--        dokter paket (treatment_plan_cases.doctor_id) dengan potong lab paket proporsional;
--        biaya_tambahan tidak pernah dihitung ganda sebagai baris kunjungan.
--      * staff_fee_tiers: perhitungan progresif berjenjang atas total basis default
--        persen_net (override per tindakan/kategori tetap didahulukan & tidak ikut tier).
--      * clinic_bonus_rules: revenue_target_pct (dokter PJ medis / profil spesifik),
--        profit_share_pct (bagi hasil kelebihan target / laba tim), team_target_flat,
--        dan recall_arrival_flat (kunjungan completed, tidak dihapus, recall_handled_by
--        terisi, serta memiliki penerimaan kas > 0 bila require_payment = true).
--   3. hitung_payroll_periode & estimasi_fee_saya diperbarui; tes K5 (db:fase4) tetap lulus.
-- =============================================================================

-- 1. Tambah kolom pendukung pada payroll_items & payroll_fee_details -----------
alter table public.payroll_items
  add column if not exists auto_bonus_idr numeric(14,2) not null default 0 check (auto_bonus_idr >= 0);

alter table public.payroll_fee_details
  add column if not exists detail_kind text not null default 'tindakan',
  add column if not exists payment_receipt_id uuid references public.payment_receipts (id) on delete set null;

alter table public.payroll_fee_details drop constraint if exists pfd_detail_kind_check;
alter table public.payroll_fee_details add constraint pfd_detail_kind_check
  check (detail_kind in ('tindakan', 'per_pasien', 'paket_cicilan', 'tier_adjustment', 'bonus'));

-- 2. Perbarui pemicu hitung total slip & total run ----------------------------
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
  new.net_payout_idr := new.base_salary_idr + new.fixed_allowance_idr + new.total_fee_idr
                        + coalesce(new.auto_bonus_idr, 0) + new.manual_bonus_idr - new.manual_deduction_idr;
  if new.net_payout_idr < 0 then
    raise exception 'Potongan melebihi total gaji, fee & bonus (Rp %)',
      new.base_salary_idr + new.fixed_allowance_idr + new.total_fee_idr + coalesce(new.auto_bonus_idr, 0) + new.manual_bonus_idr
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
    total_base_salary_idr = coalesce(x.gaji, 0),
    total_fee_idr         = coalesce(x.fee, 0),
    total_bonus_idr       = coalesce(x.bonus, 0),
    total_deduction_idr   = coalesce(x.potong, 0),
    grand_total_idr       = coalesce(x.total, 0)
  from (
    select sum(base_salary_idr + fixed_allowance_idr) gaji,
           sum(total_fee_idr) fee,
           sum(coalesce(auto_bonus_idr, 0) + manual_bonus_idr) bonus,
           sum(manual_deduction_idr) potong,
           sum(net_payout_idr) total
    from public.payroll_items
    where payroll_run_id = p_run
  ) x
  where r.id = p_run;
$$;

-- 3. Mesin hitung rincian KV2 (internal) --------------------------------------
drop function if exists public.payroll_rincian(uuid, date);

create function public.payroll_rincian(p_clinic uuid, p_period date)
returns table (
  staff_profile_id   uuid,
  visit_id           uuid,
  visit_treatment_id uuid,
  visit_date         date,
  treatment_name     text,
  quantity           int,
  harga_jual_net_idr numeric,
  biaya_bahan_idr    numeric,
  biaya_lab_idr      numeric,
  biaya_overhead_idr numeric,
  basis_fee_idr      numeric,
  modal_mode_applied text,
  fee_type_applied   text,
  fee_rate_applied   numeric,
  fee_amount_idr     numeric,
  threshold_reached  boolean,
  detail_kind        text,
  payment_receipt_id uuid
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_end date := (p_period + interval '1 month')::date;
begin
  return query
  with
  -- A. Penerimaan kas periode (WIB) dari buku payment_receipts, diagregasi per payment_id.
  receipt_agg as (
    select pr.payment_id,
           sum(pr.amount_idr) as net_received_idr,
           max((pr.received_at at time zone 'Asia/Jakarta')::date) as tgl_terima,
           (array_agg(pr.id order by pr.received_at desc, pr.created_at desc))[1] as last_receipt_id,
           (array_agg(pr.received_by order by pr.received_at desc, pr.created_at desc) filter (where pr.received_by is not null))[1] as last_received_by
    from public.payment_receipts pr
    where pr.clinic_id = p_clinic
      and (pr.received_at at time zone 'Asia/Jakarta')::date >= p_period
      and (pr.received_at at time zone 'Asia/Jakarta')::date < v_end
    group by pr.payment_id
    having sum(pr.amount_idr) > 0
  ),
  -- B. Sumber kunjungan untuk profil cash_collected.
  pay_cash as (
    select p.id as payment_id,
           p.visit_id,
           coalesce(p.processed_by, ra.last_received_by) as processed_by,
           coalesce(p.diskon, 0) as diskon,
           p.total_bayar + coalesce(p.diskon, 0) as gross,
           case when p.total_bayar > 0 then least(ra.net_received_idr / p.total_bayar, 1) else 0 end as p_ratio,
           ra.tgl_terima as tgl,
           ra.last_receipt_id
    from receipt_agg ra
    join public.payments p on p.id = ra.payment_id
    where p.clinic_id = p_clinic
      and p.visit_id is not null
      and coalesce(p.status_pembayaran, '') <> 'cancelled'
      and p.total_bayar > 0
  ),
  kunj_cash as (
    select pc.visit_id, pc.processed_by, pc.diskon, pc.gross, pc.p_ratio, pc.tgl, pc.last_receipt_id,
           v.dokter_id, v.asisten_staff_id
    from pay_cash pc
    join public.visits v on v.id = pc.visit_id and v.clinic_id = p_clinic and v.deleted_at is null
  ),
  -- C. Sumber kunjungan untuk profil production (kunjungan completed pada periode).
  kunj_prod as (
    select v.id as visit_id,
           p_info.processed_by,
           coalesce(p_info.diskon, 0) as diskon,
           coalesce(p_info.gross, 0) as gross,
           1::numeric as p_ratio,
           v.tanggal_kunjungan as tgl,
           null::uuid as last_receipt_id,
           v.dokter_id,
           v.asisten_staff_id
    from public.visits v
    left join lateral (
      select p.processed_by,
             coalesce(p.diskon, 0) as diskon,
             p.total_bayar + coalesce(p.diskon, 0) as gross
      from public.payments p
      where p.visit_id = v.id and p.clinic_id = p_clinic and coalesce(p.status_pembayaran, '') <> 'cancelled'
      order by p.tanggal_pembayaran desc nulls last, p.created_at desc
      limit 1
    ) p_info on true
    where v.clinic_id = p_clinic
      and v.deleted_at is null
      and v.status = 'completed'
      and v.tanggal_kunjungan >= p_period
      and v.tanggal_kunjungan < v_end
  ),
  -- D. Penugasan staf per kunjungan sesuai fee_basis masing-masing profil.
  tugas as (
    select distinct k.visit_id, sp.id as profile_id, k.diskon, k.gross, k.p_ratio, k.tgl, k.last_receipt_id
    from kunj_cash k
    join public.staff_compensation_profiles sp
      on sp.clinic_id = p_clinic and sp.is_active and sp.compensation_scheme <> 'gaji_saja'
     and sp.fee_basis = 'cash_collected'
     and (sp.user_id = k.dokter_id or sp.id = k.asisten_staff_id or sp.user_id = k.processed_by)
    union all
    select distinct k.visit_id, sp.id as profile_id, k.diskon, k.gross, k.p_ratio, k.tgl, k.last_receipt_id
    from kunj_prod k
    join public.staff_compensation_profiles sp
      on sp.clinic_id = p_clinic and sp.is_active and sp.compensation_scheme <> 'gaji_saja'
     and sp.fee_basis = 'production'
     and (sp.user_id = k.dokter_id or sp.id = k.asisten_staff_id or sp.user_id = k.processed_by)
  ),
  -- E. Baris tindakan per kunjungan + snapshot biaya & lab non-paket (anti hitung ganda dengan lab paket K3).
  baris_kunj as (
    select vt.id as vtid,
           vt.visit_id,
           coalesce(vt.quantity, 1) as qty,
           vt.subtotal,
           sum(vt.subtotal) over (partition by vt.visit_id) as sum_sub,
           t.id as tid,
           coalesce(t.nama_treatment, 'Tindakan')::text as nama,
           t.kategori::text as kategori,
           coalesce(s.total_biaya_bahan, 0) as bahan_penuh,
           coalesce(s.overhead_allocated, 0) as overhead_penuh,
           coalesce(lab.total, 0) as lab_kunj_penuh
    from public.visit_treatments vt
    join (select distinct visit_id from tugas) tv on tv.visit_id = vt.visit_id
    left join public.treatments t on t.id = vt.treatment_id
    left join public.treatment_cost_snapshot s on s.visit_treatment_id = vt.id
    left join lateral (
      select sum(o.lab_cost_idr) as total
      from public.dental_lab_orders o
      where o.visit_id = vt.visit_id
        and o.status <> 'batal'
        and o.treatment_plan_stage_id is null
    ) lab on true
  ),
  -- F. Profil yang memiliki tier progresif.
  punya_tier as (
    select distinct sft.staff_profile_id
    from public.staff_fee_tiers sft
    where sft.clinic_id = p_clinic
  ),
  -- G. Hitung proporsi kas/produksi & kebijakan diskon per baris tindakan.
  per_baris as (
    select tg.profile_id,
           tg.visit_id,
           b.vtid,
           tg.tgl,
           tg.last_receipt_id,
           b.nama,
           b.qty,
           tg.p_ratio,
           round(
             case
               when sp.discount_policy = 'clinic_absorbs' then b.subtotal
               else b.subtotal - case when tg.gross > 0 then tg.diskon * b.subtotal / tg.gross else 0 end
             end * tg.p_ratio,
             2
           ) as net,
           round(b.bahan_penuh * tg.p_ratio, 2) as bahan,
           round(b.lab_kunj_penuh * b.subtotal / nullif(b.sum_sub, 0) * tg.p_ratio, 2) as lab,
           round(b.overhead_penuh * tg.p_ratio, 2) as overhead,
           sp.default_fee_type,
           sp.default_fee_value,
           sp.modal_deduction_mode as prof_mode,
           r.fee_type as r_type,
           r.fee_value as r_value,
           r.modal_deduction_mode as r_mode,
           (pt.staff_profile_id is not null) as has_tiers
    from tugas tg
    join baris_kunj b on b.visit_id = tg.visit_id
    join public.staff_compensation_profiles sp on sp.id = tg.profile_id
    left join punya_tier pt on pt.staff_profile_id = tg.profile_id
    left join lateral (
      select x.fee_type, x.fee_value, x.modal_deduction_mode
      from public.staff_treatment_fee_rules x
      where x.staff_profile_id = tg.profile_id
        and (x.treatment_id = b.tid or (x.treatment_id is null and lower(x.treatment_category) = lower(b.kategori)))
      order by (x.treatment_id is not null) desc
      limit 1
    ) r on true
  ),
  hitung_tindakan as (
    select pb.profile_id,
           pb.visit_id,
           pb.vtid,
           pb.tgl,
           pb.nama,
           pb.qty,
           pb.net,
           pb.bahan,
           pb.lab,
           pb.overhead,
           m.mode,
           f.tipe,
           f.nilai,
           (pb.r_type is null and f.tipe = 'persen_net' and pb.has_tiers) as ikut_tier,
           greatest(0, pb.net - case m.mode
             when 'bruto' then 0
             when 'bahan_dan_lab' then pb.bahan + pb.lab
             else pb.bahan + pb.lab + pb.overhead
           end) as basis,
           pb.p_ratio,
           pb.last_receipt_id
    from per_baris pb
    cross join lateral (select coalesce(pb.r_mode, pb.prof_mode) as mode) m
    cross join lateral (
      select coalesce(pb.r_type, case when pb.default_fee_type in ('persen_net', 'nominal_per_tindakan') then pb.default_fee_type end) as tipe,
             case when pb.r_type is not null then pb.r_value
                  when pb.default_fee_type in ('persen_net', 'nominal_per_tindakan') then pb.default_fee_value end as nilai
    ) f
  ),
  -- H. Alokasi cicilan paket K3 pada periode (untuk dokter paket, tanpa hitung ganda biaya_tambahan).
  paket_baris as (
    select sp.id as profile_id,
           p.visit_id,
           null::uuid as vtid,
           (tpip.created_at at time zone 'Asia/Jakarta')::date as tgl,
           ('Cicilan Paket: ' || tpc.title || ' (' || tpi.label || ')')::text as nama,
           1 as qty,
           tpip.amount_idr as net,
           0::numeric as bahan,
           case when tpc.total_agreed_idr > 0
                then round(coalesce(lab_p.total, 0) * tpip.amount_idr / tpc.total_agreed_idr, 2)
                else 0::numeric end as lab,
           0::numeric as overhead,
           coalesce(r.modal_deduction_mode, sp.modal_deduction_mode) as mode,
           coalesce(r.fee_type, case when sp.default_fee_type = 'persen_net' then 'persen_net' end) as tipe,
           case when r.fee_type is not null then r.fee_value
                when sp.default_fee_type = 'persen_net' then sp.default_fee_value end as nilai,
           (r.fee_type is null and sp.default_fee_type = 'persen_net' and pt.staff_profile_id is not null) as ikut_tier,
           pr_last.id as last_receipt_id
    from public.treatment_plan_installment_payments tpip
    join public.treatment_plan_installments tpi on tpi.id = tpip.installment_id
    join public.treatment_plan_cases tpc on tpc.id = tpi.case_id
    join public.payments p on p.id = tpip.payment_id and coalesce(p.status_pembayaran, '') <> 'cancelled'
    join public.staff_compensation_profiles sp
      on sp.clinic_id = p_clinic and sp.user_id = tpc.doctor_id and sp.is_active and sp.compensation_scheme <> 'gaji_saja'
    left join punya_tier pt on pt.staff_profile_id = sp.id
    left join lateral (
      select sum(o.lab_cost_idr) as total
      from public.dental_lab_orders o
      join public.treatment_plan_stages st on st.id = o.treatment_plan_stage_id
      where st.case_id = tpc.id and o.status <> 'batal'
    ) lab_p on true
    left join lateral (
      select x.fee_type, x.fee_value, x.modal_deduction_mode
      from public.staff_treatment_fee_rules x
      where x.staff_profile_id = sp.id and x.treatment_id is null and lower(x.treatment_category) = lower(tpc.category)
      limit 1
    ) r on true
    left join lateral (
      select pr.id from public.payment_receipts pr
      where pr.payment_id = p.id and pr.clinic_id = p_clinic
      order by pr.received_at desc limit 1
    ) pr_last on true
    where tpip.clinic_id = p_clinic
      and tpip.voided_at is null
      and (tpip.created_at at time zone 'Asia/Jakarta')::date >= p_period
      and (tpip.created_at at time zone 'Asia/Jakarta')::date < v_end
  ),
  hitung_paket as (
    select pb.profile_id, pb.visit_id, pb.vtid, pb.tgl, pb.nama, pb.qty, pb.net, pb.bahan, pb.lab, pb.overhead,
           pb.mode, pb.tipe, pb.nilai, pb.ikut_tier,
           greatest(0, pb.net - case pb.mode when 'bruto' then 0 else pb.lab end) as basis,
           pb.last_receipt_id
    from paket_baris pb
  ),
  -- I. Total basis default persen_net per profil yang memakai tier progresif.
  basis_tier_total as (
    select profile_id, sum(basis) as total_basis
    from (
      select profile_id, basis from hitung_tindakan where ikut_tier
      union all
      select profile_id, basis from hitung_paket where ikut_tier
    ) u
    group by profile_id
  ),
  baris_tier as (
    select bt.profile_id,
           null::uuid as visit_id,
           null::uuid as vtid,
           p_period as tgl,
           format('Tier %s (%s%%)', sft.tier_order, trim(to_char(sft.fee_percent, 'FM990.##')))::text as nama,
           1 as qty,
           0::numeric as net,
           0::numeric as bahan,
           0::numeric as lab,
           0::numeric as overhead,
           0::numeric as basis,
           null::text as mode,
           'tier_progresif'::text as tipe,
           sft.fee_percent as nilai,
           round(
             greatest(
               0,
               least(bt.total_basis, coalesce(sft.max_basis_idr, bt.total_basis)) - sft.min_basis_idr
             ) * sft.fee_percent / 100,
             0
           ) as fee,
           'tier_adjustment'::text as detail_kind,
           null::uuid as last_receipt_id
    from basis_tier_total bt
    join public.staff_fee_tiers sft on sft.staff_profile_id = bt.profile_id and sft.clinic_id = p_clinic
    where greatest(0, least(bt.total_basis, coalesce(sft.max_basis_idr, bt.total_basis)) - sft.min_basis_idr) > 0
  ),
  -- J. Gabungan fee tindakan, paket, tier, dan per pasien (belum termasuk clinic_bonus_rules).
  fee_utama as (
    select h.profile_id, h.visit_id, h.vtid, h.tgl, h.nama, h.qty, h.net, h.bahan, h.lab, h.overhead, h.basis,
           h.mode,
           case when h.ikut_tier then 'tier_progresif' else h.tipe end as tipe,
           case when h.ikut_tier then null::numeric else h.nilai end as nilai,
           case
             when h.ikut_tier then 0::numeric
             when h.tipe = 'persen_net' then round(h.basis * h.nilai / 100, 0)
             when h.tipe = 'nominal_per_tindakan' then round(h.nilai * h.qty * h.p_ratio, 0)
             else 0::numeric
           end as fee,
           'tindakan'::text as detail_kind,
           h.last_receipt_id
    from hitung_tindakan h
    union all
    select hp.profile_id, hp.visit_id, hp.vtid, hp.tgl, hp.nama, hp.qty, hp.net, hp.bahan, hp.lab, hp.overhead, hp.basis,
           hp.mode,
           case when hp.ikut_tier then 'tier_progresif' else hp.tipe end as tipe,
           case when hp.ikut_tier then null::numeric else hp.nilai end as nilai,
           case
             when hp.ikut_tier then 0::numeric
             when hp.tipe = 'persen_net' then round(hp.basis * hp.nilai / 100, 0)
             else 0::numeric
           end as fee,
           'paket_cicilan'::text as detail_kind,
           hp.last_receipt_id
    from hitung_paket hp
    union all
    select bt.profile_id, bt.visit_id, bt.vtid, bt.tgl, bt.nama, bt.qty, bt.net, bt.bahan, bt.lab, bt.overhead, bt.basis,
           bt.mode, bt.tipe, bt.nilai, bt.fee, bt.detail_kind, bt.last_receipt_id
    from baris_tier bt
    union all
    -- Fee per pasien (proporsional p_ratio agar cicilan tidak hitung ganda; saat lunas p_ratio = 1).
    select tg.profile_id, tg.visit_id, null::uuid, tg.tgl, 'Per pasien'::text, 1, 0, 0, 0, 0, 0,
           null::text, 'nominal_per_pasien'::text, sp.default_fee_value,
           round(sp.default_fee_value * tg.p_ratio, 0),
           'per_pasien'::text,
           tg.last_receipt_id
    from tugas tg
    join public.staff_compensation_profiles sp on sp.id = tg.profile_id
    where sp.default_fee_type = 'nominal_per_pasien' and sp.default_fee_value > 0
  ),
  ambang as (
    select f.*,
           sp.min_revenue_threshold_idr = 0 or sum(f.net) over (partition by f.profile_id) >= sp.min_revenue_threshold_idr as capai
    from fee_utama f
    join public.staff_compensation_profiles sp on sp.id = f.profile_id
  ),
  -- K. Metrik klinik untuk aturan bonus (clinic_bonus_rules).
  klinik_metrik as (
    select
      coalesce((
        select sum(pr.amount_idr)
        from public.payment_receipts pr
        where pr.clinic_id = p_clinic
          and (pr.received_at at time zone 'Asia/Jakarta')::date >= p_period
          and (pr.received_at at time zone 'Asia/Jakarta')::date < v_end
      ), 0) as total_kas,
      coalesce((
        select sum(e.jumlah)
        from public.expenses e
        where e.clinic_id = p_clinic
          and e.tanggal_expense >= p_period
          and e.tanggal_expense < v_end
          and coalesce(e.sumber, 'manual') <> 'penggajian'
          and coalesce(e.kategori, '') <> 'Gaji'
      ), 0) as total_biaya
  ),
  -- Kunjungan recall selesai pada periode + status penerimaan kas periode.
  recall_datang as (
    select v.id as visit_id,
           v.recall_handled_by,
           v.tanggal_kunjungan,
           coalesce((
             select sum(pr.amount_idr)
             from public.payment_receipts pr
             join public.payments p on p.id = pr.payment_id
             where p.visit_id = v.id
               and pr.clinic_id = p_clinic
               and (pr.received_at at time zone 'Asia/Jakarta')::date >= p_period
               and (pr.received_at at time zone 'Asia/Jakarta')::date < v_end
           ), 0) > 0 as ada_pembayaran
    from public.visits v
    where v.clinic_id = p_clinic
      and v.deleted_at is null
      and v.status = 'completed'
      and v.recall_handled_by is not null
      and v.tanggal_kunjungan >= p_period
      and v.tanggal_kunjungan < v_end
  ),
  -- Bonus 1: revenue_target_pct (dokter PJ medis jika staff_profile_id null, atau profil spesifik).
  bonus_rev as (
    select sp.id as profile_id,
           null::uuid as visit_id,
           null::uuid as vtid,
           p_period as tgl,
           coalesce(nullif(btrim(r.notes), ''), 'Bonus Target Omzet')::text as nama,
           1 as qty,
           0::numeric as net, 0::numeric as bahan, 0::numeric as lab, 0::numeric as overhead, 0::numeric as basis,
           null::text as mode,
           'revenue_target_pct'::text as tipe,
           r.bonus_value as nilai,
           round(km.total_kas * r.bonus_value / 100, 0) as fee,
           true as capai,
           'bonus'::text as detail_kind,
           null::uuid as last_receipt_id
    from public.clinic_bonus_rules r
    cross join klinik_metrik km
    join public.staff_compensation_profiles sp
      on sp.clinic_id = p_clinic and sp.is_active
     and (
       (r.staff_profile_id is not null and sp.id = r.staff_profile_id)
       or (r.staff_profile_id is null and exists (
         select 1 from public.users u
         where u.id = sp.user_id and u.clinic_id = p_clinic and u.is_medical_director = true
       ))
     )
    where r.clinic_id = p_clinic
      and r.is_active = true
      and r.rule_type = 'revenue_target_pct'
      and r.bonus_value > 0
      and km.total_kas >= r.target_idr
      and km.total_kas > 0
  ),
  -- Bonus 2: profit_share_pct (pool kelebihan target omzet atau estimasi laba, dibagi rata/berbobot).
  bonus_profit_kandidat as (
    select r.id as rule_id,
           r.notes,
           r.bonus_value,
           r.split_method,
           sp.id as profile_id,
           greatest(sp.base_salary_idr + sp.fixed_allowance_idr, 1) as bobot,
           case
             when r.target_idr > 0 then greatest(0, km.total_kas - r.target_idr) * r.bonus_value / 100
             else greatest(0, km.total_kas - km.total_biaya) * r.bonus_value / 100
           end as pool
    from public.clinic_bonus_rules r
    cross join klinik_metrik km
    join public.staff_compensation_profiles sp
      on sp.clinic_id = p_clinic and sp.is_active
     and (
       (r.staff_profile_id is not null and sp.id = r.staff_profile_id)
       or (r.staff_profile_id is null and (r.eligible_categories is null or sp.staff_category = any(r.eligible_categories)))
     )
    where r.clinic_id = p_clinic
      and r.is_active = true
      and r.rule_type = 'profit_share_pct'
      and r.bonus_value > 0
  ),
  bonus_profit as (
    select k.profile_id,
           null::uuid as visit_id,
           null::uuid as vtid,
           p_period as tgl,
           coalesce(nullif(btrim(k.notes), ''), 'Bonus Bagi Hasil Tim')::text as nama,
           1 as qty,
           0::numeric as net, 0::numeric as bahan, 0::numeric as lab, 0::numeric as overhead, 0::numeric as basis,
           null::text as mode,
           'profit_share_pct'::text as tipe,
           k.bonus_value as nilai,
           round(
             case
               when k.split_method = 'weighted' then k.pool * k.bobot / nullif(sum(k.bobot) over (partition by k.rule_id), 0)
               else k.pool / nullif(count(*) over (partition by k.rule_id), 0)
             end,
             0
           ) as fee,
           true as capai,
           'bonus'::text as detail_kind,
           null::uuid as last_receipt_id
    from bonus_profit_kandidat k
    where k.pool > 0
  ),
  -- Bonus 3: team_target_flat (nominal flat saat omzet kas >= target).
  bonus_team_flat as (
    select sp.id as profile_id,
           null::uuid as visit_id,
           null::uuid as vtid,
           p_period as tgl,
           coalesce(nullif(btrim(r.notes), ''), 'Bonus Target Tim')::text as nama,
           1 as qty,
           0::numeric as net, 0::numeric as bahan, 0::numeric as lab, 0::numeric as overhead, 0::numeric as basis,
           null::text as mode,
           'team_target_flat'::text as tipe,
           r.bonus_value as nilai,
           round(r.bonus_value, 0) as fee,
           true as capai,
           'bonus'::text as detail_kind,
           null::uuid as last_receipt_id
    from public.clinic_bonus_rules r
    cross join klinik_metrik km
    join public.staff_compensation_profiles sp
      on sp.clinic_id = p_clinic and sp.is_active
     and (
       (r.staff_profile_id is not null and sp.id = r.staff_profile_id)
       or (r.staff_profile_id is null and (r.eligible_categories is null or sp.staff_category = any(r.eligible_categories)))
     )
    where r.clinic_id = p_clinic
      and r.is_active = true
      and r.rule_type = 'team_target_flat'
      and r.bonus_value > 0
      and km.total_kas >= r.target_idr
  ),
  -- Bonus 4: recall_arrival_flat dari clinic_bonus_rules.
  bonus_recall_rule as (
    select sp.id as profile_id,
           null::uuid as visit_id,
           null::uuid as vtid,
           p_period as tgl,
           coalesce(nullif(btrim(r.notes), ''), 'Bonus Pasien Recall Datang')::text as nama,
           count(rd.visit_id)::int as qty,
           0::numeric as net, 0::numeric as bahan, 0::numeric as lab, 0::numeric as overhead, 0::numeric as basis,
           null::text as mode,
           'recall_arrival_flat'::text as tipe,
           r.bonus_value as nilai,
           round(count(rd.visit_id) * r.bonus_value, 0) as fee,
           true as capai,
           'bonus'::text as detail_kind,
           null::uuid as last_receipt_id
    from public.clinic_bonus_rules r
    join recall_datang rd on (not r.require_payment or rd.ada_pembayaran)
    join public.staff_compensation_profiles sp
      on sp.clinic_id = p_clinic and sp.is_active and sp.user_id = rd.recall_handled_by
     and (r.staff_profile_id is null or sp.id = r.staff_profile_id)
    where r.clinic_id = p_clinic
      and r.is_active = true
      and r.rule_type = 'recall_arrival_flat'
      and r.bonus_value > 0
    group by r.id, r.notes, r.bonus_value, sp.id
    having count(rd.visit_id) > 0
  ),
  -- Bonus 5: nominal_per_recall pada profil (cadangan bila klinik tidak memakai clinic_bonus_rules recall_arrival_flat).
  bonus_recall_profil as (
    select sp.id as profile_id,
           null::uuid as visit_id,
           null::uuid as vtid,
           p_period as tgl,
           'Fee Pasien Recall Datang'::text as nama,
           count(rd.visit_id)::int as qty,
           0::numeric as net, 0::numeric as bahan, 0::numeric as lab, 0::numeric as overhead, 0::numeric as basis,
           null::text as mode,
           'nominal_per_recall'::text as tipe,
           coalesce(nullif(sp.nominal_per_recall_idr, 0), sp.default_fee_value) as nilai,
           round(count(rd.visit_id) * coalesce(nullif(sp.nominal_per_recall_idr, 0), sp.default_fee_value), 0) as fee,
           true as capai,
           'bonus'::text as detail_kind,
           null::uuid as last_receipt_id
    from recall_datang rd
    join public.staff_compensation_profiles sp
      on sp.clinic_id = p_clinic and sp.is_active and sp.user_id = rd.recall_handled_by
    where rd.ada_pembayaran = true
      and (sp.nominal_per_recall_idr > 0 or (sp.default_fee_type = 'nominal_per_recall' and sp.default_fee_value > 0))
      and not exists (
        select 1 from public.clinic_bonus_rules r
        where r.clinic_id = p_clinic and r.is_active = true and r.rule_type = 'recall_arrival_flat'
          and (r.staff_profile_id is null or r.staff_profile_id = sp.id)
      )
    group by sp.id, sp.nominal_per_recall_idr, sp.default_fee_type, sp.default_fee_value
    having count(rd.visit_id) > 0
  )
  select a.profile_id, a.visit_id, a.vtid, a.tgl, a.nama, a.qty, a.net, a.bahan, a.lab, a.overhead, a.basis,
         a.mode, a.tipe, a.nilai,
         case when a.capai then a.fee else 0 end,
         a.capai, a.detail_kind, a.last_receipt_id
  from ambang a
  union all
  select b.profile_id, b.visit_id, b.vtid, b.tgl, b.nama, b.qty, b.net, b.bahan, b.lab, b.overhead, b.basis,
         b.mode, b.tipe, b.nilai, b.fee, b.capai, b.detail_kind, b.last_receipt_id
  from (
    select * from bonus_rev
    union all select * from bonus_profit
    union all select * from bonus_team_flat
    union all select * from bonus_recall_rule
    union all select * from bonus_recall_profil
  ) b
  where b.fee > 0;
end;
$$;

revoke all on function public.payroll_rincian(uuid, date) from public, anon, authenticated;

-- 4. Perbarui hitung_payroll_periode ------------------------------------------
create or replace function public.hitung_payroll_periode(p_period_month date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid uuid := public.get_user_clinic_id();
  v_period date := date_trunc('month', p_period_month)::date;
  v_end date := (date_trunc('month', p_period_month) + interval '1 month')::date;
  r public.payroll_runs;
  v_manual jsonb;
  v_koreksi_lintas jsonb := '[]'::jsonb;
begin
  if cid is null or public.get_user_role() is distinct from 'admin' then
    raise exception 'Hanya admin yang dapat menghitung penggajian' using errcode = '42501';
  end if;
  if p_period_month is null or v_period > date_trunc('month', now() at time zone 'Asia/Jakarta')::date then
    raise exception 'Periode tidak valid' using errcode = '22023';
  end if;

  insert into public.payroll_runs (clinic_id, period_month) values (cid, v_period) on conflict (clinic_id, period_month) do nothing;
  select * into r from public.payroll_runs where clinic_id = cid and period_month = v_period for update;
  if r.status <> 'draft' then
    raise exception 'Periode % sudah disetujui; tidak dapat dihitung ulang', to_char(v_period, 'YYYY-MM') using errcode = '22023';
  end if;

  -- Pertahankan bonus/potongan/catatan manual saat menghitung ulang.
  select coalesce(jsonb_object_agg(staff_profile_id::text, jsonb_build_object('b', manual_bonus_idr, 'd', manual_deduction_idr, 'n', notes)), '{}')
    into v_manual from public.payroll_items where payroll_run_id = r.id;
  delete from public.payroll_items where payroll_run_id = r.id;

  create temp table if not exists pg_temp._rincian_kv2 on commit drop as select * from public.payroll_rincian(cid, v_period) limit 0;
  truncate pg_temp._rincian_kv2;
  insert into pg_temp._rincian_kv2 select * from public.payroll_rincian(cid, v_period);

  insert into public.payroll_items (
    clinic_id, payroll_run_id, staff_profile_id, staff_name_snapshot, staff_category_snapshot,
    compensation_scheme_snapshot, base_salary_idr, fixed_allowance_idr, patient_count, treatment_count,
    gross_revenue_idr, total_modal_deducted_idr, net_fee_basis_idr, total_fee_idr, auto_bonus_idr,
    threshold_reached, manual_bonus_idr, manual_deduction_idr, notes
  )
  select cid, r.id, sp.id, sp.full_name, sp.staff_category, sp.compensation_scheme,
         case when sp.compensation_scheme = 'fee_saja' then 0 else sp.base_salary_idr end,
         case when sp.compensation_scheme = 'fee_saja' then 0 else sp.fixed_allowance_idr end,
         coalesce(x.pasien, 0),
         coalesce(x.tindakan, 0),
         coalesce(x.omzet, 0),
         coalesce(x.modal, 0),
         coalesce(x.basis, 0),
         coalesce(x.fee, 0),
         coalesce(x.auto_bonus, 0),
         coalesce(x.capai, true),
         coalesce((v_manual -> sp.id::text ->> 'b')::numeric, 0),
         coalesce((v_manual -> sp.id::text ->> 'd')::numeric, 0),
         v_manual -> sp.id::text ->> 'n'
  from public.staff_compensation_profiles sp
  left join (
    select d.staff_profile_id,
           count(distinct d.visit_id) filter (where d.detail_kind in ('tindakan', 'per_pasien'))::int as pasien,
           coalesce(sum(d.quantity) filter (where d.visit_treatment_id is not null), 0)::int as tindakan,
           coalesce(sum(d.harga_jual_net_idr), 0) as omzet,
           coalesce(sum(d.harga_jual_net_idr - d.basis_fee_idr), 0) as modal,
           coalesce(sum(d.basis_fee_idr), 0) as basis,
           coalesce(sum(d.fee_amount_idr) filter (where d.detail_kind <> 'bonus'), 0) as fee,
           coalesce(sum(d.fee_amount_idr) filter (where d.detail_kind = 'bonus'), 0) as auto_bonus,
           coalesce(bool_and(d.threshold_reached) filter (where d.detail_kind <> 'bonus'), true) as capai
    from pg_temp._rincian_kv2 d
    group by d.staff_profile_id
  ) x on x.staff_profile_id = sp.id
  where sp.clinic_id = cid and (sp.is_active or x.staff_profile_id is not null);

  insert into public.payroll_fee_details (
    clinic_id, payroll_item_id, visit_id, visit_treatment_id, visit_date, treatment_name, quantity,
    harga_jual_net_idr, biaya_bahan_idr, biaya_lab_idr, biaya_overhead_idr, basis_fee_idr,
    modal_mode_applied, fee_type_applied, fee_rate_applied, fee_amount_idr, detail_kind, payment_receipt_id
  )
  select cid, i.id, d.visit_id, d.visit_treatment_id, d.visit_date, d.treatment_name, d.quantity,
         d.harga_jual_net_idr, d.biaya_bahan_idr, d.biaya_lab_idr, d.biaya_overhead_idr, d.basis_fee_idr,
         d.modal_mode_applied, d.fee_type_applied, d.fee_rate_applied, d.fee_amount_idr, d.detail_kind, d.payment_receipt_id
  from pg_temp._rincian_kv2 d
  join public.payroll_items i on i.payroll_run_id = r.id and i.staff_profile_id = d.staff_profile_id;

  update public.payroll_runs set calculated_at = now(), calculated_by = auth.uid() where id = r.id;
  perform public.payroll_run_total(r.id);
  select * into r from public.payroll_runs where id = r.id;

  -- T3 · Daftar koreksi pembayaran negatif pada periode ini untuk tagihan yang fee-nya sudah dihitung di periode lalu.
  -- Tanpa nama pasien & tanpa data klinis agar admin dapat menyesuaikan lewat potongan manual bila perlu.
  with koreksi_pr as (
    select
      pr.payment_id,
      p.visit_id,
      max((pr.received_at at time zone 'Asia/Jakarta')::date) filter (where pr.source = 'koreksi') as tanggal,
      sum(pr.amount_idr)::numeric(14,2) as delta_idr
    from public.payment_receipts pr
    join public.payments p on p.id = pr.payment_id and p.clinic_id = cid
    where pr.clinic_id = cid
      and (pr.received_at at time zone 'Asia/Jakarta')::date >= v_period
      and (pr.received_at at time zone 'Asia/Jakarta')::date < v_end
    group by pr.payment_id, p.visit_id
    having sum(pr.amount_idr) < 0 and bool_or(pr.source = 'koreksi')
  ),
  koreksi_lintas as (
    select
      kp.payment_id,
      kp.tanggal,
      kp.delta_idr,
      staf.daftar as staf_terkait
    from koreksi_pr kp
    join lateral (
      select array_agg(distinct pi_prev.staff_name_snapshot order by pi_prev.staff_name_snapshot) as daftar
      from public.payroll_fee_details pfd_prev
      join public.payroll_items pi_prev
        on pi_prev.id = pfd_prev.payroll_item_id and pi_prev.clinic_id = cid
      join public.payroll_runs prun_prev
        on prun_prev.id = pi_prev.payroll_run_id and prun_prev.clinic_id = cid
      where pfd_prev.clinic_id = cid
        and prun_prev.period_month < v_period
        and (
          (kp.visit_id is not null and pfd_prev.visit_id = kp.visit_id)
          or exists (
            select 1 from public.payment_receipts pr_old
            where pr_old.id = pfd_prev.payment_receipt_id
              and pr_old.payment_id = kp.payment_id
          )
        )
    ) staf on staf.daftar is not null and array_length(staf.daftar, 1) > 0
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'payment_id',   kl.payment_id,
      'tanggal',      kl.tanggal,
      'delta_idr',    kl.delta_idr,
      'staf_terkait', to_jsonb(kl.staf_terkait)
    ) order by kl.tanggal desc, kl.payment_id
  ), '[]'::jsonb)
  into v_koreksi_lintas
  from koreksi_lintas kl;

  return jsonb_build_object(
    'payroll_run_id', r.id,
    'period_month', r.period_month,
    'status', r.status,
    'jumlah_staf', (select count(*) from public.payroll_items where payroll_run_id = r.id),
    'total_base_salary_idr', r.total_base_salary_idr,
    'total_fee_idr', r.total_fee_idr,
    'total_bonus_idr', r.total_bonus_idr,
    'total_deduction_idr', r.total_deduction_idr,
    'grand_total_idr', r.grand_total_idr,
    'ada_overhead_gaji', exists (
      select 1 from public.overhead_costs o
      where o.clinic_id = cid and coalesce(o.aktif, true)
        and (o.kategori ilike '%gaji%' or o.nama_biaya ilike '%gaji%')
    ),
    'koreksi_lintas_periode', v_koreksi_lintas
  );
end;
$$;

-- 5. Perbarui estimasi_fee_saya -----------------------------------------------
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

  select count(distinct d.visit_id) filter (where d.detail_kind in ('tindakan', 'per_pasien'))::int as pasien,
         coalesce(sum(d.quantity) filter (where d.visit_treatment_id is not null), 0)::int as tindakan,
         coalesce(sum(d.harga_jual_net_idr), 0) as omzet,
         coalesce(sum(d.fee_amount_idr) filter (where d.detail_kind <> 'bonus'), 0) as fee,
         coalesce(sum(d.fee_amount_idr) filter (where d.detail_kind = 'bonus'), 0) as bonus,
         coalesce(bool_and(d.threshold_reached) filter (where d.detail_kind <> 'bonus'), true) as capai
    into x
  from public.payroll_rincian(cid, v_period) d
  where d.staff_profile_id = sp.id;

  return jsonb_build_object(
    'period_month', v_period,
    'compensation_scheme', sp.compensation_scheme,
    'fee_basis', sp.fee_basis,
    'discount_policy', sp.discount_policy,
    'patient_count', x.pasien,
    'treatment_count', x.tindakan,
    'gross_revenue_idr', x.omzet,
    'estimated_fee_idr', x.fee,
    'estimated_bonus_idr', x.bonus,
    'min_revenue_threshold_idr', sp.min_revenue_threshold_idr,
    'threshold_reached', x.capai,
    'base_salary_idr', case when sp.compensation_scheme = 'fee_saja' then 0 else sp.base_salary_idr + sp.fixed_allowance_idr end
  );
end;
$$;

revoke all on function public.payroll_item_hitung(), public.payroll_run_total(uuid) from public, anon, authenticated;
revoke all on function public.hitung_payroll_periode(date), public.estimasi_fee_saya(date) from public, anon;
grant execute on function public.hitung_payroll_periode(date), public.estimasi_fee_saya(date) to authenticated;
