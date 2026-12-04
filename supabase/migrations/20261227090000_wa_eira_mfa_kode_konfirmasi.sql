-- =============================================================================
-- Audit 4 Des 2026 · jembatan WhatsApp → Eira
-- -----------------------------------------------------------------------------
-- 1. Tautan nomor WA yang dibuat SEBELUM pengguna memasang verifikasi dua langkah tidak berlaku lagi.
--    Token Eira lewat WA bertanda aal2 karena penautan dari sesi ber-MFA (wa_buat_kode_tautan menolak
--    sesi aal1 bila MFA aktif). Tautan lama dibuat tanpa MFA, jadi pengguna wajib menautkan ulang.
--    (Pencabutan sesi / reset MFA oleh manajer sudah menghapus tautan lewat platform.revoke_user_sessions.)
-- 2. Kode konfirmasi 4 digit untuk menjalankan usulan Eira Agen dari WA ("YA 4821", bukan sekadar "YA").
-- =============================================================================

create or replace function public.wa_akun_pengirim(p_sender_hash text)
returns table (user_id uuid, clinic_id uuid, nama text, peran text, klinik text, email text)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, u.clinic_id, u.full_name::text, u.role::text, c.name::text, u.email::text
  from public.wa_tautan_akun t
  join public.users u on u.id = t.user_id
  join public.clinics c on c.id = u.clinic_id
  where t.sender_hash = p_sender_hash
    and u.status = 'active' and c.status <> 'closed'
    and t.clinic_id = u.clinic_id
    and not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = u.id and f.status = 'verified'
        and greatest(f.created_at, f.updated_at) > t.dibuat_pada
    )
  order by t.dibuat_pada;
$$;

revoke all on function public.wa_akun_pengirim(text) from public, anon, authenticated;
grant execute on function public.wa_akun_pengirim(text) to service_role;

alter table public.wa_sesi_eira add column if not exists kode_konfirmasi text;
