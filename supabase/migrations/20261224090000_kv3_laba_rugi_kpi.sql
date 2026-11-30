-- =============================================================================
-- KV3 · Keuangan v2 (Modul C): Laba Rugi Klinik Gigi (P&L) & KPI Kesehatan Klinik
-- -----------------------------------------------------------------------------
-- Mengikuti 3 Aturan Sumber Tunggal (SSOT) Ketua (LANJUTAN-1):
--   1. HPP Bahan (all-or-nothing per periode):
--      * Bila snapshot bahan (treatment_cost_snapshot.total_biaya_bahan) > 0:
--        HPP bahan = snapshot (basis_bahan = 'snapshot_tindakan'); pengeluaran
--        kategori 'Bahan & Alat Habis Pakai' dikeluarkan dari operasional &
--        ditampilkan hanya sebagai memo "Pembelian stok bahan".
--      * Bila snapshot = 0: HPP bahan = pengeluaran kategori 'Bahan & Alat Habis Pakai'
--        (basis_bahan = 'pengeluaran_stok' atau 'kosong' bila 0), dikeluarkan dari operasional.
--      * material_purchases tidak pernah ditambahkan ke beban P&L.
--   2. Biaya SDM (Jasa Medis Dokter, Gaji Tim, Bonus):
--      * Ada payroll_runs berstatus 'disetujui'/'dibayar' -> sumber 100% dari payroll
--        (basis_sdm = 'payroll_disetujui'), seluruh pengeluaran kategori 'Gaji'
--        (sumber apa pun) dikeluarkan dari operasional & menjadi memo.
--      * Tidak ada payroll disetujui tetapi ada pengeluaran 'Gaji' -> sumber dari
--        pengeluaran 'Gaji' (basis_sdm = 'pengeluaran_gaji'), dikeluarkan dari operasional.
--      * Hanya ada payroll 'draft' & pengeluaran 'Gaji' = 0 -> pakai payroll draft
--        dengan is_estimasi = true (basis_sdm = 'estimasi_payroll_draft').
--   3. Catatan basis untuk owner dalam bahasa awam tanpa istilah teknis.
--
-- Objek baru:
--   * Tabel public.clinic_kpi_thresholds (RLS khusus admin, audit tenant)
--   * RPC public.report_pnl(p_start date, p_end date)
--   * RPC public.report_kpi(p_start date, p_end date)
--   * RPC public.simpan_ambang_kpi(...)
-- =============================================================================

-- 1. Tabel ambang KPI per klinik ----------------------------------------------
create table if not exists public.clinic_kpi_thresholds (
  clinic_id                uuid primary key references public.clinics (id) on delete cascade,
  collection_ratio_min_pct numeric(5,2) not null default 98.00 check (collection_ratio_min_pct between 0 and 100),
  bahan_ratio_max_pct      numeric(5,2) not null default 8.00  check (bahan_ratio_max_pct between 0 and 100),
  lab_ratio_max_pct        numeric(5,2) not null default 10.00 check (lab_ratio_max_pct between 0 and 100),
  sdm_ratio_max_pct        numeric(5,2) not null default 45.00 check (sdm_ratio_max_pct between 0 and 100),
  overhead_ratio_max_pct   numeric(5,2) not null default 65.00 check (overhead_ratio_max_pct between 0 and 100),
  case_acceptance_min_pct  numeric(5,2) not null default 80.00 check (case_acceptance_min_pct between 0 and 100),
  aging_lancar_min_pct     numeric(5,2) not null default 75.00 check (aging_lancar_min_pct between 0 and 100),
  updated_by               uuid references public.users (id) on delete set null,
  updated_at               timestamptz not null default now()
);

drop trigger if exists zz_audit_tenant_relations on public.clinic_kpi_thresholds;
create trigger zz_audit_tenant_relations
  before insert or update on public.clinic_kpi_thresholds
  for each row execute function public.audit_tenant_relations();

alter table public.clinic_kpi_thresholds enable row level security;

revoke all on public.clinic_kpi_thresholds from anon, authenticated;
grant all on public.clinic_kpi_thresholds to service_role;
grant select on public.clinic_kpi_thresholds to authenticated;

drop policy if exists kpi_thresholds_admin_baca on public.clinic_kpi_thresholds;
create policy kpi_thresholds_admin_baca on public.clinic_kpi_thresholds
  for select to authenticated
  using (
    clinic_id = (select public.get_user_clinic_id())
    and (select public.get_user_role()) = 'admin'
  );

