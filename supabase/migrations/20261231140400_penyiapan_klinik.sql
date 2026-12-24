-- Penyiapan klinik bersama Eira, bagian 2: fungsi yang dipanggil aplikasi dan aturan bawaan untuk staf baru.
-- Kontrak lengkap: docs/penyiapan-klinik.md
-- - Hanya manajer, hanya kliniknya sendiri. clinic_id selalu dari sesi, tidak pernah dari argumen.
-- - Satu panggilan = satu transaksi; galat di mana pun membatalkan seluruh bagian itu.
-- - Hanya mengisi yang kosong. Baris buatan penyiapan boleh diperbarui selama sidiknya belum berubah.
-- - null = belum diisi, tidak pernah dianggap jawaban 0.

/* ───────── Pemeriksaan masukan ───────── */

create or replace function private.penyiapan_manajer()
returns uuid language plpgsql stable security definer set search_path = ''
as $function$
declare v_clinic uuid := public.get_user_clinic_id();
begin
  if v_clinic is null or public.get_user_role() is distinct from 'admin' then
    raise exception 'Penyiapan klinik hanya untuk akun manajer.';
  end if;
  return v_clinic;
end;
$function$;

create or replace function private.isian_teks(p jsonb, p_kunci text, p_label text, p_maks integer, p_wajib boolean default false)
returns text language plpgsql immutable set search_path = ''
as $function$
declare v jsonb := p -> p_kunci; t text;
begin
  if v is not null and jsonb_typeof(v) not in ('null', 'string') then raise exception '% tidak bisa dibaca. Muat ulang halaman, lalu coba lagi.', p_label; end if;
  t := nullif(btrim(regexp_replace(coalesce(p ->> p_kunci, ''), '[\x01-\x1f\x7f]+', ' ', 'g')), '');
  if t is null and p_wajib then raise exception '% wajib diisi.', p_label; end if;
  if char_length(t) > p_maks then raise exception '% terlalu panjang (paling banyak % huruf).', p_label, p_maks; end if;
  return t;
end;
$function$;

create or replace function private.isian_angka(p jsonb, p_kunci text, p_label text, p_maks numeric, p_wajib boolean default false)
returns numeric language plpgsql immutable set search_path = ''
as $function$
declare v jsonb := p -> p_kunci; n numeric;
begin
  if v is null or jsonb_typeof(v) = 'null' then
    if p_wajib then raise exception '% wajib diisi.', p_label; end if;
    return null;
  end if;
  if jsonb_typeof(v) <> 'number' then raise exception '% harus berupa angka.', p_label; end if;
  n := (p ->> p_kunci)::numeric;
  if n < 0 then raise exception '% tidak boleh minus.', p_label; end if;
  if n > p_maks then raise exception '% terlalu besar.', p_label; end if;
  return round(n, 4);
end;
$function$;

/* Daftar berisi objek; kosong bila tidak dikirim. */
create or replace function private.isian_daftar(p jsonb, p_kunci text, p_label text, p_maks integer)
returns jsonb language plpgsql immutable set search_path = ''
as $function$
declare v jsonb := coalesce(nullif(p -> p_kunci, 'null'::jsonb), '[]'::jsonb);
begin
  if jsonb_typeof(v) <> 'array' then raise exception 'Daftar % tidak bisa dibaca. Muat ulang halaman, lalu coba lagi.', p_label; end if;
  if jsonb_array_length(v) > p_maks then raise exception 'Daftar % terlalu panjang (paling banyak % baris).', p_label, p_maks; end if;
  if exists (select 1 from jsonb_array_elements(v) e where jsonb_typeof(e) <> 'object') then
    raise exception 'Daftar % tidak bisa dibaca. Muat ulang halaman, lalu coba lagi.', p_label;
  end if;
  return v;
end;
$function$;

create or replace function private.nama_sama(a text, b text)
returns boolean language sql immutable set search_path = ''
as $function$ select lower(btrim(a)) = lower(btrim(b)) $function$;

/* ───────── Kunci dan balasan ───────── */

