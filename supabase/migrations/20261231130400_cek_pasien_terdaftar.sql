-- F14 & F30 (uji klinik ramai 24 Des 2026): kenali pasien yang sudah terdaftar sebelum didaftarkan atau diimpor lagi.
-- Data pasien terenkripsi, jadi pencocokan dilakukan di server; yang kembali hanya No. RM dan namanya.
create or replace function public.cek_pasien_terdaftar(p_baris jsonb)
returns table (indeks integer, no_rm text, nama text, alasan text)
language plpgsql stable security definer set search_path = ''
as $function$
declare v_clinic uuid := public.get_user_clinic_id();
begin
  if v_clinic is null or coalesce(public.get_user_role(), '') not in ('resepsionis', 'dokter') then
    raise exception 'Akses ditolak' using errcode = '42501';
  end if;
  if jsonb_typeof(p_baris) is distinct from 'array' or jsonb_array_length(p_baris) > 5000 then
    raise exception 'Daftar pasien tidak valid (maksimal 5000 baris)' using errcode = '22023';
  end if;
  return query
  with b as materialized (
    select (o.n - 1)::integer as i,
           nullif(regexp_replace(coalesce(o.x ->> 'nik', ''), '\D', '', 'g'), '') as nik,
           nullif(lower(regexp_replace(btrim(coalesce(o.x ->> 'nama', '')), '\s+', ' ', 'g')), '') as nama,
           nullif(o.x ->> 'tanggal_lahir', '')::date as tgl,
           nullif(regexp_replace(regexp_replace(coalesce(o.x ->> 'no_wa', ''), '\D', '', 'g'), '^(62|0)', ''), '') as wa
      from jsonb_array_elements(p_baris) with ordinality o(x, n)
  ), p as materialized (
    select pt.no_rm::text as no_rm, private.decrypt_for_clinic(pt.nama_lengkap::text, v_clinic) as nama_asli, pt.tanggal_lahir as tgl,
           case when pt.nik is not null and exists (select 1 from b where b.nik is not null)
                then nullif(regexp_replace(coalesce(private.decrypt_for_clinic(pt.nik::text, v_clinic), ''), '\D', '', 'g'), '') end as nik,
           case when pt.no_wa is not null and exists (select 1 from b where b.wa is not null)
                then nullif(regexp_replace(regexp_replace(coalesce(private.decrypt_for_clinic(pt.no_wa::text, v_clinic), ''), '\D', '', 'g'), '^(62|0)', ''), '') end as wa
      from public.patients pt
     where pt.clinic_id = v_clinic and pt.deleted_at is null
  ), c as (
    select b.i, p.no_rm, p.nama_asli, 'nik' as alasan, 1 as urut from b join p on b.nik is not null and b.nik = p.nik
    union all
    select b.i, p.no_rm, p.nama_asli, 'nama', 2
      from b join p on b.nama is not null and b.nama = lower(regexp_replace(btrim(coalesce(p.nama_asli, '')), '\s+', ' ', 'g'))
       and (b.tgl = p.tgl or ((b.tgl is null or p.tgl is null) and (b.wa = p.wa or (b.wa is null and p.wa is null))))
       -- Nama & tanggal lahir sama tetapi NIK-nya jelas berbeda = orang lain.
       and not (b.nik is not null and p.nik is not null and b.nik <> p.nik)
  )
  select distinct on (c.i) c.i, c.no_rm, c.nama_asli, c.alasan from c order by c.i, c.urut, c.no_rm;
end;
$function$;
revoke all on function public.cek_pasien_terdaftar(jsonb) from public, anon;
grant execute on function public.cek_pasien_terdaftar(jsonb) to authenticated;

-- Pencarian pasien: nama, WA, dan alamat terenkripsi. Dulu aplikasi hanya mendekripsi 200 pasien terbaru,
-- sehingga pasien lama tidak ditemukan. Pencarian dikerjakan server atas seluruh pasien klinik; yang kembali hanya id.
create or replace function public.cari_pasien_id(p_kata text, p_batas integer default 500)
returns setof uuid language plpgsql stable security definer set search_path = ''
as $function$
declare v_clinic uuid := public.get_user_clinic_id();
        v_kata text := lower(regexp_replace(btrim(coalesce(p_kata, '')), '\s+', ' ', 'g'));
        v_angka text := regexp_replace(regexp_replace(coalesce(p_kata, ''), '\D', '', 'g'), '^(62|0)', '');
begin
  if v_clinic is null or coalesce(public.get_user_role(), '') not in ('resepsionis', 'dokter') then
    raise exception 'Akses ditolak' using errcode = '42501';
  end if;
  if length(v_kata) < 2 then return; end if;
  return query
    select p.id from public.patients p
     where p.clinic_id = v_clinic and p.deleted_at is null
       and (strpos(lower(coalesce(p.no_rm, '')), v_kata) > 0 or strpos(lower(coalesce(p.no_rm_lama, '')), v_kata) > 0
         or strpos(lower(coalesce(private.decrypt_for_clinic(p.nama_lengkap::text, v_clinic), '')), v_kata) > 0
         or (length(v_angka) >= 4 and strpos(regexp_replace(coalesce(private.decrypt_for_clinic(p.no_wa::text, v_clinic), ''), '\D', '', 'g'), v_angka) > 0)
         or strpos(lower(coalesce(private.decrypt_for_clinic(p.alamat::text, v_clinic), '')), v_kata) > 0
         or strpos(lower(coalesce(p.alamat_detail, '')), v_kata) > 0)
     order by p.created_at desc limit least(greatest(coalesce(p_batas, 500), 1), 1000);
end;
$function$;
revoke all on function public.cari_pasien_id(text, integer) from public, anon;
grant execute on function public.cari_pasien_id(text, integer) to authenticated;
