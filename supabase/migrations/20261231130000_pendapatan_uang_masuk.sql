-- Uji klinik ramai 24 Des 2026 (F50, F51, F59).
-- F51: "Pendapatan" di Dashboard, Laporan Keuangan, Laporan Tahunan, dan Asisten AI dulu hanya menghitung tagihan LUNAS,
--      sedangkan Laba Rugi menghitung uang yang diterima. Sekarang semuanya memakai payment_receipts (uang masuk aktual).
-- F50: Manajer memang tidak boleh membaca payments/visit_treatments langsung, jadi Ekspor Lengkap kosong.
--      Tiga fungsi agregat di bawah mengembalikan data tagihan TANPA nama pasien, khusus Manajer klinik itu sendiri.
-- F59: nilai "belum lunas" memakai sisa tagihan, bukan nilai penuh.

create or replace function public.report_revenue_daily(p_start date, p_end date)
returns table (tanggal date, total_revenue numeric, total_transactions integer)
language plpgsql stable security definer set search_path = 'public'
as $function$
begin
  if public.get_user_clinic_id() is null or public.get_user_role() not in ('admin', 'dokter', 'resepsionis') then
    raise exception 'Akses ditolak' using errcode = '42501';
  end if;
  return query
    select (r.received_at at time zone 'Asia/Jakarta')::date, coalesce(sum(r.amount_idr), 0),
           (count(distinct r.payment_id) filter (where r.amount_idr > 0))::integer
      from public.payment_receipts r
     where r.clinic_id = public.get_user_clinic_id()
       and (r.received_at at time zone 'Asia/Jakarta')::date between p_start and p_end
     group by 1 order by 1;
end;
$function$;

create or replace function public.ekspor_wajib_manajer()
returns uuid language plpgsql stable security definer set search_path = 'public'
as $function$
begin
  if public.get_user_clinic_id() is null or public.get_user_role() is distinct from 'admin'
     or public.is_permission_revoked('finance.read') then
    raise exception 'Ekspor keuangan hanya untuk Manajer' using errcode = '42501';
  end if;
  return public.get_user_clinic_id();
end;
$function$;

create or replace function public.ekspor_transaksi(p_start date, p_end date)
returns table (id uuid, invoice_number text, no_rm text, tanggal_pembayaran timestamptz, total_treatment numeric, biaya_tambahan numeric,
  keterangan_tambahan text, diskon numeric, total_bayar numeric, jumlah_bayar numeric, kembalian numeric,
  metode_pembayaran text, status_pembayaran text, kasir text)
language plpgsql stable security definer set search_path = 'public'
as $function$
declare v_clinic uuid := public.ekspor_wajib_manajer();
begin
  return query
    select p.id, p.invoice_number::text, pt.no_rm::text, p.tanggal_pembayaran::timestamptz, p.total_treatment::numeric, p.biaya_tambahan::numeric,
           p.keterangan_tambahan::text, p.diskon::numeric, p.total_bayar::numeric, p.jumlah_bayar::numeric, p.kembalian::numeric,
           p.metode_pembayaran::text, p.status_pembayaran::text, u.full_name::text
      from public.payments p
      left join public.patients pt on pt.id = p.patient_id and pt.clinic_id = v_clinic
      left join public.users u on u.id = p.processed_by
     where p.clinic_id = v_clinic and (p.tanggal_pembayaran at time zone 'Asia/Jakarta')::date between p_start and p_end
     order by p.tanggal_pembayaran, p.id;
end;
$function$;

create or replace function public.ekspor_uang_masuk(p_start date, p_end date)
returns table (id uuid, received_at timestamptz, invoice_number text, no_rm text, amount_idr numeric, metode_pembayaran text, source text, penerima text)
language plpgsql stable security definer set search_path = 'public'
as $function$
declare v_clinic uuid := public.ekspor_wajib_manajer();
begin
  return query
    select r.id, r.received_at, p.invoice_number::text, pt.no_rm::text, r.amount_idr::numeric, r.metode_pembayaran::text, r.source::text, u.full_name::text
      from public.payment_receipts r
      join public.payments p on p.id = r.payment_id
      left join public.patients pt on pt.id = p.patient_id and pt.clinic_id = v_clinic
      left join public.users u on u.id = r.received_by
     where r.clinic_id = v_clinic and (r.received_at at time zone 'Asia/Jakarta')::date between p_start and p_end
     order by r.received_at, r.id;
