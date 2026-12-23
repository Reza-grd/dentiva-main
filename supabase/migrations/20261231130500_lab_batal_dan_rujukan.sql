-- F54: order lab yang dibatalkan tidak bisa dicatat sebagai pengeluaran. F40/M16: nomor surat rujukan otomatis.
do $lab$
declare v_def text;
        v_lama text := 'if o.status = ''draft'' then raise exception ''Order draft belum dikirim ke lab'' using errcode = ''22023''; end if;';
begin
  v_def := pg_get_functiondef('public.catat_biaya_lab_ke_pengeluaran(uuid, date)'::regprocedure);
  if position('Order lab ini dibatalkan' in v_def) = 0 then
    if position(v_lama in v_def) = 0 then raise exception 'catat_biaya_lab_ke_pengeluaran berbeda dari yang diharapkan'; end if;
    execute replace(v_def, v_lama, v_lama || chr(10) || '  if o.status = ''batal'' then raise exception ''Order lab ini dibatalkan. Bila lab tetap menagih, catat manual di menu Pengeluaran'' using errcode = ''22023''; end if;');
  end if;
end
$lab$;

create or replace function public.nomor_surat_rujukan()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare v_bulan text; v_no integer; v_clinic uuid := coalesce(new.clinic_id, public.get_user_clinic_id());
begin
  if nullif(btrim(coalesce(new.referral_number, '')), '') is not null or v_clinic is null then return new; end if;
  v_bulan := to_char(now() at time zone 'Asia/Jakarta', 'YYYYMM');
  perform pg_advisory_xact_lock(hashtext('surat-rujukan:' || v_clinic::text || ':' || v_bulan));
  select coalesce(max((substring(r.referral_number from '^RJK-\d{6}-(\d{1,6})$'))::integer), 0) + 1 into v_no
    from public.patient_referrals r where r.clinic_id = v_clinic and r.referral_number like 'RJK-' || v_bulan || '-%';
  new.referral_number := 'RJK-' || v_bulan || '-' || lpad(v_no::text, 3, '0');
  return new;
end;
$function$;
revoke all on function public.nomor_surat_rujukan() from public, anon, authenticated;
drop trigger if exists zz_nomor_surat_rujukan on public.patient_referrals;
create trigger zz_nomor_surat_rujukan before insert on public.patient_referrals
  for each row execute function public.nomor_surat_rujukan();
