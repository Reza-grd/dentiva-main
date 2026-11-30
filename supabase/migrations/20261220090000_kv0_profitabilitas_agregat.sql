-- =============================================================================
-- KV0 · Keuangan v2: Laporan Profitabilitas Agregat untuk Admin
-- -----------------------------------------------------------------------------
-- Masalah lama: costingService.getProfitabilityReport membaca langsung tabel
-- visits & visit_treatments yang diblokir RLS untuk admin (anti-PHI).
-- Solusi: RPC SECURITY DEFINER (set search_path = '') khusus admin yang hanya
-- mengembalikan agregat profitabilitas per tindakan dan ringkasan klinik
-- sendiri, tanpa data klinis / PHI pasien.
-- =============================================================================

create or replace function public.report_profitability_summary(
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
  cid     uuid := public.get_user_clinic_id();
  v_role  text := public.get_user_role();
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_start date := coalesce(p_start, date_trunc('month', v_today)::date);
  v_end   date := coalesce(p_end, v_today);
  v_ringkasan    jsonb;
  v_per_tindakan jsonb;
begin
  -- Hanya admin klinik aktif yang boleh mengakses laporan profitabilitas agregat.
  if cid is null or v_role is distinct from 'admin' then
    raise exception 'Hanya admin yang dapat mengakses laporan profitabilitas' using errcode = '42501';
  end if;

  if v_start > v_end then
    raise exception 'Tanggal mulai tidak boleh lebih besar dari tanggal akhir' using errcode = '22023';
  end if;

  -- Agregasi dilakukan di server (bahasa plpgsql agar aman pada smoke baseline sintetis).
  with baris as (
    select
      vt.treatment_id,
      coalesce(t.nama_treatment, 'Tindakan Lainnya')::text as nama_treatment,
      coalesce(t.kategori, 'Lainnya')::text                as kategori,
      coalesce(vt.quantity, 1)::int                        as qty,
      coalesce(s.harga_jual_saat_itu, 0)::numeric(14,2)    as harga_jual,
      coalesce(s.total_biaya_bahan, 0)::numeric(14,2)      as biaya_bahan,
      coalesce(s.overhead_allocated, 0)::numeric(14,2)     as biaya_overhead,
      (coalesce(s.total_biaya_bahan, 0) + coalesce(s.overhead_allocated, 0))::numeric(14,2) as total_modal,
      (coalesce(s.harga_jual_saat_itu, 0) - (coalesce(s.total_biaya_bahan, 0) + coalesce(s.overhead_allocated, 0)))::numeric(14,2) as margin
    from public.treatment_cost_snapshot s
    join public.visit_treatments vt on vt.id = s.visit_treatment_id
    join public.visits v on v.id = vt.visit_id
    left join public.treatments t on t.id = vt.treatment_id
    where v.clinic_id = cid
      and vt.clinic_id = cid
      and v.deleted_at is null
      and coalesce(v.status, '') <> 'cancelled'
      and v.tanggal_kunjungan between v_start and v_end
  ),
  per_tindakan as (
    select
      b.treatment_id,
      b.nama_treatment,
      b.kategori,
      count(*)::int                             as jumlah_transaksi,
      coalesce(sum(b.qty), 0)::int              as total_kuantitas,
      coalesce(sum(b.harga_jual), 0)::numeric(14,2)     as total_harga_jual_idr,
      coalesce(sum(b.biaya_bahan), 0)::numeric(14,2)    as total_bahan_idr,
      coalesce(sum(b.biaya_overhead), 0)::numeric(14,2) as total_overhead_idr,
      coalesce(sum(b.total_modal), 0)::numeric(14,2)    as total_modal_idr,
      coalesce(sum(b.margin), 0)::numeric(14,2)         as total_margin_idr,
      case
        when coalesce(sum(b.harga_jual), 0) > 0
          then round((coalesce(sum(b.margin), 0) / sum(b.harga_jual)) * 100, 2)
        else 0::numeric
      end as margin_persen
    from baris b
    group by b.treatment_id, b.nama_treatment, b.kategori
  )
  select
    jsonb_build_object(
      'total_transaksi',      coalesce(sum(pt.jumlah_transaksi), 0)::int,
      'total_kuantitas',      coalesce(sum(pt.total_kuantitas), 0)::int,
      'total_pendapatan_idr', coalesce(sum(pt.total_harga_jual_idr), 0)::numeric(14,2),
      'total_bahan_idr',      coalesce(sum(pt.total_bahan_idr), 0)::numeric(14,2),
      'total_overhead_idr',   coalesce(sum(pt.total_overhead_idr), 0)::numeric(14,2),
      'total_modal_idr',      coalesce(sum(pt.total_modal_idr), 0)::numeric(14,2),
      'total_margin_idr',     coalesce(sum(pt.total_margin_idr), 0)::numeric(14,2),
      'margin_persen',        case
                                when coalesce(sum(pt.total_harga_jual_idr), 0) > 0
                                  then round((coalesce(sum(pt.total_margin_idr), 0) / sum(pt.total_harga_jual_idr)) * 100, 2)
                                else 0::numeric
                              end
    ),
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'treatment_id',         pt.treatment_id,
          'nama_treatment',       pt.nama_treatment,
          'kategori',             pt.kategori,
          'jumlah_transaksi',     pt.jumlah_transaksi,
          'total_kuantitas',      pt.total_kuantitas,
          'total_harga_jual_idr', pt.total_harga_jual_idr,
          'total_bahan_idr',      pt.total_bahan_idr,
          'total_overhead_idr',   pt.total_overhead_idr,
          'total_modal_idr',      pt.total_modal_idr,
          'total_margin_idr',     pt.total_margin_idr,
          'margin_persen',        pt.margin_persen
        )
        order by pt.total_margin_idr desc, pt.nama_treatment asc
      ),
      '[]'::jsonb
    )
  into v_ringkasan, v_per_tindakan
  from per_tindakan pt;

  return jsonb_build_object(
    'periode', jsonb_build_object(
      'start_date', v_start,
      'end_date',   v_end
    ),
    'ringkasan',    v_ringkasan,
    'per_tindakan', v_per_tindakan
  );
end;
$$;

revoke all on function public.report_profitability_summary(date, date) from public, anon;
grant execute on function public.report_profitability_summary(date, date) to authenticated;