-- 2. RPC public.report_pnl ----------------------------------------------------
create or replace function public.report_pnl(
  p_start date default null,
  p_end   date default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cid                     uuid := public.get_user_clinic_id();
  v_role                  text := public.get_user_role();
  v_today                 date := (now() at time zone 'Asia/Jakarta')::date;
  v_end                   date := coalesce(p_end, v_today);
  v_start                 date := coalesce(p_start, date_trunc('month', v_end)::date);
  v_month_start           date := date_trunc('month', v_start)::date;
  v_month_end             date := date_trunc('month', v_end)::date;

  -- Pendapatan
  v_uang_masuk            numeric(14,2) := 0;
  v_total_tagihan         numeric(14,2) := 0;

  -- HPP Bahan & Lab
  v_bahan_snapshot        numeric(14,2) := 0;
  v_bahan_expense         numeric(14,2) := 0;
  v_hpp_bahan             numeric(14,2) := 0;
  v_basis_bahan           text := 'kosong';
  v_memo_bahan            numeric(14,2) := 0;

  v_hpp_lab               numeric(14,2) := 0;
  v_memo_lab_belum        numeric(14,2) := 0;

  v_total_hpp             numeric(14,2) := 0;
  v_laba_kotor            numeric(14,2) := 0;
  v_laba_kotor_pct        numeric(6,2)  := 0;

  -- SDM
  v_expense_gaji          numeric(14,2) := 0;
  v_ada_payroll_ok        boolean := false;
  v_ada_payroll_draft     boolean := false;
  v_payroll_draft_total   numeric(14,2) := 0;
  v_jasa_dokter           numeric(14,2) := 0;
  v_gaji_tim              numeric(14,2) := 0;
  v_bonus_sdm             numeric(14,2) := 0;
  v_total_sdm             numeric(14,2) := 0;
  v_basis_sdm             text := 'kosong';
  v_is_estimasi           boolean := false;
  v_memo_gaji             numeric(14,2) := 0;
  v_memo_draft            numeric(14,2) := 0;

  -- Operasional
  v_total_opex            numeric(14,2) := 0;
  v_opex_kategori         jsonb := '[]'::jsonb;

  -- Laba bersih
  v_laba_bersih           numeric(14,2) := 0;
  v_margin_bersih_pct     numeric(6,2)  := 0;

  -- Catatan basis bahasa awam
  v_catatan               text[] := array[]::text[];
begin
  if cid is null or v_role is distinct from 'admin' then
    raise exception 'Hanya admin yang dapat mengakses laporan laba rugi' using errcode = '42501';
  end if;

  if v_start > v_end then
    raise exception 'Tanggal mulai tidak boleh lebih besar dari tanggal akhir' using errcode = '22023';
  end if;

  -- 1) Pendapatan: uang masuk aktual (payment_receipts) & pembanding tagihan.
  select coalesce(sum(pr.amount_idr), 0)::numeric(14,2)
  into v_uang_masuk
  from public.payment_receipts pr
  where pr.clinic_id = cid
    and (pr.received_at at time zone 'Asia/Jakarta')::date between v_start and v_end;

  select coalesce(sum(p.total_bayar), 0)::numeric(14,2)
  into v_total_tagihan
  from public.payments p
  where p.clinic_id = cid
    and coalesce(p.status_pembayaran, 'pending') <> 'cancelled'
    and (coalesce(p.tanggal_pembayaran, p.created_at) at time zone 'Asia/Jakarta')::date between v_start and v_end;

  -- 2) HPP Bahan (aturan all-or-nothing per periode).
  select coalesce(sum(s.total_biaya_bahan), 0)::numeric(14,2)
  into v_bahan_snapshot
  from public.treatment_cost_snapshot s
  join public.visit_treatments vt on vt.id = s.visit_treatment_id
  join public.visits v on v.id = vt.visit_id
  where v.clinic_id = cid
    and v.deleted_at is null
    and coalesce(v.status, '') <> 'cancelled'
    and v.tanggal_kunjungan between v_start and v_end;

  select coalesce(sum(e.jumlah), 0)::numeric(14,2)
  into v_bahan_expense
  from public.expenses e
  where e.clinic_id = cid
    and e.tanggal_expense between v_start and v_end
    and e.kategori = 'Bahan & Alat Habis Pakai';

  if v_bahan_snapshot > 0 then
    v_hpp_bahan   := v_bahan_snapshot;
    v_basis_bahan := 'snapshot_tindakan';
    v_memo_bahan  := v_bahan_expense;
  elsif v_bahan_expense > 0 then
    v_hpp_bahan   := v_bahan_expense;
    v_basis_bahan := 'pengeluaran_stok';
    v_memo_bahan  := 0;
  else
    v_hpp_bahan   := 0;
    v_basis_bahan := 'kosong';
    v_memo_bahan  := 0;
  end if;

  -- 3) HPP Laboratorium Gigi (pengeluaran tercatat) + memo order lab belum dicatat.
  select coalesce(sum(e.jumlah), 0)::numeric(14,2)
  into v_hpp_lab
  from public.expenses e
  where e.clinic_id = cid
    and e.tanggal_expense between v_start and v_end
    and (e.kategori = 'Lab Gigi' or coalesce(e.sumber, 'manual') = 'lab_gigi');

  select coalesce(sum(o.lab_cost_idr), 0)::numeric(14,2)
  into v_memo_lab_belum
  from public.dental_lab_orders o
  where o.clinic_id = cid
    and o.status <> 'batal'
    and o.expense_id is null
    and (coalesce(o.sent_at, o.created_at) at time zone 'Asia/Jakarta')::date between v_start and v_end;

  v_total_hpp  := v_hpp_bahan + v_hpp_lab;
  v_laba_kotor := v_uang_masuk - v_total_hpp;
  v_laba_kotor_pct := case
    when v_uang_masuk > 0 then round((v_laba_kotor / v_uang_masuk) * 100, 2)
    else 0::numeric
  end;

  -- 4) Biaya SDM (payroll disetujui vs pengeluaran Gaji vs perkiraan draft).
  select coalesce(sum(e.jumlah), 0)::numeric(14,2)
  into v_expense_gaji
  from public.expenses e
  where e.clinic_id = cid
    and e.tanggal_expense between v_start and v_end
    and (e.kategori = 'Gaji' or coalesce(e.sumber, 'manual') = 'penggajian');

  select exists (
    select 1 from public.payroll_runs pr
    where pr.clinic_id = cid
      and pr.period_month between v_month_start and v_month_end
      and pr.status in ('disetujui', 'dibayar')
  ) into v_ada_payroll_ok;

  select count(*) > 0, coalesce(sum(pr.grand_total_idr), 0)::numeric(14,2)
  into v_ada_payroll_draft, v_payroll_draft_total
  from public.payroll_runs pr
  where pr.clinic_id = cid
    and pr.period_month between v_month_start and v_month_end
    and pr.status = 'draft';

  if v_ada_payroll_ok then
    v_basis_sdm   := 'payroll_disetujui';
    v_is_estimasi := false;
    v_memo_gaji   := v_expense_gaji;
    v_memo_draft  := v_payroll_draft_total;

    select
      coalesce(sum(pi.base_salary_idr + pi.fixed_allowance_idr + pi.total_fee_idr)
               filter (where pi.staff_category_snapshot = 'dokter'), 0)::numeric(14,2),
      coalesce(sum(pi.base_salary_idr + pi.fixed_allowance_idr + pi.total_fee_idr)
               filter (where pi.staff_category_snapshot <> 'dokter'), 0)::numeric(14,2),
      coalesce(sum(pi.net_payout_idr), 0)::numeric(14,2)
    into v_jasa_dokter, v_gaji_tim, v_total_sdm
    from public.payroll_items pi
    join public.payroll_runs pr on pr.id = pi.payroll_run_id
    where pr.clinic_id = cid
      and pr.period_month between v_month_start and v_month_end
      and pr.status in ('disetujui', 'dibayar');

    v_bonus_sdm := v_total_sdm - v_jasa_dokter - v_gaji_tim;
  elsif v_expense_gaji > 0 then
    v_basis_sdm   := 'pengeluaran_gaji';
    v_is_estimasi := false;
    v_jasa_dokter := 0;
    v_gaji_tim    := v_expense_gaji;
    v_bonus_sdm   := 0;
    v_total_sdm   := v_expense_gaji;
    v_memo_gaji   := 0;
    v_memo_draft  := v_payroll_draft_total;
  elsif v_ada_payroll_draft then
    v_basis_sdm   := 'estimasi_payroll_draft';
    v_is_estimasi := true;
    v_memo_gaji   := 0;
    v_memo_draft  := 0;

    select
      coalesce(sum(pi.base_salary_idr + pi.fixed_allowance_idr + pi.total_fee_idr)
               filter (where pi.staff_category_snapshot = 'dokter'), 0)::numeric(14,2),
      coalesce(sum(pi.base_salary_idr + pi.fixed_allowance_idr + pi.total_fee_idr)
               filter (where pi.staff_category_snapshot <> 'dokter'), 0)::numeric(14,2),
      coalesce(sum(pi.net_payout_idr), 0)::numeric(14,2)
    into v_jasa_dokter, v_gaji_tim, v_total_sdm
    from public.payroll_items pi
    join public.payroll_runs pr on pr.id = pi.payroll_run_id
    where pr.clinic_id = cid
      and pr.period_month between v_month_start and v_month_end
      and pr.status = 'draft';

    v_bonus_sdm := v_total_sdm - v_jasa_dokter - v_gaji_tim;
  else
    v_basis_sdm   := 'kosong';
    v_is_estimasi := false;
  end if;

  -- 5) Sewa & Biaya Operasional (kecualikan Bahan, Lab Gigi, Gaji, dan sumber penggajian/lab_gigi).
  with opex as (
    select
      coalesce(nullif(btrim(e.kategori::text), ''), 'Lainnya') as kategori,
      coalesce(sum(e.jumlah), 0)::numeric(14,2) as jumlah_idr
    from public.expenses e
    where e.clinic_id = cid
      and e.tanggal_expense between v_start and v_end
      and e.kategori not in ('Bahan & Alat Habis Pakai', 'Lab Gigi', 'Gaji')
      and coalesce(e.sumber, 'manual') not in ('penggajian', 'lab_gigi')
    group by 1
  )
  select
    coalesce(sum(o.jumlah_idr), 0)::numeric(14,2),
    coalesce(
      jsonb_agg(
        jsonb_build_object('kategori', o.kategori, 'jumlah_idr', o.jumlah_idr)
        order by o.jumlah_idr desc, o.kategori asc
      ),
      '[]'::jsonb
    )
  into v_total_opex, v_opex_kategori
  from opex o;

  -- 6) Laba Bersih Owner.
  v_laba_bersih := v_laba_kotor - v_total_sdm - v_total_opex;
  v_margin_bersih_pct := case
    when v_uang_masuk > 0 then round((v_laba_bersih / v_uang_masuk) * 100, 2)
    else 0::numeric
  end;

  -- 7) Susun catatan basis dalam bahasa awam (tanpa istilah teknis).
  v_catatan := array_append(
    v_catatan,
    'Pendapatan dihitung dari uang yang benar-benar sudah diterima klinik pada periode ini (basis kas), bukan sekadar total tagihan yang belum tentu lunas.'
  );

  if v_basis_bahan = 'snapshot_tindakan' then
    v_catatan := array_append(
      v_catatan,
      'Biaya bahan dihitung dari pemakaian bahan per tindakan yang dikerjakan pada periode ini (basis tindakan). Pembelian stok bahan di catatan pengeluaran ditampilkan terpisah sebagai informasi saja agar tidak dihitung dua kali.'
    );
  elsif v_basis_bahan = 'pengeluaran_stok' then
    v_catatan := array_append(
      v_catatan,
      'Belum ada catatan pemakaian bahan per tindakan pada periode ini, sehingga biaya bahan diambil dari catatan pembelian bahan di pengeluaran.'
    );
  else
    v_catatan := array_append(
      v_catatan,
      'Belum ada catatan pemakaian bahan maupun pembelian stok bahan pada periode ini.'
    );
  end if;

  if v_basis_sdm = 'payroll_disetujui' then
    v_catatan := array_append(
      v_catatan,
      'Biaya jasa dokter, gaji tim, dan bonus diambil dari daftar penggajian yang sudah disetujui. Catatan pengeluaran berkategori Gaji ditampilkan terpisah sebagai informasi saja agar tidak dihitung dua kali.'
    );
  elsif v_basis_sdm = 'pengeluaran_gaji' then
    v_catatan := array_append(
      v_catatan,
      'Belum ada daftar penggajian yang disetujui pada periode ini, sehingga biaya tim diambil dari catatan pengeluaran berkategori Gaji.'
    );
  elsif v_basis_sdm = 'estimasi_payroll_draft' then
    v_catatan := array_append(
      v_catatan,
      'Biaya jasa dokter dan gaji tim masih berupa perkiraan dari draf penggajian yang belum disetujui.'
    );
  else
    v_catatan := array_append(
      v_catatan,
      'Belum ada catatan penggajian maupun pengeluaran gaji pada periode ini.'
    );
  end if;

  v_catatan := array_append(
    v_catatan,
    'Biaya laboratorium gigi diambil dari pengeluaran lab yang sudah tercatat. Order lab yang belum dicatat pembayarannya ditampilkan terpisah sebagai informasi tagihan berjalan.'
  );

  if v_basis_sdm in ('payroll_disetujui', 'estimasi_payroll_draft')
     and (v_start <> v_month_start or v_end <> (v_month_end + interval '1 month' - interval '1 day')::date) then
    v_catatan := array_append(
      v_catatan,
      'Periode laporan tidak mencakup bulan penuh; angka penggajian tetap dihitung berdasarkan periode bulanan penuh.'
    );
  end if;

  return jsonb_build_object(
    'periode', jsonb_build_object(
      'start_date', v_start,
      'end_date',   v_end
    ),
    'pendapatan', jsonb_build_object(
      'uang_masuk_idr',            v_uang_masuk,
      'total_tagihan_idr',         v_total_tagihan,
      'selisih_tagihan_vs_kas_idr', (v_total_tagihan - v_uang_masuk)::numeric(14,2)
    ),
    'hpp', jsonb_build_object(
      'bahan_idr',     v_hpp_bahan,
      'basis_bahan',   v_basis_bahan,
      'lab_gigi_idr',  v_hpp_lab,
      'total_hpp_idr', v_total_hpp
    ),
    'laba_kotor_idr',    v_laba_kotor,
    'laba_kotor_persen', v_laba_kotor_pct,
    'sdm', jsonb_build_object(
      'jasa_medis_dokter_idr', v_jasa_dokter,
      'gaji_tim_idr',          v_gaji_tim,
      'bonus_penyesuaian_idr', v_bonus_sdm,
      'total_sdm_idr',         v_total_sdm,
      'basis_sdm',             v_basis_sdm,
      'is_estimasi',           v_is_estimasi
    ),
    'operasional', jsonb_build_object(
      'total_operasional_idr', v_total_opex,
      'per_kategori',          v_opex_kategori
    ),
    'laba_bersih_owner_idr', v_laba_bersih,
    'margin_bersih_persen',  v_margin_bersih_pct,
    'memo', jsonb_build_object(
      'pembelian_stok_bahan_idr',   v_memo_bahan,
      'pengeluaran_gaji_idr',       v_memo_gaji,
      'payroll_draft_idr',          v_memo_draft,
      'order_lab_belum_dicatat_idr', v_memo_lab_belum
    ),
    'catatan_basis', to_jsonb(v_catatan)
  );
