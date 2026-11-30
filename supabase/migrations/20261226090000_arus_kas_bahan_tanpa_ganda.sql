-- =============================================================================
-- Proyeksi arus kas Eira: pembelian bahan tidak dihitung dua kali
-- -----------------------------------------------------------------------------
-- Masalah: pembelian bahan bisa tercatat di DUA tempat sekaligus —
--   * public.material_purchases (stok masuk, termasuk lewat Eira Agen), dan
--   * public.expenses kategori 'Bahan & Alat Habis Pakai' (input manual / Pindai nota).
-- ai_cashflow_projection sebelumnya MENJUMLAHKAN keduanya, sehingga kas keluar membengkak.
--
-- Aturan baru per bulan:
--   pembelian_bahan = GREATEST(stok masuk, pengeluaran kategori Bahan)
--   pengeluaran     = pengeluaran SELAIN kategori Bahan
-- Klinik yang mencatat di satu tempat saja tetap utuh; yang mencatat di keduanya tidak
-- lagi terhitung ganda. Laporan Laba Rugi (KV3) tidak berubah (sumber bahan sendiri).
-- Kontrak keluaran (nama kunci JSON) tetap sama.
-- =============================================================================

create or replace function public.ai_cashflow_projection(p_bulan_historis int, p_bulan_ke_depan int)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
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
      coalesce((select sum(total_bayar) from public.payments p where p.clinic_id = v_clinic and p.status_pembayaran = 'paid'
                and date_trunc('month', p.tanggal_pembayaran at time zone 'Asia/Jakarta')::date = m.bulan), 0) masuk,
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
    select coalesce((select sum(total_bayar) from public.payments p where p.clinic_id = v_clinic and p.status_pembayaran = 'paid'
                     and date_trunc('month', p.tanggal_pembayaran at time zone 'Asia/Jakarta')::date = g::date), 0) masuk,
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
    'metode', 'Proyeksi = rata-rata 3 bulan penuh terakhir per bulan (kas masuk = pembayaran lunas; kas keluar = pengeluaran tercatat + pembelian bahan). Pembelian bahan per bulan diambil dari yang terbesar antara stok masuk dan pengeluaran kategori Bahan agar tidak terhitung dua kali. Bulan berjalan adalah bulan pertama proyeksi. Tren per bulan dari seluruh periode historis hanya sebagai informasi arah.',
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
end $$;