end;
$function$;

create or replace function public.ekspor_tindakan(p_start date, p_end date)
returns table (id uuid, tanggal date, nama text, gigi integer, qty integer, harga_satuan numeric, subtotal numeric,
  biaya_bahan numeric, overhead numeric, total_modal numeric)
language plpgsql stable security definer set search_path = 'public'
as $function$
declare v_clinic uuid := public.ekspor_wajib_manajer();
begin
  return query
    select vt.id, v.tanggal_kunjungan, t.nama_treatment::text, vt.tooth_number::integer, vt.quantity::integer, vt.harga_satuan::numeric, vt.subtotal::numeric,
           s.total_biaya_bahan::numeric, s.overhead_allocated::numeric, s.total_modal::numeric
      from public.visit_treatments vt
      join public.visits v on v.id = vt.visit_id
      left join public.treatments t on t.id = vt.treatment_id
      left join public.treatment_cost_snapshot s on s.visit_treatment_id = vt.id
     where v.clinic_id = v_clinic and v.deleted_at is null and coalesce(v.status, '') <> 'cancelled'
       and v.tanggal_kunjungan between p_start and p_end
     order by v.tanggal_kunjungan, vt.id;
end;
$function$;

revoke all on function public.ekspor_wajib_manajer() from public, anon, authenticated;
revoke all on function public.ekspor_transaksi(date, date), public.ekspor_uang_masuk(date, date), public.ekspor_tindakan(date, date) from public, anon;
grant execute on function public.ekspor_transaksi(date, date), public.ekspor_uang_masuk(date, date), public.ekspor_tindakan(date, date) to authenticated;

-- Asisten AI: dasar angka yang sama --------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ai_today_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_clinic uuid := public.ai_require_admin();
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  return jsonb_build_object(
    'tanggal', v_today,
    'kunjungan_per_status', coalesce((select jsonb_object_agg(status, n) from (
        select status, count(*) n from public.visits
        where clinic_id = v_clinic and deleted_at is null and tanggal_kunjungan = v_today group by 1) s), '{}'),
    'kunjungan_per_dokter', coalesce((select jsonb_agg(jsonb_build_object(
        'dokter', trim(concat_ws(' ', u.gelar_depan, u.full_name, u.gelar_belakang)),
        'terjadwal', x.terjadwal, 'selesai', x.selesai, 'batal', x.batal) order by x.total desc)
      from (select dokter_id, count(*) total,
                   count(*) filter (where status = 'scheduled') terjadwal,
                   count(*) filter (where status = 'completed') selesai,
                   count(*) filter (where status = 'cancelled') batal
            from public.visits where clinic_id = v_clinic and deleted_at is null and tanggal_kunjungan = v_today
            group by 1) x left join public.users u on u.id = x.dokter_id), '[]'),
    'pasien_baru_hari_ini', (select count(*) from public.patients where clinic_id = v_clinic and deleted_at is null
        and (created_at at time zone 'Asia/Jakarta')::date = v_today),
    'booking_online_menunggu', (select count(*) from public.booking_requests where clinic_id = v_clinic and status = 'pending'),
    'booking_online_untuk_hari_ini', (select count(*) from public.booking_requests where clinic_id = v_clinic
        and status in ('pending', 'confirmed') and requested_date = v_today),
    'pembayaran_hari_ini', (select jsonb_build_object('total', coalesce(sum(amount_idr), 0), 'transaksi', count(distinct payment_id))
        from public.payment_receipts where clinic_id = v_clinic
         and (received_at at time zone 'Asia/Jakarta')::date = v_today),
    'selesai_belum_dibayar_hari_ini', (select count(*) from public.visits v where v.clinic_id = v_clinic and v.deleted_at is null
        and v.tanggal_kunjungan = v_today and v.status = 'completed'
        and not exists (select 1 from public.payments p where p.visit_id = v.id and p.status_pembayaran = 'paid')),
    'terjadwal_7_hari_ke_depan', (select count(*) from public.visits where clinic_id = v_clinic and deleted_at is null
        and status = 'scheduled' and tanggal_kunjungan between v_today + 1 and v_today + 7)
  );
