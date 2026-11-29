-- =============================================================================
-- K1 · MED-5 (audit 29 Nov 2026): mencabut sesi juga memutus jalur WhatsApp → Eira
-- -----------------------------------------------------------------------------
-- Sebelumnya platform.revoke_user_sessions (dipakai staf_cabut_sesi saat manajer mengatur ulang
-- password staf, dan Console saat menangguhkan pengguna/operator) hanya menghapus auth.sessions.
-- Nomor WA yang sudah ditautkan tetap bisa memperoleh token Eira 5 menit (aal2).
-- Sekarang tautan nomor WA dan sesi percakapan Eira milik pengguna itu ikut dihapus;
-- pengguna harus menautkan ulang nomornya dari aplikasi (wajib sesi MFA bila MFA aktif).
--
-- Policy wa_tautan_akun juga mewajibkan mfa_terpenuhi(), sama dengan tabel tenant lain.
-- =============================================================================

create or replace function platform.revoke_user_sessions(p_user_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  delete from auth.sessions where user_id = p_user_id;
  get diagnostics v_count = row_count;
  delete from public.wa_tautan_akun where user_id = p_user_id;
  delete from public.wa_sesi_eira where user_id = p_user_id;
  return v_count;
end;
$$;

revoke all on function platform.revoke_user_sessions(uuid) from public, anon, authenticated;
grant execute on function platform.revoke_user_sessions(uuid) to service_role;

drop policy if exists "wa_tautan_milik_sendiri_lihat" on public.wa_tautan_akun;
create policy "wa_tautan_milik_sendiri_lihat" on public.wa_tautan_akun
  for select to authenticated using (user_id = (select auth.uid()) and (select public.mfa_terpenuhi()));
drop policy if exists "wa_tautan_milik_sendiri_hapus" on public.wa_tautan_akun;
create policy "wa_tautan_milik_sendiri_hapus" on public.wa_tautan_akun
  for delete to authenticated using (user_id = (select auth.uid()) and (select public.mfa_terpenuhi()));
