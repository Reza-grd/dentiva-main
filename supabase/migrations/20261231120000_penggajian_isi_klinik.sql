-- Profil kompensasi & aturan fee per tindakan tidak bisa ditambah Manajer: aplikasi tidak
-- mengirim clinic_id, dan kedua tabel ini belum punya pengisi otomatis seperti tabel tenant lain,
-- sehingga RLS menolak ("new row violates row-level security policy").
-- Perbaikan di server: klinik diisi dari sesi pengguna. RLS dan pemeriksaan relasi lintas klinik tetap berlaku.
drop trigger if exists trg_tenant_fill_clinic_id on public.staff_compensation_profiles;
create trigger trg_tenant_fill_clinic_id before insert on public.staff_compensation_profiles
  for each row execute function public.tenant_fill_clinic_id();

drop trigger if exists trg_tenant_fill_clinic_id on public.staff_treatment_fee_rules;
create trigger trg_tenant_fill_clinic_id before insert on public.staff_treatment_fee_rules
  for each row execute function public.tenant_fill_clinic_id();
