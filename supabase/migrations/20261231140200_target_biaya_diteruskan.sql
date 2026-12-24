-- Target biaya bulanan diteruskan: bulan yang belum diatur memakai target terakhir sebelum bulan itu.
-- Dihitung saat dibaca; tidak ada baris target baru. Snapshot biaya kunjungan yang sudah ada tidak dihitung ulang
-- (fn_proses_stok_dan_snapshot_visit_treatment berhenti bila snapshot sudah ada).

create or replace function private.target_biaya(p_clinic uuid, p_periode date)
returns public.overhead_monthly_target language sql stable security definer set search_path = ''
as $function$
  select t from public.overhead_monthly_target t
   where t.clinic_id = p_clinic and t.periode <= p_periode order by t.periode desc limit 1;
$function$;
revoke all on function private.target_biaya(uuid, date) from public, anon, authenticated;

do $tambal$
declare r record; v_def text;
begin
  for r in select * from (values
    (1, 'public.fn_proses_stok_dan_snapshot_visit_treatment(uuid)',
     E'  SELECT overhead_per_unit_bobot INTO v_overhead_per_unit\n  FROM public.overhead_monthly_target\n  WHERE periode = date_trunc(''month'', now() at time zone ''Asia/Jakarta'')::DATE AND clinic_id=v_clinic;',
     E'  -- (bulan yang belum diatur memakai target terakhir)\n  v_overhead_per_unit := (private.target_biaya(v_clinic, date_trunc(''month'', now() at time zone ''Asia/Jakarta'')::DATE)).overhead_per_unit_bobot;'),
    (2, 'public.ai_analisis_margin(integer)',
     'select overhead_per_unit_bobot into opu from public.overhead_monthly_target where clinic_id = v_clinic and periode = per;',
     'opu := (private.target_biaya(v_clinic, per)).overhead_per_unit_bobot;'),
    (3, 'public.ai_daftar_overhead()',
     '(select to_jsonb(t) - ''clinic_id'' - ''id'' from public.overhead_monthly_target t where clinic_id = v_clinic and periode = per)',
     '(select to_jsonb(t) - ''clinic_id'' - ''id'' || jsonb_build_object(''diteruskan_dari_bulan_lalu'', t.periode < per)'
     || ' from private.target_biaya(v_clinic, per) t where t.id is not null)')
  ) as t (urut, fungsi, lama, baru) order by urut
  loop
    v_def := replace(pg_get_functiondef(r.fungsi::regprocedure), chr(13), '');
    continue when position(r.baru in v_def) > 0;
    if position(r.lama in v_def) = 0 then raise exception 'Fungsi % berbeda dari yang diharapkan (langkah %)', r.fungsi, r.urut; end if;
    execute replace(v_def, r.lama, r.baru);
  end loop;
end
$tambal$;

-- Pembatalan: jalankan blok di atas dengan `lama` dan `baru` ditukar, lalu drop function private.target_biaya(uuid, date);
