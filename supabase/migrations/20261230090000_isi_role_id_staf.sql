-- Uji sandbox SATUSEHAT 22 Des 2026 (klinik "Review"): staf yang dibuat lewat aplikasi di server
-- baru ber-public.users.role_id NULL, sehingga has_permission() selalu false. Dokter tidak bisa
-- membuat kunjungan (RLS visits INSERT butuh izin appointment.create) dan muncul galat
-- "new row violates row-level security policy".
--
-- Perbaikan:
-- 1) public.peran_ke_role_id(role): pemetaan peran aplikasi → roles.name (sama dengan backfill
--    legacy 40_enterprise_rbac: admin→Manager, dokter→Dentist, resepsionis→Receptionist,
--    kasir→Cashier). Mengembalikan NULL bila tabel/baris peran tidak ada (aman di basis kosong).
-- 2) Trigger BEFORE INSERT/UPDATE "zz_users_isi_role_id" — berjalan SETELAH trigger penjaga
--    (a_users_guard_insert, trg_users_guard_sensitive; urutan abjad), jadi penjaga tetap menilai
--    perubahan yang dikirim klien, bukan isian otomatis ini:
--      • INSERT: role_id kosong → diisi dari role (role_id eksplisit, mis. Clinic Owner, dibiarkan).
--      • UPDATE: role berubah tanpa role_id ikut diubah → role_id disinkronkan; role_id NULL → diisi.
--    Penjaga sudah menolak pemberian peran dokter oleh admin klinik; jalur service role
--    (admin-create-user, Console) yang memang berwenang tetap mendapat role_id yang benar.
-- 3) Backfill baris yang masih NULL.

create or replace function public.peran_ke_role_id(p_role text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_nama text;
  v_id uuid;
begin
  v_nama := case lower(coalesce(p_role, ''))
              when 'admin' then 'Manager'
              when 'dokter' then 'Dentist'
              when 'resepsionis' then 'Receptionist'
              when 'kasir' then 'Cashier'
              else null
            end;
  if v_nama is null or to_regclass('public.roles') is null then
    return null;
  end if;
  execute 'select id from public.roles where name = $1 limit 1' into v_id using v_nama;
  return v_id;
end;
$$;
revoke all on function public.peran_ke_role_id(text) from public, anon, authenticated;

create or replace function public.users_isi_role_id()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if tg_op = 'INSERT' then
    if new.role_id is null then
      new.role_id := public.peran_ke_role_id(new.role);
    end if;
    return new;
  end if;

  if new.role is distinct from old.role and new.role_id is not distinct from old.role_id then
    v_id := public.peran_ke_role_id(new.role);
    if v_id is not null then
      new.role_id := v_id;
    end if;
  elsif new.role_id is null then
    new.role_id := public.peran_ke_role_id(new.role);
  end if;
  return new;
end;
$$;
revoke all on function public.users_isi_role_id() from public, anon, authenticated;

drop trigger if exists zz_users_isi_role_id on public.users;
create trigger zz_users_isi_role_id
  before insert or update of role, role_id on public.users
  for each row execute function public.users_isi_role_id();

-- Backfill: hanya kolom role_id yang masih NULL (role_id eksplisit tidak disentuh).
-- auth.uid() NULL saat migrasi → trigger penjaga melewatkan pemeriksaan aktor.
update public.users u
   set role_id = public.peran_ke_role_id(u.role)
 where u.role_id is null
   and public.peran_ke_role_id(u.role) is not null;