/* Kunci baris klinik (dua panggilan bersamaan jadi berurutan) dan kembalikan balasan lama bila kuncinya sama. */
create or replace function private.penyiapan_mulai(p_clinic uuid, p_bagian text, p_isi jsonb, p_kunci uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_kunci jsonb;
begin
  if p_kunci is null then raise exception 'Permintaan tidak lengkap. Muat ulang halaman, lalu coba lagi.'; end if;
  if p_isi is null or jsonb_typeof(p_isi) <> 'object' or octet_length(p_isi::text) > 500000 then
    raise exception 'Isian tidak bisa dibaca. Muat ulang halaman, lalu coba lagi.';
  end if;
  insert into private.penyiapan_klinik (clinic_id) values (p_clinic) on conflict do nothing;
  select kunci -> p_bagian into v_kunci from private.penyiapan_klinik where clinic_id = p_clinic for update;
  if v_kunci ->> 'kunci' = p_kunci::text then return v_kunci -> 'balasan'; end if;
  return null;
end;
$function$;

create or replace function private.penyiapan_catat(p_clinic uuid, p_bagian text, p_kunci uuid, p_hasil jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_bagian jsonb; v_balasan jsonb;
begin
  update private.penyiapan_klinik
     set bagian = bagian || jsonb_build_object(p_bagian, 'selesai'),
         status = case when status = 'selesai' then status else 'berjalan' end, updated_at = now()
   where clinic_id = p_clinic returning bagian into v_bagian;
  v_balasan := jsonb_build_object('ok', true) || p_hasil || jsonb_build_object('kemajuan', v_bagian);
  update private.penyiapan_klinik set kunci = kunci || jsonb_build_object(p_bagian, jsonb_build_object('kunci', p_kunci, 'balasan', v_balasan))
   where clinic_id = p_clinic;
  return v_balasan;
end;
$function$;

/* ───────── Aturan bawaan yang menempel ke staf ───────── */

/* Jadwal praktik dari jam buka. false bila klinik tidak punya bawaan atau dokter sudah punya jadwal sendiri. */
create or replace function private.terapkan_jadwal_bawaan(p_clinic uuid, p_dokter uuid)
returns boolean language plpgsql security definer set search_path = ''
as $function$
declare v_jadwal jsonb; j jsonb; b public.doctor_schedules;
begin
  select jadwal into v_jadwal from private.penyiapan_klinik where clinic_id = p_clinic;
  if v_jadwal is null then return false; end if;
  if exists (select 1 from public.doctor_schedules s where s.dokter_id = p_dokter
              and not private.milik_penyiapan(p_clinic, 'doctor_schedules', s.id, to_jsonb(s))) then return false; end if;
  with h as (delete from public.doctor_schedules where dokter_id = p_dokter returning id)
  delete from private.penyiapan_jejak where tabel = 'doctor_schedules' and baris_id in (select id from h);
  for j in select e from jsonb_array_elements(v_jadwal) e loop
    insert into public.doctor_schedules (clinic_id, dokter_id, hari, jam_mulai, jam_selesai, is_active)
    values (p_clinic, p_dokter, (j ->> 'hari')::smallint, (j ->> 'jam_mulai')::time, (j ->> 'jam_selesai')::time, true) returning * into b;
    perform private.catat_jejak(p_clinic, 'doctor_schedules', b.id, to_jsonb(b));
  end loop;
  return true;
end;
$function$;

/* Aturan gaji/fee menurut peran. false bila tidak ada bawaan yang lengkap atau staf sudah punya aturan sendiri. */
create or replace function private.terapkan_gaji_bawaan(p_clinic uuid, p_user uuid, p_peran text, p_nama text)
returns boolean language plpgsql security definer set search_path = ''
as $function$
declare a jsonb; b public.staff_compensation_profiles; v_ada boolean;
begin
  if p_peran not in ('dokter', 'resepsionis') then return false; end if;
  select nullif(gaji -> p_peran, 'null'::jsonb) into a from private.penyiapan_klinik where clinic_id = p_clinic;
  if not found then return false; end if;
  select * into b from public.staff_compensation_profiles where clinic_id = p_clinic and user_id = p_user order by created_at limit 1 for update;
  v_ada := found;
  if v_ada and not private.milik_penyiapan(p_clinic, 'staff_compensation_profiles', b.id, to_jsonb(b)) then return false; end if;
  if a is null or not coalesce((a ->> 'lengkap')::boolean, false) then
    if v_ada and a is null and not exists (select 1 from public.payroll_items where staff_profile_id = b.id)
       and not exists (select 1 from public.staff_treatment_fee_rules where staff_profile_id = b.id)
       and not exists (select 1 from public.staff_fee_tiers where staff_profile_id = b.id)
       and not exists (select 1 from public.clinic_bonus_rules where staff_profile_id = b.id) then
      delete from public.staff_compensation_profiles where id = b.id;
      delete from private.penyiapan_jejak where tabel = 'staff_compensation_profiles' and baris_id = b.id;
    end if;
    return false;
  end if;
  if v_ada then
    update public.staff_compensation_profiles
       set staff_category = p_peran, compensation_scheme = a ->> 'compensation_scheme',
           base_salary_idr = coalesce((a ->> 'base_salary_idr')::numeric, 0),
           default_fee_type = coalesce(a ->> 'default_fee_type', 'persen_net'),
           default_fee_value = coalesce((a ->> 'default_fee_value')::numeric, 0),
           modal_deduction_mode = coalesce(a ->> 'modal_deduction_mode', 'bahan_dan_lab')
     where id = b.id returning * into b;
  else
    insert into public.staff_compensation_profiles (clinic_id, user_id, full_name, staff_category, compensation_scheme, base_salary_idr,
                                                    default_fee_type, default_fee_value, modal_deduction_mode, is_active)
    values (p_clinic, p_user, left(btrim(p_nama), 120), p_peran, a ->> 'compensation_scheme', coalesce((a ->> 'base_salary_idr')::numeric, 0),
            coalesce(a ->> 'default_fee_type', 'persen_net'), coalesce((a ->> 'default_fee_value')::numeric, 0),
            coalesce(a ->> 'modal_deduction_mode', 'bahan_dan_lab'), true) returning * into b;
  end if;
  perform private.catat_jejak(p_clinic, 'staff_compensation_profiles', b.id, to_jsonb(b));
  return true;
end;
$function$;

/* Berlaku untuk semua jalur tambah staf (admin-create-user, console, SQL). Tidak pernah menggagalkan penambahan akun. */
create or replace function private.staf_baru_ikut_bawaan()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  -- Tunggu bila manajer sedang menyimpan penyiapan, supaya aturan terbaru yang terpasang.
  perform 1 from private.penyiapan_klinik where clinic_id = new.clinic_id for share;
  if not found then return null; end if;
  if new.role = 'dokter' then perform private.terapkan_jadwal_bawaan(new.clinic_id, new.id); end if;
  perform private.terapkan_gaji_bawaan(new.clinic_id, new.id, new.role, new.full_name);
  return null;
exception when others then
  raise warning 'Bawaan klinik tidak terpasang untuk staf %: %', new.id, sqlerrm;
  return null;
end;
$function$;
drop trigger if exists zz_staf_baru_ikut_bawaan on public.users;
create trigger zz_staf_baru_ikut_bawaan after insert on public.users
  for each row execute function private.staf_baru_ikut_bawaan();
drop trigger if exists zz_staf_ganti_peran_ikut_bawaan on public.users;
create trigger zz_staf_ganti_peran_ikut_bawaan after update of role on public.users
  for each row when (old.role is distinct from new.role) execute function private.staf_baru_ikut_bawaan();

/* Pembagi biaya bulan berjalan. Hanya bila total dan perkiraan pasien ada, dan klinik belum pernah mengatur target sendiri. */
create or replace function private.hitung_target_penyiapan(p_clinic uuid)
returns void language plpgsql security definer set search_path = ''
as $function$
declare v_per date := date_trunc('month', now() at time zone 'Asia/Jakarta')::date; v_total numeric; v_bobot numeric; t public.overhead_monthly_target;
begin
  select bobot into v_bobot from private.penyiapan_klinik where clinic_id = p_clinic;
  select coalesce(sum(jumlah_bulanan), 0) into v_total from public.overhead_costs where clinic_id = p_clinic and coalesce(aktif, true);
  if exists (select 1 from public.overhead_monthly_target x where x.clinic_id = p_clinic and x.periode <= v_per
              and not private.milik_penyiapan(p_clinic, 'overhead_monthly_target', x.id, to_jsonb(x))) then return; end if;
  if v_total <= 0 or coalesce(v_bobot, 0) <= 0 then
    delete from public.overhead_monthly_target where clinic_id = p_clinic and periode = v_per;
    return;
  end if;
  insert into public.overhead_monthly_target (clinic_id, periode, total_overhead_bulanan, total_bobot_estimasi, catatan)
  values (p_clinic, v_per, v_total, v_bobot, 'Perkiraan dari penyiapan klinik')
  on conflict (clinic_id, periode) do update set total_overhead_bulanan = excluded.total_overhead_bulanan, total_bobot_estimasi = excluded.total_bobot_estimasi
  returning * into t;
  perform private.catat_jejak(p_clinic, 'overhead_monthly_target', t.id, to_jsonb(t));
end;
$function$;

/* Isi setelan yang kosong atau masih isian penyiapan. null = tidak ada nilai, true = tersimpan, false = dibiarkan. */
create or replace function private.isi_setelan_penyiapan(p_clinic uuid, p_key text, p_nilai text)
returns boolean language plpgsql security definer set search_path = ''
as $function$
declare s public.clinic_settings;
begin
  if p_nilai is null then return null; end if;
  select * into s from public.clinic_settings where clinic_id = p_clinic and key = p_key for update;
  if found and nullif(btrim(coalesce(s.value, '')), '') is not null
     and not private.milik_penyiapan(p_clinic, 'clinic_settings', s.id, to_jsonb(s)) then return false; end if;
  insert into public.clinic_settings (clinic_id, key, value) values (p_clinic, p_key, p_nilai)
  on conflict (clinic_id, key) do update set value = excluded.value, updated_at = now() returning * into s;
  perform private.catat_jejak(p_clinic, 'clinic_settings', s.id, to_jsonb(s));
  return true;
end;
$function$;

/* Kontrol ulang memakai aturan bawaan yang sudah ada: hanya tindakan yang belum punya aturan. */
create or replace function private.isi_kontrol_ulang(p_clinic uuid)
returns void language plpgsql security definer set search_path = ''
as $function$
declare v_dulu uuid[] := array(select id from public.recall_sop where clinic_id = p_clinic); r public.recall_sop;
begin
  perform public.recall_sop_isi_default(p_clinic);
  for r in select * from public.recall_sop where clinic_id = p_clinic and id <> all (v_dulu) loop
    perform private.catat_jejak(p_clinic, 'recall_sop', r.id, to_jsonb(r));
  end loop;
end;
$function$;

/* ───────── Status dan kemajuan ───────── */

create or replace function public.penyiapan_klinik_status()
returns jsonb language plpgsql stable security definer set search_path = ''
as $function$
declare v uuid := public.get_user_clinic_id(); p private.penyiapan_klinik;
begin
  if v is null or public.get_user_role() is distinct from 'admin' then return jsonb_build_object('boleh', false); end if;
  select * into p from private.penyiapan_klinik where clinic_id = v;
  return jsonb_build_object(
    'boleh', true,
    'kosong', not (exists (select 1 from public.treatments where clinic_id = v) or exists (select 1 from public.overhead_costs where clinic_id = v)
                or exists (select 1 from public.master_bahan where clinic_id = v) or exists (select 1 from public.patients where clinic_id = v)
                or exists (select 1 from public.visits where clinic_id = v)),
    'status', coalesce(p.status, 'belum'), 'layar', p.layar, 'bagian', coalesce(p.bagian, '{}'::jsonb), 'draf', coalesce(p.draf, '{}'::jsonb),
    'ada', jsonb_build_object(
      'nama', coalesce((select nullif(btrim(value), '') from public.clinic_settings where clinic_id = v and key = 'clinic_name'),
                       (select name from public.clinics where id = v)),
      'alamat', coalesce((select s.value from public.clinic_settings s where s.clinic_id = v and s.key = 'clinic_address'
                           and not private.milik_penyiapan(v, 'clinic_settings', s.id, to_jsonb(s))), ''),
      'telepon', coalesce((select s.value from public.clinic_settings s where s.clinic_id = v and s.key = 'clinic_phone'
                           and not private.milik_penyiapan(v, 'clinic_settings', s.id, to_jsonb(s))), ''),
      'tindakan', (select coalesce(jsonb_agg(jsonb_build_object('kode', t.kode_treatment, 'nama', t.nama_treatment) order by t.nama_treatment), '[]'::jsonb)
                     from public.treatments t where t.clinic_id = v and not private.milik_penyiapan(v, 'treatments', t.id, to_jsonb(t))),
      'biaya', (select coalesce(jsonb_agg(o.nama_biaya order by o.nama_biaya), '[]'::jsonb)
                  from public.overhead_costs o where o.clinic_id = v and not private.milik_penyiapan(v, 'overhead_costs', o.id, to_jsonb(o))),
      'bahan', (select coalesce(jsonb_agg(jsonb_build_object('kode', m.kode_bahan, 'nama', m.nama_bahan) order by m.nama_bahan), '[]'::jsonb)
                  from public.master_bahan m where m.clinic_id = v and not private.milik_penyiapan(v, 'master_bahan', m.id, to_jsonb(m))),
      'dokter', (select count(*) from public.users where clinic_id = v and role = 'dokter' and status in ('invited', 'active'))));
end;
$function$;

create or replace function public.penyiapan_klinik_kemajuan(p_status text, p_layar text default null, p_bagian jsonb default '{}'::jsonb, p_draf jsonb default null)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v uuid := private.penyiapan_manajer(); v_bagian jsonb;
begin
  if p_status is null or p_status not in ('berjalan', 'dilewati') then raise exception 'Status penyiapan tidak dikenal.'; end if;
  if char_length(p_layar) > 60 then raise exception 'Layar penyiapan tidak dikenal.'; end if;
  if p_draf is not null and jsonb_typeof(p_draf) <> 'null' and (jsonb_typeof(p_draf) <> 'object' or octet_length(p_draf::text) > 200000) then
    raise exception 'Isian sementara tidak bisa disimpan.';
  end if;
  if p_bagian is not null and jsonb_typeof(p_bagian) not in ('null', 'object') then raise exception 'Bagian penyiapan tidak dikenal.'; end if;
  -- Hanya "dilewati" yang boleh datang dari aplikasi; "selesai" ditentukan oleh fungsi simpan masing-masing bagian.
  select coalesce(jsonb_object_agg(b, 'dilewati'), '{}'::jsonb) into v_bagian
    from unnest(array['profil', 'layanan', 'keuangan', 'stok']) b
   where jsonb_typeof(p_bagian) = 'object' and p_bagian ->> b = 'dilewati';
  insert into private.penyiapan_klinik (clinic_id) values (v) on conflict do nothing;
  update private.penyiapan_klinik k
     set status = case when k.status = 'selesai' then k.status else p_status end, layar = p_layar,
         bagian = v_bagian || coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(k.bagian) e where e.value = '"selesai"'::jsonb), '{}'::jsonb),
         draf = coalesce(nullif(p_draf, 'null'::jsonb), k.draf), updated_at = now()
   where k.clinic_id = v;
  return jsonb_build_object('ok', true);
