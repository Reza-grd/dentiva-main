-- Eira: kunjungan selesai yang BELUM dibuatkan tagihan kembali dinilai dari tindakannya.
-- Sebelumnya greatest(NULL, 0) = 0, sehingga kunjungan tanpa tagihan selalu dihitung Rp 0
-- dan nilai "belum lunas" di Eira serta catatan Dashboard terlalu kecil.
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
           coalesce((select case when count(*) > 0 then greatest(sum(coalesce(p.total_bayar, 0) - coalesce(p.jumlah_bayar, 0)), 0) end
                       from public.payments p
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