end;
$$;

-- 3. RPC public.report_kpi ----------------------------------------------------
create or replace function public.report_kpi(
  p_start date default null,
  p_end   date default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cid         uuid := public.get_user_clinic_id();
  v_role      text := public.get_user_role();
  v_today     date := (now() at time zone 'Asia/Jakarta')::date;
  v_end       date := coalesce(p_end, v_today);
  v_start     date := coalesce(p_start, date_trunc('month', v_end)::date);

  -- Ambang KPI (default atau kustom klinik)
  v_t_coll    numeric(5,2) := 98.00;
  v_t_bahan   numeric(5,2) := 8.00;
  v_t_lab     numeric(5,2) := 10.00;
  v_t_sdm     numeric(5,2) := 45.00;
  v_t_over    numeric(5,2) := 65.00;
  v_t_case    numeric(5,2) := 80.00;
  v_t_aging   numeric(5,2) := 75.00;

  -- Sumber P&L & AR Aging
  v_pnl       jsonb;
  v_ar        jsonb;

  v_uang_masuk    numeric(14,2) := 0;
  v_total_tagihan numeric(14,2) := 0;
  v_hpp_bahan     numeric(14,2) := 0;
  v_hpp_lab       numeric(14,2) := 0;
  v_total_sdm     numeric(14,2) := 0;
  v_total_opex    numeric(14,2) := 0;
  v_total_beban   numeric(14,2) := 0;

  v_case_total    int := 0;
  v_case_accepted int := 0;

  v_piutang_total numeric(14,2) := 0;
  v_piutang_0_30  numeric(14,2) := 0;

  -- Nilai & lampu 7 KPI
  v_n_coll    numeric(6,2); v_l_coll  text;
  v_n_bahan   numeric(6,2); v_l_bahan text;
  v_n_lab     numeric(6,2); v_l_lab   text;
  v_n_sdm     numeric(6,2); v_l_sdm   text;
  v_n_over    numeric(6,2); v_l_over  text;
  v_n_case    numeric(6,2); v_l_case  text;
  v_n_aging   numeric(6,2); v_l_aging text;
  v_ket_aging text;

  v_acuan     constant text := 'Acuan umum klinik gigi, sesuaikan dengan skala dan karakter klinik Anda.';
begin
  if cid is null or v_role is distinct from 'admin' then
    raise exception 'Hanya admin yang dapat mengakses laporan KPI klinik' using errcode = '42501';
  end if;

  if v_start > v_end then
    raise exception 'Tanggal mulai tidak boleh lebih besar dari tanggal akhir' using errcode = '22023';
  end if;

  select
    coalesce(t.collection_ratio_min_pct, 98.00),
    coalesce(t.bahan_ratio_max_pct,      8.00),
    coalesce(t.lab_ratio_max_pct,        10.00),
    coalesce(t.sdm_ratio_max_pct,        45.00),
    coalesce(t.overhead_ratio_max_pct,   65.00),
    coalesce(t.case_acceptance_min_pct,  80.00),
    coalesce(t.aging_lancar_min_pct,     75.00)
  into v_t_coll, v_t_bahan, v_t_lab, v_t_sdm, v_t_over, v_t_case, v_t_aging
  from public.clinic_kpi_thresholds t
  where t.clinic_id = cid;

  if not found then
    v_t_coll  := 98.00;
    v_t_bahan := 8.00;
    v_t_lab   := 10.00;
    v_t_sdm   := 45.00;
    v_t_over  := 65.00;
    v_t_case  := 80.00;
    v_t_aging := 75.00;
  end if;

  v_pnl := public.report_pnl(v_start, v_end);
  v_ar  := public.report_ar_aging(v_end);

  v_uang_masuk    := coalesce((v_pnl -> 'pendapatan' ->> 'uang_masuk_idr')::numeric, 0);
  v_total_tagihan := coalesce((v_pnl -> 'pendapatan' ->> 'total_tagihan_idr')::numeric, 0);
  v_hpp_bahan     := coalesce((v_pnl -> 'hpp' ->> 'bahan_idr')::numeric, 0);
  v_hpp_lab       := coalesce((v_pnl -> 'hpp' ->> 'lab_gigi_idr')::numeric, 0);
  v_total_sdm     := coalesce((v_pnl -> 'sdm' ->> 'total_sdm_idr')::numeric, 0);
  v_total_opex    := coalesce((v_pnl -> 'operasional' ->> 'total_operasional_idr')::numeric, 0);
  v_total_beban   := v_hpp_bahan + v_hpp_lab + v_total_sdm + v_total_opex;

  -- 1) Collection Ratio (min, kuning >= target - 5)
  if v_total_tagihan > 0 then
    v_n_coll := round((v_uang_masuk / v_total_tagihan) * 100, 2);
    v_l_coll := case
      when v_n_coll >= v_t_coll then 'hijau'
      when v_n_coll >= greatest(v_t_coll - 5, 0) then 'kuning'
      else 'merah'
    end;
  else
    v_n_coll := null;
    v_l_coll := 'netral';
  end if;

  -- 2) Rasio Biaya Bahan (max, kuning <= target + 3)
  if v_uang_masuk > 0 then
    v_n_bahan := round((v_hpp_bahan / v_uang_masuk) * 100, 2);
    v_l_bahan := case
      when v_n_bahan <= v_t_bahan then 'hijau'
      when v_n_bahan <= v_t_bahan + 3 then 'kuning'
      else 'merah'
    end;
  else
    v_n_bahan := null;
    v_l_bahan := 'netral';
  end if;

  -- 3) Rasio Biaya Lab Gigi (max, kuning <= target + 3)
  if v_uang_masuk > 0 then
    v_n_lab := round((v_hpp_lab / v_uang_masuk) * 100, 2);
    v_l_lab := case
      when v_n_lab <= v_t_lab then 'hijau'
      when v_n_lab <= v_t_lab + 3 then 'kuning'
      else 'merah'
    end;
  else
    v_n_lab := null;
    v_l_lab := 'netral';
  end if;

  -- 4) Rasio Biaya Dokter & Tim (max, kuning <= target + 5)
  if v_uang_masuk > 0 then
    v_n_sdm := round((v_total_sdm / v_uang_masuk) * 100, 2);
    v_l_sdm := case
      when v_n_sdm <= v_t_sdm then 'hijau'
      when v_n_sdm <= v_t_sdm + 5 then 'kuning'
      else 'merah'
    end;
  else
    v_n_sdm := null;
    v_l_sdm := 'netral';
  end if;

  -- 5) Rasio Total Beban Klinik / Overhead (max, kuning <= target + 10)
  if v_uang_masuk > 0 then
    v_n_over := round((v_total_beban / v_uang_masuk) * 100, 2);
    v_l_over := case
      when v_n_over <= v_t_over then 'hijau'
      when v_n_over <= v_t_over + 10 then 'kuning'
      else 'merah'
    end;
  else
    v_n_over := null;
    v_l_over := 'netral';
  end if;

  -- 6) Tingkat Persetujuan Paket / Case Acceptance (min, kuning >= target - 10)
  select
    count(*) filter (where c.status <> 'draft')::int,
    count(*) filter (where c.status in ('disetujui', 'berjalan', 'selesai'))::int
  into v_case_total, v_case_accepted
  from public.treatment_plan_cases c
  where c.clinic_id = cid
    and (c.created_at at time zone 'Asia/Jakarta')::date between v_start and v_end;

  if v_case_total > 0 then
    v_n_case := round((v_case_accepted::numeric / v_case_total::numeric) * 100, 2);
    v_l_case := case
      when v_n_case >= v_t_case then 'hijau'
      when v_n_case >= greatest(v_t_case - 10, 0) then 'kuning'
      else 'merah'
    end;
  else
    v_n_case := null;
    v_l_case := 'netral';
  end if;

  -- 7) Piutang Lancar 0-30 Hari (min, kuning >= target - 15; bila piutang = 0 -> 100% hijau)
  v_piutang_total := coalesce((v_ar -> 'ringkasan' ->> 'total_piutang_idr')::numeric, 0);
  v_piutang_0_30  := coalesce((v_ar -> 'buckets' -> '0-30' ->> 'total_idr')::numeric, 0);

  if v_piutang_total = 0 then
    v_n_aging   := 100.00;
    v_l_aging   := 'hijau';
    v_ket_aging := 'Tidak ada piutang tertunggak pada akhir periode ini.';
  else
    v_n_aging := round((v_piutang_0_30 / v_piutang_total) * 100, 2);
    v_l_aging := case
      when v_n_aging >= v_t_aging then 'hijau'
      when v_n_aging >= greatest(v_t_aging - 15, 0) then 'kuning'
      else 'merah'
    end;
    v_ket_aging := 'Porsi piutang yang umurnya masih 0–30 hari dibanding seluruh piutang berjalan.';
  end if;

  return jsonb_build_object(
    'periode', jsonb_build_object(
      'start_date', v_start,
      'end_date',   v_end
    ),
    'ambang', jsonb_build_object(
      'collection_ratio_min_pct', v_t_coll,
      'bahan_ratio_max_pct',      v_t_bahan,
      'lab_ratio_max_pct',        v_t_lab,
      'sdm_ratio_max_pct',        v_t_sdm,
      'overhead_ratio_max_pct',   v_t_over,
      'case_acceptance_min_pct',  v_t_case,
      'aging_lancar_min_pct',     v_t_aging
    ),
    'indikator', jsonb_build_array(
      jsonb_build_object(
        'kode',          'collection_ratio',
        'label',         'Rasio Uang Masuk',
        'nilai_persen',  v_n_coll,
        'target_persen', v_t_coll,
        'arah',          'min',
        'status_lampu',  v_l_coll,
        'penjelasan',    'Persentase uang yang berhasil diterima dibandingkan total tagihan periode ini.',
        'catatan_acuan', v_acuan
      ),
      jsonb_build_object(
        'kode',          'rasio_bahan',
        'label',         'Rasio Biaya Bahan',
        'nilai_persen',  v_n_bahan,
        'target_persen', v_t_bahan,
        'arah',          'max',
        'status_lampu',  v_l_bahan,
        'penjelasan',    'Persentase biaya bahan habis pakai terhadap total uang masuk klinik.',
        'catatan_acuan', v_acuan
      ),
      jsonb_build_object(
        'kode',          'rasio_lab',
        'label',         'Rasio Biaya Lab Gigi',
        'nilai_persen',  v_n_lab,
        'target_persen', v_t_lab,
        'arah',          'max',
        'status_lampu',  v_l_lab,
        'penjelasan',    'Persentase biaya laboratorium gigi terhadap total uang masuk klinik.',
        'catatan_acuan', v_acuan
      ),
      jsonb_build_object(
        'kode',          'rasio_sdm',
        'label',         'Rasio Biaya Dokter & Tim',
        'nilai_persen',  v_n_sdm,
        'target_persen', v_t_sdm,
        'arah',          'max',
        'status_lampu',  v_l_sdm,
        'penjelasan',    'Persentase jasa dokter, gaji tim, dan bonus terhadap total uang masuk klinik.',
        'catatan_acuan', v_acuan
      ),
      jsonb_build_object(
        'kode',          'rasio_overhead',
        'label',         'Rasio Total Beban Klinik',
        'nilai_persen',  v_n_over,
        'target_persen', v_t_over,
        'arah',          'max',
        'status_lampu',  v_l_over,
        'penjelasan',    'Persentase seluruh beban klinik (bahan, lab, dokter & tim, serta sewa dan operasional) terhadap total uang masuk.',
        'catatan_acuan', v_acuan
      ),
      jsonb_build_object(
        'kode',          'case_acceptance',
        'label',         'Tingkat Persetujuan Paket',
        'nilai_persen',  v_n_case,
        'target_persen', v_t_case,
        'arah',          'min',
        'status_lampu',  v_l_case,
        'penjelasan',    'Persentase rencana perawatan bertahap yang disetujui pasien dari seluruh rencana yang ditawarkan.',
        'catatan_acuan', v_acuan
      ),
      jsonb_build_object(
        'kode',          'komposisi_aging_lancar',
        'label',         'Piutang Lancar (0–30 Hari)',
        'nilai_persen',  v_n_aging,
        'target_persen', v_t_aging,
        'arah',          'min',
        'status_lampu',  v_l_aging,
        'penjelasan',    v_ket_aging,
        'catatan_acuan', v_acuan
      )
    ),
    'ringkasan_paket', jsonb_build_object(
      'ditawarkan', v_case_total,
      'disetujui',  v_case_accepted
    ),
    'ringkasan_piutang', jsonb_build_object(
      'total_piutang_idr', v_piutang_total,
      'lancar_0_30_idr',   v_piutang_0_30
    ),
    'is_sdm_estimasi', coalesce((v_pnl -> 'sdm' ->> 'is_estimasi')::boolean, false)
  );