end;
$function$;

/* ───────── Empat bagian ───────── */

create or replace function public.penyiapan_klinik_profil(p_isi jsonb, p_kunci uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v uuid := private.penyiapan_manajer(); v_lama jsonb := private.penyiapan_mulai(v, 'profil', p_isi, p_kunci);
  v_alamat text; v_telepon text; v_ukuran text; v_pasien numeric; j jsonb; v_jadwal jsonb := '[]'; v_hari numeric; v_mulai text; v_selesai text;
  v_tambah jsonb := '{}'; v_biar jsonb := '{}'; v_ok boolean; d record; v_n integer := 0; v_dokter integer := 0;
begin
  if v_lama is not null then return v_lama; end if;
  v_alamat := private.isian_teks(p_isi, 'alamat', 'Alamat klinik', 300);
  v_telepon := private.isian_teks(p_isi, 'telepon', 'Nomor telepon klinik', 30);
  v_ukuran := private.isian_teks(p_isi, 'ukuran', 'Ukuran klinik', 30);
  v_pasien := private.isian_angka(p_isi, 'pasien_per_hari', 'Perkiraan pasien per hari', 1000);
  if jsonb_array_length(private.isian_daftar(p_isi, 'jadwal', 'jam buka', 7)) = 0 then raise exception 'Pilih paling sedikit satu hari buka.'; end if;
  for j in select e from jsonb_array_elements(p_isi -> 'jadwal') e loop
    v_hari := private.isian_angka(j, 'hari', 'Hari buka', 6, true);
    v_mulai := left(private.isian_teks(j, 'jam_mulai', 'Jam buka', 8, true), 5); v_selesai := left(private.isian_teks(j, 'jam_selesai', 'Jam tutup', 8, true), 5);
    if v_hari <> trunc(v_hari) or v_mulai !~ '^([01]\d|2[0-3]):[0-5]\d$' or v_selesai !~ '^([01]\d|2[0-3]):[0-5]\d$' then raise exception 'Jam buka tidak sah.'; end if;
    if v_selesai <= v_mulai then raise exception 'Jam tutup harus sesudah jam buka.'; end if;
    if exists (select 1 from jsonb_array_elements(v_jadwal) x where (x ->> 'hari')::int = v_hari::int) then raise exception 'Hari buka tercatat dua kali.'; end if;
    v_jadwal := v_jadwal || jsonb_build_object('hari', v_hari::int, 'jam_mulai', v_mulai, 'jam_selesai', v_selesai);
  end loop;

  v_ok := private.isi_setelan_penyiapan(v, 'clinic_address', v_alamat);
  if v_ok then v_tambah := v_tambah || '{"alamat": 1}'; elsif not v_ok then v_biar := v_biar || '{"alamat": 1}'; end if;
  v_ok := private.isi_setelan_penyiapan(v, 'clinic_phone', v_telepon);
  if v_ok then v_tambah := v_tambah || '{"telepon": 1}'; elsif not v_ok then v_biar := v_biar || '{"telepon": 1}'; end if;

  update private.penyiapan_klinik set jadwal = v_jadwal, ukuran = v_ukuran, pasien_per_hari = v_pasien where clinic_id = v;
  for d in select id from public.users where clinic_id = v and role = 'dokter' and status in ('invited', 'active') loop
    v_dokter := v_dokter + 1;
    if private.terapkan_jadwal_bawaan(v, d.id) then v_n := v_n + 1; end if;
  end loop;
  if v_n > 0 then v_tambah := v_tambah || jsonb_build_object('jadwal', v_n); end if;
  if v_dokter > v_n then v_biar := v_biar || jsonb_build_object('jadwal', v_dokter - v_n); end if;
  return private.penyiapan_catat(v, 'profil', p_kunci, jsonb_build_object('ditambah', v_tambah, 'dibiarkan', v_biar, 'belum_diisi', '{}'::jsonb));
end;
$function$;

create or replace function public.penyiapan_klinik_layanan(p_isi jsonb, p_kunci uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v uuid := private.penyiapan_manajer(); v_lama jsonb := private.penyiapan_mulai(v, 'layanan', p_isi, p_kunci);
  e jsonb; t public.treatments; v_kode text; v_nama text; v_kategori text; v_harga numeric; v_durasi numeric; v_tier text; v_icd text;
  v_kirim text[] := '{}'; v_tambah integer := 0; v_biar integer := 0; v_ada boolean;
begin
  if v_lama is not null then return v_lama; end if;
  if jsonb_array_length(private.isian_daftar(p_isi, 'tindakan', 'tindakan', 200)) = 0
     and not exists (select 1 from public.treatments where clinic_id = v) then raise exception 'Pilih paling sedikit satu tindakan.'; end if;
  for e in select x from jsonb_array_elements(private.isian_daftar(p_isi, 'tindakan', 'tindakan', 200)) x loop
    v_nama := private.isian_teks(e, 'nama_treatment', 'Nama tindakan', 120, true);
    v_kode := private.isian_teks(e, 'kode_treatment', 'Kode ' || v_nama, 30, true);
    v_kategori := private.isian_teks(e, 'kategori', 'Kategori ' || v_nama, 60);
    if coalesce(jsonb_typeof(e -> 'harga_dasar'), 'null') = 'null' then raise exception '% belum ada harganya.', v_nama; end if;
    v_harga := private.isian_angka(e, 'harga_dasar', 'Harga ' || v_nama, 1000000000, true);
    v_durasi := coalesce(private.isian_angka(e, 'durasi_menit', 'Durasi ' || v_nama, 1440), 30);
    v_tier := coalesce(private.isian_teks(e, 'tier', 'Tingkat ' || v_nama, 10), 'sedang');
    v_icd := private.isian_teks(e, 'kode_icd9cm', 'Kode ICD-9-CM ' || v_nama, 10);
    if v_tier not in ('ringan', 'sedang', 'berat') then raise exception 'Tingkat % tidak dikenal.', v_nama; end if;
    if v_icd is not null and v_icd !~ '^\d{2}(\.\d{1,2})?$' then raise exception 'Kode ICD-9-CM % tidak sah.', v_nama; end if;
    v_kirim := v_kirim || lower(v_kode);
    select * into t from public.treatments x where x.clinic_id = v and (private.nama_sama(x.kode_treatment, v_kode) or private.nama_sama(x.nama_treatment, v_nama))
     order by private.nama_sama(x.kode_treatment, v_kode) desc, x.created_at limit 1 for update;
    v_ada := found;
    if v_ada and not private.milik_penyiapan(v, 'treatments', t.id, to_jsonb(t)) then v_biar := v_biar + 1; continue; end if;
    if v_ada then
      update public.treatments set kode_treatment = v_kode, nama_treatment = v_nama, kategori = v_kategori, harga_dasar = v_harga,
             durasi_menit = v_durasi::int, tier = v_tier, kode_icd9cm = v_icd where id = t.id returning * into t;
    else
      insert into public.treatments (clinic_id, kode_treatment, nama_treatment, kategori, harga_dasar, durasi_menit, tier, kode_icd9cm, is_active)
      values (v, v_kode, v_nama, v_kategori, v_harga, v_durasi::int, v_tier, v_icd, true) returning * into t;
    end if;
    perform private.catat_jejak(v, 'treatments', t.id, to_jsonb(t));
    v_tambah := v_tambah + 1;
  end loop;

  -- Tindakan bawaan yang tidak dipilih lagi: dihapus hanya bila belum disentuh dan belum dipakai di mana pun.
  for t in select x.* from public.treatments x where x.clinic_id = v and lower(btrim(x.kode_treatment)) <> all (v_kirim)
            and private.milik_penyiapan(v, 'treatments', x.id, to_jsonb(x))
            and not exists (select 1 from public.visit_treatments r where r.treatment_id = x.id)
            and not exists (select 1 from public.treatment_plan_stages r where r.treatment_id = x.id)
            and not exists (select 1 from public.staff_treatment_fee_rules r where r.treatment_id = x.id)
            and not exists (select 1 from public.treatment_education r where r.treatment_id = x.id)
            and not exists (select 1 from public.recall_sop r where r.treatment_id = x.id
                             and not private.milik_penyiapan(v, 'recall_sop', r.id, to_jsonb(r)))
            and not exists (select 1 from public.treatment_materials r where r.treatment_id = x.id
                             and not private.milik_penyiapan(v, 'treatment_materials', r.id, to_jsonb(r))) loop
    delete from private.penyiapan_jejak where (tabel = 'treatments' and baris_id = t.id)
        or (tabel = 'treatment_materials' and baris_id in (select id from public.treatment_materials where treatment_id = t.id))
        or (tabel = 'recall_sop' and baris_id in (select id from public.recall_sop where treatment_id = t.id));
    delete from public.treatments where id = t.id;
  end loop;

  perform private.isi_kontrol_ulang(v);
  perform private.isi_templat_bawaan(v);
  return private.penyiapan_catat(v, 'layanan', p_kunci, jsonb_build_object('ditambah', jsonb_build_object('tindakan', v_tambah),
    'dibiarkan', jsonb_build_object('tindakan', v_biar), 'belum_diisi', '{}'::jsonb));
end;
$function$;

create or replace function public.penyiapan_klinik_keuangan(p_isi jsonb, p_kunci uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v uuid := private.penyiapan_manajer(); v_lama jsonb := private.penyiapan_mulai(v, 'keuangan', p_isi, p_kunci);
  e jsonb; o public.overhead_costs; v_nama text; v_kategori text; v_catatan text; v_jumlah numeric; v_kirim text[] := '{}'; v_ada boolean;
  v_tambah integer := 0; v_biar integer := 0; v_kosong integer := 0; v_gaji jsonb := '{}'; v_peran text; g jsonb; u record;
  v_skema text; v_pokok numeric; v_fee text; v_nilai numeric; v_modal text; v_gn integer := 0; v_gb integer := 0;
begin
  if v_lama is not null then return v_lama; end if;
  for e in select x from jsonb_array_elements(private.isian_daftar(p_isi, 'biaya', 'biaya', 60)) x loop
    v_nama := private.isian_teks(e, 'nama_biaya', 'Nama biaya', 100, true);
    v_kategori := coalesce(private.isian_teks(e, 'kategori', 'Kategori ' || v_nama, 60), 'Lainnya');
    v_catatan := private.isian_teks(e, 'catatan', 'Catatan ' || v_nama, 200);
    v_jumlah := private.isian_angka(e, 'jumlah_bulanan', 'Nominal ' || v_nama, 1000000000);
    if v_jumlah is null then v_kosong := v_kosong + 1; continue; end if;   -- jumlah wajib di tabel: tidak dibuat, bukan Rp 0
    v_kirim := v_kirim || lower(v_nama);
    select * into o from public.overhead_costs x where x.clinic_id = v and private.nama_sama(x.nama_biaya, v_nama) order by x.created_at limit 1 for update;
    v_ada := found;
    if v_ada and not private.milik_penyiapan(v, 'overhead_costs', o.id, to_jsonb(o)) then v_biar := v_biar + 1; continue; end if;
    if v_ada then
      update public.overhead_costs set nama_biaya = v_nama, kategori = v_kategori, jumlah_bulanan = v_jumlah, catatan = v_catatan where id = o.id returning * into o;
    else
      insert into public.overhead_costs (clinic_id, nama_biaya, kategori, jumlah_bulanan, aktif, catatan)
      values (v, v_nama, v_kategori, v_jumlah, true, v_catatan) returning * into o;
    end if;
    perform private.catat_jejak(v, 'overhead_costs', o.id, to_jsonb(o));
    v_tambah := v_tambah + 1;
  end loop;
  with h as (delete from public.overhead_costs x where x.clinic_id = v and lower(btrim(x.nama_biaya)) <> all (v_kirim)
               and private.milik_penyiapan(v, 'overhead_costs', x.id, to_jsonb(x)) returning x.id)
  delete from private.penyiapan_jejak where tabel = 'overhead_costs' and baris_id in (select id from h);

  if jsonb_typeof(p_isi -> 'gaji') not in ('object', 'null') then raise exception 'Isian gaji tidak bisa dibaca. Muat ulang halaman, lalu coba lagi.'; end if;
  foreach v_peran in array array['dokter', 'perawat', 'resepsionis'] loop
    g := nullif(p_isi -> 'gaji' -> v_peran, 'null'::jsonb);
    continue when g is null;
    if jsonb_typeof(g) <> 'object' then raise exception 'Isian gaji % tidak bisa dibaca. Muat ulang halaman, lalu coba lagi.', v_peran; end if;
    v_skema := private.isian_teks(g, 'compensation_scheme', 'Cara bayar ' || v_peran, 30, true);
    v_pokok := private.isian_angka(g, 'base_salary_idr', 'Gaji ' || v_peran, 1000000000);
    v_fee := private.isian_teks(g, 'default_fee_type', 'Jenis tambahan ' || v_peran, 30);
    v_nilai := private.isian_angka(g, 'default_fee_value', 'Tambahan ' || v_peran, 1000000000);
    v_modal := private.isian_teks(g, 'modal_deduction_mode', 'Potongan modal ' || v_peran, 30);
    if v_skema not in ('gaji_saja', 'fee_saja', 'fee_plus_gaji') or v_fee not in ('persen_net', 'nominal_per_tindakan', 'nominal_per_pasien')
       or v_modal not in ('bahan_dan_lab', 'bahan_lab_dan_overhead', 'bruto') then raise exception 'Cara bayar % tidak dikenal.', v_peran; end if;
    if v_fee = 'persen_net' and v_nilai > 100 then raise exception 'Persentase % paling besar 100.', v_peran; end if;
    v_gaji := v_gaji || jsonb_build_object(v_peran, jsonb_build_object('compensation_scheme', v_skema, 'base_salary_idr', v_pokok,
      'default_fee_type', v_fee, 'default_fee_value', v_nilai, 'modal_deduction_mode', v_modal,
      'lengkap', (v_skema = 'fee_saja' or v_pokok is not null) and (v_skema = 'gaji_saja' or (v_fee is not null and v_nilai is not null))));
  end loop;

  update private.penyiapan_klinik set gaji = v_gaji, bobot = private.isian_angka(p_isi, 'bobot_estimasi', 'Perkiraan tindakan sebulan', 10000000) where clinic_id = v;
  perform private.hitung_target_penyiapan(v);
  for u in select id, role, full_name from public.users where clinic_id = v and role in ('dokter', 'resepsionis') and status in ('invited', 'active') loop
    if private.terapkan_gaji_bawaan(v, u.id, u.role, u.full_name) then v_gn := v_gn + 1;
    elsif coalesce((v_gaji -> u.role ->> 'lengkap')::boolean, false) then v_gb := v_gb + 1; end if;
  end loop;
  return private.penyiapan_catat(v, 'keuangan', p_kunci, jsonb_build_object('ditambah', jsonb_build_object('biaya', v_tambah, 'gaji', v_gn),
    'dibiarkan', jsonb_build_object('biaya', v_biar, 'gaji', v_gb), 'belum_diisi', jsonb_build_object('biaya', v_kosong)));
end;
$function$;

create or replace function public.penyiapan_klinik_stok(p_isi jsonb, p_kunci uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v uuid := private.penyiapan_manajer(); v_lama jsonb := private.penyiapan_mulai(v, 'stok', p_isi, p_kunci);
  e jsonb; m public.master_bahan; t record; r record; tm public.treatment_materials; v_takaran jsonb;
  v_nama text; v_kode text; v_stok numeric; v_min numeric; v_harga numeric; v_satuan text; v_kategori text; v_qty numeric; v_dulu numeric; v_dulu_belum boolean; v_ada boolean; v_oid uuid;
  v_kirim text[] := '{}'; v_hari date := (now() at time zone 'Asia/Jakarta')::date; v_ket constant text := 'Stok awal dari penyiapan klinik';
  n_bahan integer := 0; n_stok integer := 0; n_takaran integer := 0; n_biar integer := 0; k_stok integer := 0; k_harga integer := 0; v_n integer;
begin
  if v_lama is not null then return v_lama; end if;
  for e in select x from jsonb_array_elements(private.isian_daftar(p_isi, 'bahan', 'bahan', 400)) x loop
    v_nama := private.isian_teks(e, 'nama_bahan', 'Nama bahan', 120, true);
    v_kode := private.isian_teks(e, 'kode_bahan', 'Kode ' || v_nama, 30, true);
    v_kategori := private.isian_teks(e, 'kategori', 'Kelompok ' || v_nama, 60);
    v_satuan := private.isian_teks(e, 'satuan_dasar', 'Satuan ' || v_nama, 30, true);
    v_stok := private.isian_angka(e, 'stok_awal', 'Jumlah ' || v_nama, 100000000);
    v_min := private.isian_angka(e, 'stok_minimum', 'Batas minimum ' || v_nama, 100000000);
    v_harga := private.isian_angka(e, 'harga_beli', 'Harga beli ' || v_nama, 100000000);
    v_qty := private.isian_angka(e, 'qty_default', 'Jumlah resep ' || v_nama, 999);
    if v_qty is not null and (v_qty < 1 or v_qty <> trunc(v_qty)) then raise exception 'Jumlah resep % tidak sah.', v_nama; end if;
    v_kirim := v_kirim || lower(v_kode);
    select * into m from public.master_bahan x where x.clinic_id = v and (private.nama_sama(x.kode_bahan, v_kode) or private.nama_sama(x.nama_bahan, v_nama))
     order by private.nama_sama(x.kode_bahan, v_kode) desc, x.created_at limit 1 for update;
    v_ada := found;
    if v_ada and not private.milik_penyiapan(v, 'master_bahan', m.id, to_jsonb(m)) then n_biar := n_biar + 1; continue; end if;
    v_dulu := case when v_ada then m.stok_saat_ini else 0 end;
    v_dulu_belum := not v_ada or m.stok_belum_dihitung;
    if not v_ada then
      insert into public.master_bahan (clinic_id, kode_bahan, nama_bahan, satuan_dasar, is_active) values (v, v_kode, v_nama, v_satuan, true) returning * into m;
    end if;
    update public.master_bahan
       set kode_bahan = v_kode, nama_bahan = v_nama, kategori = v_kategori, satuan_dasar = v_satuan, satuan_beli = v_satuan, faktor_konversi = 1,
           stok_minimum = coalesce(v_min, 0), harga_rata2 = coalesce(v_harga, 0), stok_saat_ini = coalesce(v_stok, 0), stok_belum_dihitung = v_stok is null,
           dosis_default = private.isian_teks(e, 'dosis_default', 'Dosis ' || v_nama, 50),
           frekuensi_default = private.isian_teks(e, 'frekuensi_default', 'Aturan pakai ' || v_nama, 50),
           unit_dosis_default = private.isian_teks(e, 'unit_dosis_default', 'Satuan dosis ' || v_nama, 30),
           sediaan_default = private.isian_teks(e, 'sediaan_default', 'Sediaan ' || v_nama, 30),
           rute_default = private.isian_teks(e, 'rute_default', 'Cara pakai ' || v_nama, 30),
           aturan_tambahan_default = private.isian_teks(e, 'aturan_tambahan_default', 'Catatan pakai ' || v_nama, 200), qty_default = v_qty::int
     where id = m.id;
    n_bahan := n_bahan + 1;
    if v_stok is not null and (v_dulu_belum or v_stok <> v_dulu) then
      -- Dicatat sebagai hitungan stok, bukan pembelian, supaya tidak muncul di pengeluaran.
      insert into public.stok_opname (clinic_id, tanggal, material_id, stok_sistem, stok_fisik, catatan, dilakukan_oleh)
      values (v, v_hari, m.id, v_dulu, v_stok, v_ket, auth.uid()) returning id into v_oid;
    end if;
    if coalesce(v_stok, 0) <> v_dulu then
      insert into public.stok_movements (clinic_id, material_id, tipe, jumlah, stok_sebelum, stok_sesudah, referensi_tipe, referensi_id, harga_saat_itu, catatan, created_by)
      values (v, m.id, case when v_stok is null then 'penyesuaian' else 'opname' end, coalesce(v_stok, 0) - v_dulu, v_dulu, coalesce(v_stok, 0),
              'opname', case when v_stok is not null then v_oid end, v_harga, v_ket, auth.uid());
    end if;
    if v_stok is null then k_stok := k_stok + 1; else n_stok := n_stok + 1; end if;
    if v_harga is null then k_harga := k_harga + 1; end if;
    select * into m from public.master_bahan where id = m.id;
    perform private.catat_jejak(v, 'master_bahan', m.id, to_jsonb(m));
  end loop;

  -- Bahan bawaan yang tidak dipilih lagi: dihapus hanya bila belum disentuh dan belum dipakai di mana pun.
  for m in select x.* from public.master_bahan x where x.clinic_id = v and lower(btrim(x.kode_bahan)) <> all (v_kirim)
            and private.milik_penyiapan(v, 'master_bahan', x.id, to_jsonb(x))
            and not exists (select 1 from public.material_purchases y where y.material_id = x.id)
            and not exists (select 1 from public.material_batches y where y.material_id = x.id)
            and not exists (select 1 from public.visit_obat y where y.master_bahan_id = x.id or y.obat_id = x.id)
            and not exists (select 1 from public.visit_treatment_material_overrides y where y.material_id = x.id)
            and not exists (select 1 from public.stok_movements y where y.material_id = x.id and y.catatan is distinct from v_ket)
            and not exists (select 1 from public.stok_opname y where y.material_id = x.id and y.catatan is distinct from v_ket)
            and not exists (select 1 from public.treatment_materials y where y.material_id = x.id
                             and not private.milik_penyiapan(v, 'treatment_materials', y.id, to_jsonb(y))) loop
    delete from private.penyiapan_jejak where (tabel = 'master_bahan' and baris_id = m.id)
        or (tabel = 'treatment_materials' and baris_id in (select id from public.treatment_materials where material_id = m.id));
    delete from public.treatment_materials where material_id = m.id;
    delete from public.stok_movements where material_id = m.id;
    delete from public.stok_opname where material_id = m.id;
    delete from public.master_bahan where id = m.id;
  end loop;

  -- Takaran: hanya untuk tindakan yang resepnya kosong atau seluruhnya masih bawaan.
  v_takaran := private.isian_daftar(p_isi, 'takaran', 'takaran', 3000);
  for e in select x from jsonb_array_elements(v_takaran) x loop
    if private.isian_angka(e, 'qty_rata2', 'Takaran', 1000000, true) <= 0 or private.isian_teks(e, 'kode_treatment', 'Kode tindakan takaran', 30, true) is null
       or private.isian_teks(e, 'kode_bahan', 'Kode bahan takaran', 30, true) is null then raise exception 'Takaran harus lebih dari 0.'; end if;
  end loop;
  for t in select distinct x.id from public.treatments x join jsonb_array_elements(v_takaran) k on private.nama_sama(x.kode_treatment, k ->> 'kode_treatment')
            where x.clinic_id = v and not exists (select 1 from public.treatment_materials y where y.treatment_id = x.id
                                                   and not private.milik_penyiapan(v, 'treatment_materials', y.id, to_jsonb(y))) loop
    with h as (delete from public.treatment_materials where treatment_id = t.id returning id)
    delete from private.penyiapan_jejak where tabel = 'treatment_materials' and baris_id in (select id from h);
    v_n := 0;
    for r in select b.id, max(round((k ->> 'qty_rata2')::numeric, 4)) as qty
               from jsonb_array_elements(v_takaran) k
               join public.treatments x on x.id = t.id and private.nama_sama(x.kode_treatment, k ->> 'kode_treatment')
               join public.master_bahan b on b.clinic_id = v and private.nama_sama(b.kode_bahan, k ->> 'kode_bahan') group by b.id loop
      insert into public.treatment_materials (clinic_id, treatment_id, material_id, qty_rata2, wajib, wastage_percent, catatan)
      values (v, t.id, r.id, r.qty, true, 0, 'Bawaan Dentiva') returning * into tm;
      perform private.catat_jejak(v, 'treatment_materials', tm.id, to_jsonb(tm));
      v_n := v_n + 1;
    end loop;
    if v_n > 0 then n_takaran := n_takaran + 1; end if;
  end loop;
  return private.penyiapan_catat(v, 'stok', p_kunci, jsonb_build_object('ditambah', jsonb_build_object('bahan', n_bahan, 'stok', n_stok, 'takaran', n_takaran),
    'dibiarkan', jsonb_build_object('bahan', n_biar), 'belum_diisi', jsonb_build_object('stok', k_stok, 'harga_beli', k_harga)));
end;
$function$;

create or replace function public.penyiapan_klinik_selesai()
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v uuid := private.penyiapan_manajer();
begin
  insert into private.penyiapan_klinik (clinic_id) values (v) on conflict do nothing;
  perform 1 from private.penyiapan_klinik where clinic_id = v for update;
  perform private.isi_kontrol_ulang(v);
  perform private.isi_templat_bawaan(v);
  update private.penyiapan_klinik set status = 'selesai', layar = null, updated_at = now() where clinic_id = v;
  return jsonb_build_object('ok', true, 'kontrol_ulang', (select count(*) from public.recall_sop where clinic_id = v and perlu));
end;
$function$;

/* Aturan gaji bawaan untuk mengisi formulir staf tanpa akun (perawat). null bila klinik tidak punya bawaan. */
create or replace function public.penyiapan_klinik_gaji_bawaan()
returns jsonb language plpgsql stable security definer set search_path = ''
as $function$
declare v uuid := private.penyiapan_manajer();
begin
  return (select nullif(gaji, '{}'::jsonb) from private.penyiapan_klinik where clinic_id = v);
end;
$function$;

/* ───────── Hak akses ───────── */
do $hak$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where (n.nspname = 'private' and p.proname in ('penyiapan_manajer', 'isian_teks', 'isian_angka', 'isian_daftar', 'nama_sama', 'penyiapan_mulai', 'penyiapan_catat',
                    'terapkan_jadwal_bawaan', 'terapkan_gaji_bawaan', 'staf_baru_ikut_bawaan', 'hitung_target_penyiapan', 'isi_setelan_penyiapan', 'isi_kontrol_ulang'))
               or (n.nspname = 'public' and p.proname like 'penyiapan\_klinik\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end
$hak$;
grant execute on function public.penyiapan_klinik_status() to authenticated;
grant execute on function public.penyiapan_klinik_kemajuan(text, text, jsonb, jsonb) to authenticated;
grant execute on function public.penyiapan_klinik_profil(jsonb, uuid) to authenticated;
grant execute on function public.penyiapan_klinik_layanan(jsonb, uuid) to authenticated;
grant execute on function public.penyiapan_klinik_keuangan(jsonb, uuid) to authenticated;
grant execute on function public.penyiapan_klinik_stok(jsonb, uuid) to authenticated;
grant execute on function public.penyiapan_klinik_selesai() to authenticated;
grant execute on function public.penyiapan_klinik_gaji_bawaan() to authenticated;

-- Pembatalan (aplikasi kembali seperti sebelum ada penyiapan; data yang sudah diisi klinik tidak hilang):
--   drop trigger zz_staf_baru_ikut_bawaan on public.users; drop trigger zz_staf_ganti_peran_ikut_bawaan on public.users;
--   drop function public.penyiapan_klinik_status(), public.penyiapan_klinik_kemajuan(text, text, jsonb, jsonb), public.penyiapan_klinik_profil(jsonb, uuid),
--     public.penyiapan_klinik_layanan(jsonb, uuid), public.penyiapan_klinik_keuangan(jsonb, uuid), public.penyiapan_klinik_stok(jsonb, uuid),
--     public.penyiapan_klinik_selesai(), public.penyiapan_klinik_gaji_bawaan();
