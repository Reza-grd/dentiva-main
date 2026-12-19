-- Eira (Asisten AI) untuk dokter & resepsionis — 19 Des 2026.
-- Aturan privasi: jalur staf TIDAK punya alat data apa pun (tidak membaca rekam medis, data pribadi pasien, maupun keuangan);
-- hanya panduan aplikasi, membuka menu, dan pengetahuan umum. Kuota sama dengan Asisten AI klinik (paket Pro/Enterprise,
-- diaktifkan admin), ditambah batas harian per orang agar kuota admin tidak habis oleh staf.

-- 1) Status untuk widget Eira staf (tanpa memakai kuota)
create or replace function public.ai_staff_chat_status()
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_role text := public.get_user_role();
  v_clinic uuid := public.get_user_clinic_id();
  v_plan text; v_feature boolean; v_enabled boolean; v_used int; v_today int;
begin
  if v_role not in ('dokter', 'resepsionis') or v_clinic is null then
    raise exception 'Eira AI staf hanya untuk dokter dan resepsionis' using errcode = '42501';
  end if;
  select p.name, coalesce((p.features ->> 'ai_assistant')::boolean, false) into v_plan, v_feature
    from public.clinic_subscriptions s join public.subscription_plans p on p.id = s.plan_id
   where s.clinic_id = v_clinic and s.status in ('active', 'trialing')
   order by s.created_at desc limit 1;
  select value = 'true' into v_enabled from public.clinic_settings where clinic_id = v_clinic and key = 'ai_assistant_enabled';
  select count(*) into v_used from public.ai_usage
   where clinic_id = v_clinic and status = 'ok' and feature not in ('daily_brief', 'staff_brief')
     and created_at >= date_trunc('month', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta';
  select count(*) into v_today from public.ai_usage
   where clinic_id = v_clinic and user_id = auth.uid() and feature = 'staff_chat' and status in ('ok', 'reserved')
     and created_at >= date_trunc('day', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta';
  return jsonb_build_object(
    'peran', v_role,
    'paket', v_plan,
    'tersedia_di_paket', coalesce(v_feature, false),
    'aktif', coalesce(v_enabled, false),
    'kuota_bulanan', case v_plan when 'Enterprise' then 1000 when 'Pro' then 300 else 0 end,
    'terpakai_bulan_ini', v_used,
    'batas_harian', 30,
    'terpakai_hari_ini', v_today
  );
end $$;
revoke all on function public.ai_staff_chat_status() from public, anon;
grant execute on function public.ai_staff_chat_status() to authenticated, service_role;

-- 2) Reservasi kuota: fitur baru 'staff_chat' untuk dokter & resepsionis (batas 30/orang/hari)
create or replace function public.ai_reserve_usage(p_clinic uuid,p_user uuid,p_feature text,p_model text)
returns uuid language plpgsql security definer set search_path=public,extensions as $$
declare plan_name text; feature_enabled boolean; quota int; used int; reservation uuid; brief boolean:=p_feature in ('daily_brief','staff_brief');
begin
 if p_feature not in ('finance_chat','receipt_scan','recall_template','daily_brief','staff_brief','staff_chat') then raise exception 'Fitur AI tidak valid'; end if;
 if not exists(select 1 from public.users u join public.clinics c on c.id=u.clinic_id where u.id=p_user and u.clinic_id=p_clinic
   and u.status in ('active','invited') and c.status in ('active','trial')
   and ((u.role='admin' and p_feature<>'staff_chat')
     or (p_feature='staff_brief' and u.role='resepsionis')
     or (p_feature='staff_chat' and u.role in ('dokter','resepsionis')))) then raise exception 'Akun AI tidak aktif' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended('ai:'||p_clinic::text,0));
 select p.name,coalesce((p.features->>'ai_assistant')::boolean,false) into plan_name,feature_enabled
 from public.clinic_subscriptions s join public.subscription_plans p on p.id=s.plan_id
 where s.clinic_id=p_clinic and s.status in ('active','trialing') order by s.created_at desc limit 1;
 if not coalesce(feature_enabled,false) or not exists(select 1 from public.clinic_settings where clinic_id=p_clinic and key='ai_assistant_enabled' and value='true') then
   raise exception 'AI tidak diaktifkan atau tidak tersedia di paket' using errcode='42501'; end if;
 -- Expire abandoned claims; all provider requests time out before this interval.
 update public.ai_usage set status='error' where clinic_id=p_clinic and status='reserved' and created_at<now()-interval '10 minutes';
 if brief then
   if exists(select 1 from public.ai_usage where clinic_id=p_clinic and feature=p_feature
     and (status='reserved' or (status='ok' and created_at>now()-interval '15 minutes'))) then
     raise exception 'Catatan AI sedang diproses atau baru diperbarui' using errcode='54000'; end if;
 else
   quota:=case plan_name when 'Enterprise' then 1000 when 'Pro' then 300 else 0 end;
   select count(*) into used from public.ai_usage where clinic_id=p_clinic and status in ('ok','reserved') and feature not in ('daily_brief','staff_brief')
     and created_at>=date_trunc('month',now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta';
   if used>=quota then raise exception 'Kuota AI bulan ini habis' using errcode='54000'; end if;
   if p_feature='staff_chat' and (select count(*) from public.ai_usage where clinic_id=p_clinic and user_id=p_user and feature='staff_chat'
     and status in ('ok','reserved') and created_at>=date_trunc('day',now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta')>=30 then
     raise exception 'Batas harian Eira (30 pertanyaan) sudah tercapai, coba lagi besok' using errcode='54000'; end if;
 end if;
 if (select count(*) from public.ai_usage where clinic_id=p_clinic and user_id=p_user and status='reserved')>=2
 or (select count(*) from public.ai_usage where clinic_id=p_clinic and user_id=p_user and created_at>now()-interval '1 minute')>=6 then
   raise exception 'Terlalu banyak permintaan AI, coba sebentar lagi' using errcode='54000'; end if;
 insert into public.ai_usage(clinic_id,user_id,feature,model,status) values(p_clinic,p_user,p_feature,p_model,'reserved') returning id into reservation;
 return reservation;
end $$;
revoke all on function public.ai_reserve_usage(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.ai_reserve_usage(uuid,uuid,text,text) to service_role;