end;
$$;

-- 4. RPC public.simpan_ambang_kpi ---------------------------------------------
create or replace function public.simpan_ambang_kpi(
  p_collection_ratio_min_pct numeric default 98.00,
  p_bahan_ratio_max_pct      numeric default 8.00,
  p_lab_ratio_max_pct        numeric default 10.00,
  p_sdm_ratio_max_pct        numeric default 45.00,
  p_overhead_ratio_max_pct   numeric default 65.00,
  p_case_acceptance_min_pct  numeric default 80.00,
  p_aging_lancar_min_pct     numeric default 75.00
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid   uuid := public.get_user_clinic_id();
  v_row public.clinic_kpi_thresholds;
  v_val numeric;
begin
  if cid is null or public.get_user_role() is distinct from 'admin' then
    raise exception 'Hanya admin yang dapat mengubah ambang KPI klinik' using errcode = '42501';
  end if;

  foreach v_val in array array[
    p_collection_ratio_min_pct,
    p_bahan_ratio_max_pct,
    p_lab_ratio_max_pct,
    p_sdm_ratio_max_pct,
    p_overhead_ratio_max_pct,
    p_case_acceptance_min_pct,
    p_aging_lancar_min_pct
  ] loop
    if v_val is null or v_val::text in ('NaN', 'Infinity', '-Infinity') or v_val < 0 or v_val > 100 then
      raise exception 'Nilai ambang KPI harus berada di antara 0 sampai 100 persen' using errcode = '22023';
    end if;
  end loop;

  insert into public.clinic_kpi_thresholds (
    clinic_id,
    collection_ratio_min_pct,
    bahan_ratio_max_pct,
    lab_ratio_max_pct,
    sdm_ratio_max_pct,
    overhead_ratio_max_pct,
    case_acceptance_min_pct,
    aging_lancar_min_pct,
    updated_by,
    updated_at
  ) values (
    cid,
    round(p_collection_ratio_min_pct, 2),
    round(p_bahan_ratio_max_pct, 2),
    round(p_lab_ratio_max_pct, 2),
    round(p_sdm_ratio_max_pct, 2),
    round(p_overhead_ratio_max_pct, 2),
    round(p_case_acceptance_min_pct, 2),
    round(p_aging_lancar_min_pct, 2),
    auth.uid(),
    now()
  )
  on conflict (clinic_id) do update set
    collection_ratio_min_pct = excluded.collection_ratio_min_pct,
    bahan_ratio_max_pct      = excluded.bahan_ratio_max_pct,
    lab_ratio_max_pct        = excluded.lab_ratio_max_pct,
    sdm_ratio_max_pct        = excluded.sdm_ratio_max_pct,
    overhead_ratio_max_pct   = excluded.overhead_ratio_max_pct,
    case_acceptance_min_pct  = excluded.case_acceptance_min_pct,
    aging_lancar_min_pct     = excluded.aging_lancar_min_pct,
    updated_by               = excluded.updated_by,
    updated_at               = excluded.updated_at
  returning * into v_row;

  insert into public.audit_logs (
    user_id, user_role, clinic_id, module, action, new_value, risk_level
  ) values (
    auth.uid(),
    'admin',
    cid,
    'FINANCE',
    'KPI_THRESHOLDS_UPDATED',
    jsonb_build_object(
      'collection_ratio_min_pct', v_row.collection_ratio_min_pct,
      'bahan_ratio_max_pct',      v_row.bahan_ratio_max_pct,
      'lab_ratio_max_pct',        v_row.lab_ratio_max_pct,
      'sdm_ratio_max_pct',        v_row.sdm_ratio_max_pct,
      'overhead_ratio_max_pct',   v_row.overhead_ratio_max_pct,
      'case_acceptance_min_pct',  v_row.case_acceptance_min_pct,
      'aging_lancar_min_pct',     v_row.aging_lancar_min_pct
    ),
    'LOW'
  );

  return jsonb_build_object(
    'clinic_id',                v_row.clinic_id,
    'collection_ratio_min_pct', v_row.collection_ratio_min_pct,
    'bahan_ratio_max_pct',      v_row.bahan_ratio_max_pct,
    'lab_ratio_max_pct',        v_row.lab_ratio_max_pct,
    'sdm_ratio_max_pct',        v_row.sdm_ratio_max_pct,
    'overhead_ratio_max_pct',   v_row.overhead_ratio_max_pct,
    'case_acceptance_min_pct',  v_row.case_acceptance_min_pct,
    'aging_lancar_min_pct',     v_row.aging_lancar_min_pct,
    'updated_at',               v_row.updated_at
  );
end;
$$;

-- 5. Hak akses fungsi ---------------------------------------------------------
revoke all on function
  public.report_pnl(date, date),
  public.report_kpi(date, date),
  public.simpan_ambang_kpi(numeric, numeric, numeric, numeric, numeric, numeric, numeric)
from public, anon;

grant execute on function
  public.report_pnl(date, date),
  public.report_kpi(date, date),
  public.simpan_ambang_kpi(numeric, numeric, numeric, numeric, numeric, numeric, numeric)
to authenticated;
