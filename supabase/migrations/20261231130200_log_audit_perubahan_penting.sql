-- F8 (uji klinik ramai 24 Des 2026): perubahan harga, stok, uang, jadwal, templat, dan pengaturan kini masuk Log Audit.
-- Yang dicatat hanya kolom yang berubah + pengenal barisnya. Proses server tanpa pengguna (cron, migrasi,
-- penyiapan/penghapusan klinik) tidak dicatat di sini karena bukan tindakan staf.
create or replace function public.catat_perubahan_penting()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_lama jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_baru jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_baris jsonb := coalesce(v_baru, v_lama);
  v_abaikan text[] := array['updated_at', 'updated_by'];
  v_pengenal jsonb;
  v_clinic uuid := nullif(v_baris ->> 'clinic_id', '')::uuid;
  v_aksi text; v_risiko text := 'MEDIUM';
begin
  if auth.uid() is null or v_clinic is null or v_clinic is distinct from public.get_user_clinic_id() then return null; end if;

  -- Stok & harga rata-rata berubah otomatis dari stok masuk/opname/pemakaian; sumbernya sudah dicatat sendiri.
  if tg_table_name = 'master_bahan' and tg_op = 'UPDATE' then v_abaikan := v_abaikan || array['stok_saat_ini', 'harga_rata2']; end if;

  select coalesce(jsonb_object_agg(k, v_baris -> k), '{}'::jsonb) into v_pengenal
    from unnest(array['id', 'key', 'kode_treatment', 'nama_treatment', 'kode_bahan', 'nama_bahan', 'nama_biaya', 'kategori', 'deskripsi',
                      'nama', 'judul', 'title', 'name', 'hari', 'periode', 'tier', 'tanggal', 'tanggal_expense', 'user_id', 'staff_id',
                      'dokter_id', 'treatment_id', 'material_id']) k
   where v_baris ? k and jsonb_typeof(v_baris -> k) <> 'null';

  if tg_op = 'UPDATE' then
    select jsonb_object_agg(e.key, v_lama -> e.key), jsonb_object_agg(e.key, e.value) into v_lama, v_baru
      from jsonb_each(v_baru) e
     where e.key <> all (v_abaikan) and e.value is distinct from (v_lama -> e.key);
    if v_baru is null then return null; end if;
    v_aksi := case when v_baru ->> 'is_active' = 'false' then 'SOFT_DELETE' else 'UPDATE' end;
    v_baru := v_pengenal || v_baru;
  elsif tg_op = 'INSERT' then
    v_aksi := 'CREATE'; v_risiko := 'LOW'; v_baru := v_baru - v_abaikan - 'clinic_id';
  else
    v_aksi := 'HARD_DELETE'; v_risiko := 'HIGH'; v_lama := v_lama - v_abaikan - 'clinic_id';
  end if;

  -- Nilai pengaturan yang berisi kunci/rahasia tidak pernah disalin ke log.
  if tg_table_name = 'clinic_settings' and coalesce(v_baris ->> 'key', '') ~* '(token|secret|password|sandi|api_?key|private)' then
    if v_lama ? 'value' then v_lama := v_lama || '{"value": "(disembunyikan)"}'; end if;
    if v_baru ? 'value' then v_baru := v_baru || '{"value": "(disembunyikan)"}'; end if;
  end if;

  insert into public.audit_logs (user_id, clinic_id, module, action, previous_value, new_value, risk_level)
  values (auth.uid(), v_clinic, upper(tg_table_name), v_aksi, v_lama, v_baru, v_risiko);
  return null;
end;
$function$;
revoke all on function public.catat_perubahan_penting() from public, anon, authenticated;

do $pasang$
declare t text;
begin
  foreach t in array array['treatments', 'treatment_materials', 'tier_weights', 'master_bahan', 'material_purchases', 'stok_opname',
    'expenses', 'overhead_costs', 'clinic_settings', 'clinic_kpi_thresholds', 'clinic_bonus_rules', 'staff_compensation_profiles',
    'staff_fee_tiers', 'staff_treatment_fee_rules', 'doctor_schedules', 'recall_sop', 'soap_templates', 'consent_templates',
    'treatment_education_templates'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists zz_catat_perubahan on public.%I', t);
      execute format('create trigger zz_catat_perubahan after insert or update or delete on public.%I for each row execute function public.catat_perubahan_penting()', t);
    else
      raise exception 'Tabel % tidak ada', t;
    end if;
  end loop;
end
$pasang$;

-- F58: log dibaca per halaman, tidak lagi seluruhnya sekaligus.
create or replace function public.audit_logs_halaman(p_halaman integer default 1, p_per_halaman integer default 25)
returns jsonb language plpgsql stable security definer set search_path = ''
as $function$
declare v_clinic uuid := public.get_user_clinic_id(); v_role text := coalesce(public.get_user_role(), ''); v_per int := least(greatest(coalesce(p_per_halaman, 25), 1), 100);
begin
  if v_clinic is null or v_role not in ('admin', 'dokter') then raise exception 'Akses ditolak: Anda tidak memiliki wewenang untuk melihat log audit' using errcode = '42501'; end if;
  return jsonb_build_object(
    'total', (select count(*) from public.audit_logs a where a.clinic_id = v_clinic and (v_role = 'admin' or a.user_id = auth.uid())),
    'baris', coalesce((select jsonb_agg(to_jsonb(x) order by x."timestamp" desc, x.id) from (
      select a.*, u.full_name as nama_pengguna from public.audit_logs a left join public.users u on u.id = a.user_id and u.clinic_id = v_clinic
       where a.clinic_id = v_clinic and (v_role = 'admin' or a.user_id = auth.uid())
       order by a."timestamp" desc, a.id limit v_per offset (greatest(coalesce(p_halaman, 1), 1) - 1) * v_per) x), '[]'::jsonb));
end;
$function$;
revoke all on function public.audit_logs_halaman(integer, integer) from public, anon;
grant execute on function public.audit_logs_halaman(integer, integer) to authenticated;
create index if not exists idx_audit_logs_clinic_waktu on public.audit_logs (clinic_id, "timestamp" desc);
