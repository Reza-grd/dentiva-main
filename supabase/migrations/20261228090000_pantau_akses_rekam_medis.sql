-- =============================================================================
-- Asesmen keamanan SATUSEHAT, kontrol #22: pemantauan akses data sensitif.
-- -----------------------------------------------------------------------------
-- 1. public.catat_akses_rekam_medis(pasien, jenis): dipanggil aplikasi saat pengguna membuka, mencetak,
--    mengekspor, atau mengunduh rekam medis seorang pasien. Dicatat ke audit_logs (berantai hash, tidak
--    bisa diubah/dihapus) dengan aktor dari JWT (trigger a_audit_log_integrity). "lihat" yang sama oleh
--    pengguna yang sama untuk pasien yang sama dalam 10 menit tidak dicatat ulang.
-- 2. private.deteksi_akses_massal(menit, ambang_pasien, ambang_ekspor): daftar akun yang membuka
--    rekam medis terlalu banyak pasien berbeda / terlalu sering mengekspor dalam jendela waktu.
--    Hanya untuk proses server (pantau.sh lewat psql); tidak ada hak untuk anon/authenticated.
--    Keluaran tanpa nama/NIK pasien: hanya id akun, peran, kode klinik, dan angka.
-- =============================================================================

create index if not exists audit_logs_akses_rm
  on public.audit_logs (clinic_id, user_id, "timestamp" desc)
  where module = 'akses_rekam_medis';

create or replace function public.catat_akses_rekam_medis(p_patient_id uuid, p_jenis text default 'lihat')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_clinic uuid := public.get_user_clinic_id();
  v_jenis text := lower(coalesce(p_jenis, 'lihat'));
begin
  if v_uid is null or v_clinic is null or p_patient_id is null then
    return;
  end if;
  if v_jenis not in ('lihat', 'cetak', 'ekspor', 'unduh') then
    raise exception 'jenis akses tidak dikenal: %', p_jenis using errcode = '22023';
  end if;
  -- Pasien harus milik klinik pemanggil (tidak membocorkan keberadaan pasien klinik lain).
  if not exists (select 1 from public.patients p where p.id = p_patient_id and p.clinic_id = v_clinic) then
    return;
  end if;
  if v_jenis = 'lihat' and exists (
    select 1 from public.audit_logs a
    where a.clinic_id = v_clinic and a.user_id = v_uid and a.module = 'akses_rekam_medis'
      and a.patient_id = p_patient_id and a.action = 'LIHAT'
      and a."timestamp" > now() - interval '10 minutes'
  ) then
    return;
  end if;
  insert into public.audit_logs (user_id, clinic_id, patient_id, module, action, risk_level)
  values (v_uid, v_clinic, p_patient_id, 'akses_rekam_medis', upper(v_jenis),
          case when v_jenis = 'lihat' then 'LOW' else 'MEDIUM' end);
end;
$$;

revoke all on function public.catat_akses_rekam_medis(uuid, text) from public, anon;
grant execute on function public.catat_akses_rekam_medis(uuid, text) to authenticated;

create schema if not exists private;

create or replace function private.deteksi_akses_massal(
  p_menit int default 60,
  p_ambang_pasien int default 50,
  p_ambang_ekspor int default 5
)
returns table (clinic_id uuid, kode_klinik text, user_id uuid, peran text, jumlah_pasien bigint, jumlah_ekspor bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select a.clinic_id, c.slug::text, a.user_id, max(a.user_role)::text,
         count(distinct a.patient_id),
         count(*) filter (where a.action in ('CETAK', 'EKSPOR', 'UNDUH'))
  from public.audit_logs a
  join public.clinics c on c.id = a.clinic_id
  where a.module = 'akses_rekam_medis'
    and a."timestamp" > now() - make_interval(mins => greatest(p_menit, 1))
    and a.user_id is not null
  group by a.clinic_id, c.slug, a.user_id
  having count(distinct a.patient_id) >= p_ambang_pasien
      or count(*) filter (where a.action in ('CETAK', 'EKSPOR', 'UNDUH')) >= p_ambang_ekspor
  order by 5 desc;
$$;

revoke all on function private.deteksi_akses_massal(int, int, int) from public, anon, authenticated;