end $function$
;

CREATE OR REPLACE FUNCTION public.ai_revenue_summary(p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_clinic uuid := public.ai_require_admin();
  v_len int; v_prev_from date; v_prev_to date; r jsonb;
begin
  perform public.ai_check_range(p_from, p_to);
  v_len := p_to - p_from;
  v_prev_to := p_from - 1;
  v_prev_from := v_prev_to - v_len;
  with p as (
    -- Satu baris per penerimaan uang (lunas maupun angsuran); koreksi bernilai negatif.
    select (received_at at time zone 'Asia/Jakarta')::date d, amount_idr, payment_id, metode_pembayaran
    from public.payment_receipts
    where clinic_id = v_clinic
      and (received_at at time zone 'Asia/Jakarta')::date between v_prev_from and p_to
  ), cur as (select * from p where d between p_from and p_to),
     prev as (select * from p where d between v_prev_from and v_prev_to)
  select jsonb_build_object(
    'periode', jsonb_build_object('dari', p_from, 'sampai', p_to, 'jumlah_hari', v_len + 1),
    'total_pendapatan', coalesce((select sum(amount_idr) from cur), 0),
    'jumlah_transaksi', (select count(distinct payment_id) from cur),
    'rata_rata_transaksi', coalesce(round((select sum(amount_idr) / nullif(count(distinct payment_id), 0) from cur)), 0),
    'total_diskon', coalesce((select sum(coalesce(diskon, 0)) from public.payments
        where clinic_id = v_clinic and coalesce(status_pembayaran, 'pending') <> 'cancelled'
          and (tanggal_pembayaran at time zone 'Asia/Jakarta')::date between p_from and p_to), 0),
    'per_metode', coalesce((select jsonb_agg(jsonb_build_object('metode', metode_pembayaran, 'total', t, 'transaksi', n) order by t desc)
                             from (select metode_pembayaran, sum(amount_idr) t, count(distinct payment_id) n from cur group by 1) m), '[]'),
    'per_hari', case when v_len <= 62 then coalesce((select jsonb_agg(jsonb_build_object('tanggal', d, 'total', t, 'transaksi', n) order by d)
                             from (select d, sum(amount_idr) t, count(distinct payment_id) n from cur group by 1) h), '[]') end,
    'per_bulan', case when v_len > 62 then coalesce((select jsonb_agg(jsonb_build_object('bulan', to_char(b, 'YYYY-MM'), 'total', t, 'transaksi', n) order by b)
                             from (select date_trunc('month', d) b, sum(amount_idr) t, count(distinct payment_id) n from cur group by 1) mm), '[]') end,
    'periode_sebelumnya', jsonb_build_object('dari', v_prev_from, 'sampai', v_prev_to,
        'total_pendapatan', coalesce((select sum(amount_idr) from prev), 0),
        'jumlah_transaksi', (select count(distinct payment_id) from prev))
  ) into r;
  return r;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.ai_expense_summary(p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_clinic uuid := public.ai_require_admin(); v_rev numeric; v_exp numeric; r jsonb;
begin
  perform public.ai_check_range(p_from, p_to);
  select coalesce(sum(amount_idr), 0) into v_rev from public.payment_receipts
   where clinic_id = v_clinic
     and (received_at at time zone 'Asia/Jakarta')::date between p_from and p_to;
  select coalesce(sum(jumlah), 0) into v_exp from public.expenses
   where clinic_id = v_clinic and tanggal_expense between p_from and p_to;
  select jsonb_build_object(
    'periode', jsonb_build_object('dari', p_from, 'sampai', p_to),
    'total_pendapatan', v_rev,
    'total_pengeluaran', v_exp,
    'selisih_pendapatan_minus_pengeluaran', v_rev - v_exp,
    'per_kategori', coalesce((select jsonb_agg(jsonb_build_object('kategori', kategori, 'total', t, 'jumlah_catatan', n) order by t desc)
        from (select coalesce(kategori, 'Lainnya') kategori, sum(jumlah) t, count(*) n from public.expenses
              where clinic_id = v_clinic and tanggal_expense between p_from and p_to group by 1) k), '[]'),
    'overhead_bulanan_aktif', coalesce((select jsonb_agg(jsonb_build_object('nama', nama_biaya, 'kategori', kategori, 'per_bulan', jumlah_bulanan) order by jumlah_bulanan desc)
        from public.overhead_costs where clinic_id = v_clinic and coalesce(aktif, true)), '[]'),
    'total_overhead_bulanan', coalesce((select sum(jumlah_bulanan) from public.overhead_costs where clinic_id = v_clinic and coalesce(aktif, true)), 0)
  ) into r;
  return r;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.ai_cashflow_projection(p_bulan_historis integer, p_bulan_ke_depan integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_clinic uuid := public.ai_require_admin();
  v_month_start date := date_trunc('month', (now() at time zone 'Asia/Jakarta'))::date;
  v_from date;
  v_hist jsonb; v_proj jsonb;
  v_n int; v_avg_in numeric; v_avg_out numeric; v_slope_in numeric; v_slope_out numeric;
  v_base_in numeric; v_base_out numeric;
  v_overhead numeric;
  v_ganda numeric;
begin
  if p_bulan_historis is null or p_bulan_historis < 3 or p_bulan_historis > 12 then
    raise exception 'Periode historis harus 3–12 bulan' using errcode = '22023';
  end if;
  if p_bulan_ke_depan is null or p_bulan_ke_depan < 1 or p_bulan_ke_depan > 6 then
    raise exception 'Proyeksi 1–6 bulan ke depan' using errcode = '22023';
  end if;
  v_from := (v_month_start - make_interval(months => p_bulan_historis))::date;
  select coalesce(sum(jumlah_bulanan), 0) into v_overhead
    from public.overhead_costs where clinic_id = v_clinic and coalesce(aktif, true);

  with m as (
    select row_number() over (order by g)::int i, g::date bulan
    from generate_series(v_from, v_month_start - interval '1 month', interval '1 month') g
  ), raw as (
    select m.i, m.bulan,
      coalesce((select sum(p.amount_idr) from public.payment_receipts p where p.clinic_id = v_clinic
                and date_trunc('month', p.received_at at time zone 'Asia/Jakarta')::date = m.bulan), 0) masuk,
      coalesce((select sum(jumlah) from public.expenses e where e.clinic_id = v_clinic
                and coalesce(e.kategori, '') <> 'Bahan & Alat Habis Pakai'
                and date_trunc('month', e.tanggal_expense)::date = m.bulan), 0) keluar_pengeluaran,
      coalesce((select sum(jumlah) from public.expenses e where e.clinic_id = v_clinic
                and e.kategori = 'Bahan & Alat Habis Pakai'
                and date_trunc('month', e.tanggal_expense)::date = m.bulan), 0) bahan_pengeluaran,
      coalesce((select sum(total_harga) from public.material_purchases mp where mp.clinic_id = v_clinic
                and date_trunc('month', mp.tanggal)::date = m.bulan), 0) bahan_stok
    from m
  ), cf as (
    select i, bulan, masuk, keluar_pengeluaran,
           greatest(bahan_stok, bahan_pengeluaran) keluar_bahan,
           least(bahan_stok, bahan_pengeluaran) bahan_tumpang_tindih
    from raw
  )
  select count(*), avg(masuk), avg(keluar_pengeluaran + keluar_bahan),
         coalesce(regr_slope(masuk::float8, i::float8), 0), coalesce(regr_slope((keluar_pengeluaran + keluar_bahan)::float8, i::float8), 0),
         jsonb_agg(jsonb_build_object('bulan', to_char(bulan, 'YYYY-MM'), 'kas_masuk', masuk,
           'pengeluaran', keluar_pengeluaran, 'pembelian_bahan', keluar_bahan,
           'arus_kas_bersih', masuk - keluar_pengeluaran - keluar_bahan) order by i),
         sum(bahan_tumpang_tindih)
    into v_n, v_avg_in, v_avg_out, v_slope_in, v_slope_out, v_hist, v_ganda from cf;

  -- Dasar proyeksi: rata-rata 3 bulan penuh terakhir (aturan bahan yang sama).
  select avg(masuk), avg(keluar) into v_base_in, v_base_out from (
    select coalesce((select sum(p.amount_idr) from public.payment_receipts p where p.clinic_id = v_clinic
                     and date_trunc('month', p.received_at at time zone 'Asia/Jakarta')::date = g::date), 0) masuk,
           coalesce((select sum(jumlah) from public.expenses e where e.clinic_id = v_clinic
                     and coalesce(e.kategori, '') <> 'Bahan & Alat Habis Pakai'
                     and date_trunc('month', e.tanggal_expense)::date = g::date), 0)
         + greatest(
             coalesce((select sum(total_harga) from public.material_purchases mp where mp.clinic_id = v_clinic
                       and date_trunc('month', mp.tanggal)::date = g::date), 0),
             coalesce((select sum(jumlah) from public.expenses e where e.clinic_id = v_clinic
                       and e.kategori = 'Bahan & Alat Habis Pakai'
                       and date_trunc('month', e.tanggal_expense)::date = g::date), 0)) keluar
    from generate_series(v_month_start - interval '3 month', v_month_start - interval '1 month', interval '1 month') g
  ) t;

  select jsonb_agg(jsonb_build_object('bulan', to_char(b, 'YYYY-MM'),
           'kas_masuk', pin, 'kas_keluar', pout, 'arus_kas_bersih', pin - pout,
           'kumulatif', (pin - pout) * k) order by k)
    into v_proj
    from (
      select k, (v_month_start + make_interval(months => k - 1))::date b,
             round(coalesce(v_base_in, 0)) pin, round(coalesce(v_base_out, 0)) pout
      from generate_series(1, p_bulan_ke_depan) k
    ) x;

  return jsonb_build_object(
    'metode', 'Proyeksi = rata-rata 3 bulan penuh terakhir per bulan (kas masuk = uang yang benar-benar diterima, termasuk angsuran; kas keluar = pengeluaran tercatat + pembelian bahan). Pembelian bahan per bulan diambil dari yang terbesar antara stok masuk dan pengeluaran kategori Bahan agar tidak terhitung dua kali. Bulan berjalan adalah bulan pertama proyeksi. Tren per bulan dari seluruh periode historis hanya sebagai informasi arah.',
    'historis', coalesce(v_hist, '[]'),
    'rata_rata_kas_masuk', round(coalesce(v_avg_in, 0)),
    'dasar_proyeksi_kas_masuk', round(coalesce(v_base_in, 0)),
    'dasar_proyeksi_kas_keluar', round(coalesce(v_base_out, 0)),
    'rata_rata_kas_keluar', round(coalesce(v_avg_out, 0)),
    'tren_kas_masuk_per_bulan', round(v_slope_in),
    'tren_kas_keluar_per_bulan', round(v_slope_out),
    'total_overhead_bulanan_tercatat', v_overhead,
    'catatan', nullif(concat_ws(' ',
      case when v_overhead > coalesce(v_base_out, 0) then 'Overhead bulanan tercatat lebih besar dari rata-rata pengeluaran yang dicatat; kemungkinan sebagian biaya belum dicatat di Pengeluaran.' end,
      case when coalesce(v_ganda, 0) > 0 then 'Pembelian bahan tercatat di Stok Masuk dan juga di Pengeluaran kategori Bahan; agar tidak dihitung dua kali, yang dipakai hanya nilai terbesar per bulan. Sebaiknya catat pembelian bahan cukup lewat Stok Masuk.' end), ''),
    'proyeksi', coalesce(v_proj, '[]')
  );
end $function$
;

CREATE OR REPLACE FUNCTION public.ai_break_even(p_bulan integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_clinic uuid := public.ai_require_admin();
  v_to date := (now() at time zone 'Asia/Jakarta')::date;
  v_month_start date := date_trunc('month', (now() at time zone 'Asia/Jakarta'))::date;
  v_from date; v_last date;
  v_overhead numeric; v_exp_avg numeric; v_fixed numeric; v_fixed_src text;
  v_rev numeric; v_visits int; v_bahan numeric; v_rev_snap numeric; v_var_ratio numeric;
  v_bep numeric; v_avg_visit numeric; v_mtd numeric; v_days_in_month int; v_day int;
begin
  if p_bulan is null or p_bulan < 1 or p_bulan > 12 then
    raise exception 'Periode historis harus 1–12 bulan' using errcode = '22023';
  end if;
  -- Bulan penuh terakhir (bulan berjalan tidak dihitung agar tidak bias)
  v_last := v_month_start - 1;
  v_from := (v_month_start - make_interval(months => p_bulan))::date;

  select coalesce(sum(jumlah_bulanan), 0) into v_overhead
    from public.overhead_costs where clinic_id = v_clinic and coalesce(aktif, true);
  select coalesce(sum(jumlah), 0) / p_bulan into v_exp_avg
    from public.expenses where clinic_id = v_clinic and tanggal_expense between v_from and v_last;
  if v_overhead > 0 then v_fixed := v_overhead; v_fixed_src := 'overhead_bulanan';
  else v_fixed := v_exp_avg; v_fixed_src := 'rata_rata_pengeluaran'; end if;

  select coalesce(sum(r.amount_idr), 0), count(distinct p.visit_id) into v_rev, v_visits
    from public.payment_receipts r join public.payments p on p.id = r.payment_id
   where r.clinic_id = v_clinic
     and (r.received_at at time zone 'Asia/Jakarta')::date between v_from and v_last;

  select sum(s.total_biaya_bahan), sum(vt.subtotal) into v_bahan, v_rev_snap
    from public.payments p
    join public.visit_treatments vt on vt.visit_id = p.visit_id
    join public.treatment_cost_snapshot s on s.visit_treatment_id = vt.id
   where p.clinic_id = v_clinic and p.status_pembayaran = 'paid'
     and (p.tanggal_pembayaran at time zone 'Asia/Jakarta')::date between v_from and v_last;
  v_var_ratio := case when coalesce(v_rev_snap, 0) > 0 then least(v_bahan / v_rev_snap, 0.95) end;

  v_bep := case when v_fixed > 0 then round(v_fixed / (1 - coalesce(v_var_ratio, 0))) end;
  v_avg_visit := case when v_visits > 0 then round(v_rev / v_visits) end;

  select coalesce(sum(amount_idr), 0) into v_mtd from public.payment_receipts
   where clinic_id = v_clinic
     and (received_at at time zone 'Asia/Jakarta')::date between v_month_start and v_to;
  v_days_in_month := extract(day from (v_month_start + interval '1 month' - interval '1 day'))::int;
  v_day := extract(day from v_to)::int;

  return jsonb_build_object(
    'periode_historis', jsonb_build_object('dari', v_from, 'sampai', v_last, 'bulan', p_bulan),
    'biaya_tetap_per_bulan', round(v_fixed),
    'sumber_biaya_tetap', v_fixed_src,
    'total_overhead_bulanan', v_overhead,
    'rata_rata_pengeluaran_per_bulan', round(v_exp_avg),
    'rasio_biaya_bahan_terhadap_pendapatan', case when v_var_ratio is not null then round(v_var_ratio * 100, 1) end,
    'catatan_rasio', case when v_var_ratio is null then 'Biaya bahan per tindakan belum tercatat (snapshot HPP kosong); BEP dihitung tanpa biaya variabel sehingga bisa terlalu rendah.' end,
    'catatan_biaya_tetap', case when coalesce(v_fixed, 0) = 0 then 'Belum ada overhead (menu Biaya & Modal) maupun pengeluaran tercatat pada periode ini, sehingga BEP belum bisa dihitung.' end,
    'bep_pendapatan_per_bulan', v_bep,
    'rata_rata_pendapatan_per_bulan', round(v_rev / p_bulan),
    'rata_rata_per_kunjungan', v_avg_visit,
    'bep_kunjungan_per_bulan', case when v_bep is not null and v_avg_visit > 0 then ceil(v_bep / v_avg_visit) end,
    'rata_rata_kunjungan_dibayar_per_bulan', round(v_visits::numeric / p_bulan, 1),
    'bulan_berjalan', jsonb_build_object(
      'pendapatan_sejauh_ini', v_mtd, 'hari_ke', v_day, 'jumlah_hari', v_days_in_month,
      'proyeksi_akhir_bulan', case when v_day > 0 then round(v_mtd / v_day * v_days_in_month) end,
      'persen_dari_bep', case when v_bep > 0 then round(v_mtd / v_bep * 100, 1) end)
  );
end $function$
;

CREATE OR REPLACE FUNCTION public.ai_doctor_performance(p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_clinic uuid := public.ai_require_admin(); r jsonb;
begin
  perform public.ai_check_range(p_from, p_to);
  with v as (
    select v.id, v.dokter_id, v.status
    from public.visits v
    where v.clinic_id = v_clinic and v.deleted_at is null and v.tanggal_kunjungan between p_from and p_to
  ), pay as (
    select p.visit_id, sum(r.amount_idr) total
    from public.payments p join public.payment_receipts r on r.payment_id = p.id
    where p.clinic_id = v_clinic and p.visit_id in (select id from v)
    group by 1
  )
  select jsonb_build_object(
    'periode', jsonb_build_object('dari', p_from, 'sampai', p_to),
    'dokter', coalesce(jsonb_agg(jsonb_build_object(
        'nama', trim(concat_ws(' ', u.gelar_depan, u.full_name, u.gelar_belakang)),
        'kunjungan', x.kunjungan, 'selesai', x.selesai, 'batal', x.batal, 'pendapatan', x.pendapatan
      ) order by x.pendapatan desc), '[]')
  ) into r
  from (
    select v.dokter_id, count(*) kunjungan,
           count(*) filter (where v.status = 'completed') selesai,
           count(*) filter (where v.status = 'cancelled') batal,
           coalesce(sum(pay.total), 0) pendapatan
    from v left join pay on pay.visit_id = v.id
    group by v.dokter_id
  ) x
  left join public.users u on u.id = x.dokter_id;
  return r;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.ai_unbilled_visits(p_days integer DEFAULT 60)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare v_clinic uuid := public.ai_require_admin(); v_days int := least(greatest(coalesce(p_days, 60), 1), 365); r jsonb;
begin
  with u as (
    select v.id, v.tanggal_kunjungan,
           -- Sudah ada tagihan: sisanya saja. Belum ada: perkiraan dari tindakannya.
           coalesce((select greatest(sum(coalesce(p.total_bayar, 0) - coalesce(p.jumlah_bayar, 0)), 0) from public.payments p
                      where p.visit_id = v.id and coalesce(p.status_pembayaran, 'pending') <> 'cancelled'),
                    (select sum(vt.subtotal) from public.visit_treatments vt where vt.visit_id = v.id), 0) est
    from public.visits v
    where v.clinic_id = v_clinic and v.deleted_at is null and v.status = 'completed'
      and v.tanggal_kunjungan >= (now() at time zone 'Asia/Jakarta')::date - v_days
      and not exists (select 1 from public.payments p where p.visit_id = v.id and p.status_pembayaran = 'paid')
  )
  select jsonb_build_object(
    'rentang_hari', v_days,
    'jumlah_kunjungan', (select count(*) from u),
    'perkiraan_nilai', coalesce((select sum(est) from u), 0),
    'per_tanggal', coalesce((select jsonb_agg(jsonb_build_object('tanggal', tanggal_kunjungan, 'kunjungan', n, 'perkiraan', t) order by tanggal_kunjungan desc)
        from (select tanggal_kunjungan, count(*) n, sum(est) t from u group by 1 order by 1 desc limit 31) d), '[]')
  ) into r;
  return r;
end;
$function$
;
