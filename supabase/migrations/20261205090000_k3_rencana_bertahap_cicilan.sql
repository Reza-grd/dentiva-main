-- =============================================================================
-- K3 · Fase 2: Rencana Perawatan Bertahap & Pembayaran Cicilan
-- -----------------------------------------------------------------------------
-- Tabel lama treatment_plans TIDAK disentuh (paket baru berdiri sendiri).
--
-- 1. treatment_plan_cases   — paket perawatan pasien (dokter).
-- 2. treatment_plan_stages  — tahapan multi-kunjungan (dokter; berisi data klinis: gigi, catatan).
-- 3. treatment_plan_installments — termin/cicilan (dokter & resepsionis).
-- 4. treatment_plan_installment_payments — buku alokasi pembayaran termin. Uang cicilan SELALU
--    masuk lewat kasir sebagai bagian `biaya_tambahan` pembayaran kunjungan (tabel payments),
--    sehingga laporan pendapatan tetap satu sumber; RPC bayar_cicilan_rencana hanya
--    mengalokasikan uang itu ke termin (tidak bisa melebihi biaya_tambahan maupun sisa termin).
-- 5. Keputusan pemilik: resepsionis hanya melihat judul paket, judul tahap, tanggal target,
--    dan cicilan (tanpa gigi/catatan/diagnosis) → lewat RPC rencana_untuk_kasir.
--    Admin: ringkasan piutang agregat tanpa data pasien.
-- =============================================================================

-- 1. Paket ------------------------------------------------------------------------
create table if not exists public.treatment_plan_cases (
  id                  uuid primary key default gen_random_uuid(),
  clinic_id           uuid not null references public.clinics (id) on delete cascade,
  patient_id          uuid not null references public.patients (id) on delete cascade,
  doctor_id           uuid references public.users (id) on delete set null,
  title               text not null check (length(trim(title)) between 3 and 200),
  category            text not null default 'lainnya'
                      check (category in ('ortodonti', 'implan', 'endodonti', 'prostodonti', 'estetika', 'periodonti', 'bedah', 'lainnya')),
  status              text not null default 'draft' check (status in ('draft', 'disetujui', 'berjalan', 'selesai', 'batal')),
  total_estimated_idr numeric(14,2) not null default 0 check (total_estimated_idr >= 0),
  discount_idr        numeric(14,2) not null default 0 check (discount_idr >= 0),
  total_agreed_idr    numeric(14,2) generated always as (greatest(total_estimated_idr - discount_idr, 0)) stored,
  payment_scheme      text not null default 'lunas' check (payment_scheme in ('lunas', 'cicilan', 'per_kunjungan')),
  consent_id          uuid references public.informed_consents (id) on delete set null,
  notes               text,
  created_by          uuid references public.users (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint tpc_diskon_wajar check (discount_idr <= total_estimated_idr)
);
create index if not exists tpc_pasien on public.treatment_plan_cases (clinic_id, patient_id, status);

-- 2. Tahap ------------------------------------------------------------------------
create table if not exists public.treatment_plan_stages (
  id                 uuid primary key default gen_random_uuid(),
  clinic_id          uuid not null references public.clinics (id) on delete cascade,
  case_id            uuid not null references public.treatment_plan_cases (id) on delete cascade,
  stage_order        int not null check (stage_order between 1 and 200),
  title              text not null check (length(trim(title)) between 2 and 200),
  tooth_numbers      text[] not null default '{}',
  treatment_id       uuid references public.treatments (id) on delete set null,
  estimated_cost_idr numeric(14,2) not null default 0 check (estimated_cost_idr >= 0),
  status             text not null default 'rencana' check (status in ('rencana', 'dijadwalkan', 'selesai', 'dilewati')),
  visit_id           uuid references public.visits (id) on delete set null,
  target_date        date,
  completed_at       timestamptz,
  notes              text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (case_id, stage_order) deferrable initially deferred
);
create index if not exists tps_case on public.treatment_plan_stages (case_id, stage_order);
create index if not exists tps_visit on public.treatment_plan_stages (visit_id) where visit_id is not null;

-- 3. Termin -----------------------------------------------------------------------
create table if not exists public.treatment_plan_installments (
  id              uuid primary key default gen_random_uuid(),
  clinic_id       uuid not null references public.clinics (id) on delete cascade,
  case_id         uuid not null references public.treatment_plan_cases (id) on delete cascade,
  stage_id        uuid references public.treatment_plan_stages (id) on delete set null,
  installment_no  int not null check (installment_no between 1 and 120),
  label           text not null check (length(trim(label)) between 1 and 80),
  amount_due_idr  numeric(14,2) not null check (amount_due_idr > 0),
  amount_paid_idr numeric(14,2) not null default 0,
  due_date        date,
  dibatalkan      boolean not null default false,
  status          text not null default 'belum_bayar' check (status in ('belum_bayar', 'sebagian', 'lunas', 'batal')),
  paid_at         timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (case_id, installment_no) deferrable initially deferred
);
create index if not exists tpi_case on public.treatment_plan_installments (case_id, installment_no);
create index if not exists tpi_jatuh_tempo on public.treatment_plan_installments (clinic_id, due_date) where status in ('belum_bayar', 'sebagian');

-- 4. Alokasi pembayaran -------------------------------------------------------------
create table if not exists public.treatment_plan_installment_payments (
  id             uuid primary key default gen_random_uuid(),
  clinic_id      uuid not null references public.clinics (id) on delete cascade,
  installment_id uuid not null references public.treatment_plan_installments (id) on delete cascade,
  payment_id     uuid not null references public.payments (id) on delete restrict,
  amount_idr     numeric(14,2) not null check (amount_idr > 0),
  processed_by   uuid references public.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  voided_at      timestamptz,
  voided_by      uuid references public.users (id) on delete set null,
  void_reason    text
);
create index if not exists tpip_cicilan on public.treatment_plan_installment_payments (installment_id) where voided_at is null;
create index if not exists tpip_payment on public.treatment_plan_installment_payments (payment_id) where voided_at is null;

-- patient_media → paket (kolom disiapkan K2)
alter table public.patient_media drop constraint if exists patient_media_treatment_plan_case_id_fkey;
alter table public.patient_media add constraint patient_media_treatment_plan_case_id_fkey
  foreign key (treatment_plan_case_id) references public.treatment_plan_cases (id) on delete set null;

-- 5. Pemicu -------------------------------------------------------------------------
create or replace function public.rencana_diperbarui()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;

-- Konsistensi induk: tahap/termin harus satu klinik & satu paket dengan induknya.
create or replace function public.rencana_cek_induk()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare c public.treatment_plan_cases;
begin
  select * into c from public.treatment_plan_cases where id = new.case_id;
  if not found or c.clinic_id <> new.clinic_id then
    raise exception 'Paket perawatan tidak ditemukan' using errcode = '22023';
  end if;
  if tg_table_name = 'treatment_plan_stages' then
    if new.visit_id is not null and not exists (
         select 1 from public.visits v where v.id = new.visit_id and v.patient_id = c.patient_id and v.clinic_id = c.clinic_id) then
      raise exception 'Kunjungan bukan milik pasien paket ini' using errcode = '22023';
    end if;
    if new.status = 'selesai' and new.completed_at is null then new.completed_at := now(); end if;
    if new.status <> 'selesai' then new.completed_at := null; end if;
  else
    if new.stage_id is not null and not exists (select 1 from public.treatment_plan_stages s where s.id = new.stage_id and s.case_id = new.case_id) then
      raise exception 'Tahap bukan bagian dari paket ini' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;

-- Status termin dihitung dari buku alokasi; total termin aktif tidak boleh melebihi nilai paket.
create or replace function public.cicilan_hitung_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_total numeric; v_agreed numeric;
begin
  if tg_op = 'UPDATE' and new.amount_due_idr < old.amount_paid_idr then
    raise exception 'Nominal termin tidak boleh lebih kecil dari yang sudah dibayar' using errcode = '22023';
  end if;
  select coalesce(sum(a.amount_idr), 0) into new.amount_paid_idr
    from public.treatment_plan_installment_payments a where a.installment_id = new.id and a.voided_at is null;
  if new.dibatalkan and new.amount_paid_idr > 0 then
    raise exception 'Termin yang sudah dibayar tidak dapat dibatalkan; batalkan alokasinya dulu' using errcode = '22023';
  end if;
  new.status := case when new.dibatalkan then 'batal'
                     when new.amount_paid_idr >= new.amount_due_idr then 'lunas'
                     when new.amount_paid_idr > 0 then 'sebagian'
                     else 'belum_bayar' end;
  new.paid_at := case when new.status = 'lunas' then coalesce(new.paid_at, now()) else null end;
  select total_agreed_idr into v_agreed from public.treatment_plan_cases where id = new.case_id;
  select coalesce(sum(i.amount_due_idr), 0) + case when new.dibatalkan then 0 else new.amount_due_idr end into v_total
    from public.treatment_plan_installments i where i.case_id = new.case_id and not i.dibatalkan and i.id <> new.id;
  if v_total > v_agreed then
    raise exception 'Total termin (Rp %) melebihi nilai paket (Rp %)', v_total, v_agreed using errcode = '22023';
  end if;
  return new;
end;
$$;

-- Nilai paket tidak boleh turun di bawah total termin aktif.
create or replace function public.rencana_cek_nilai_paket()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_total numeric;
        -- Kolom generated (total_agreed_idr) belum dihitung di pemicu BEFORE → hitung sendiri.
        v_agreed numeric := greatest(new.total_estimated_idr - new.discount_idr, 0);
begin
  select coalesce(sum(amount_due_idr), 0) into v_total from public.treatment_plan_installments where case_id = new.id and not dibatalkan;
  if v_total > v_agreed then
    raise exception 'Nilai paket (Rp %) lebih kecil dari total termin (Rp %)', v_agreed, v_total using errcode = '22023';
  end if;
  if new.patient_id <> old.patient_id then
    raise exception 'Pasien paket tidak dapat diganti' using errcode = '22023';
  end if;
  return new;
end;
$$;

-- Paket yang sudah menerima pembayaran tidak dapat dihapus (hanya dibatalkan).
create or replace function public.rencana_cegah_hapus_berbayar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.treatment_plan_installments i
             join public.treatment_plan_installment_payments a on a.installment_id = i.id and a.voided_at is null
             where i.case_id = old.id)
     and exists (select 1 from public.patients p where p.id = old.patient_id) then
    raise exception 'Paket yang sudah menerima pembayaran tidak dapat dihapus; ubah statusnya menjadi batal' using errcode = '42501';
  end if;
  return old;
end;
$$;

drop trigger if exists rencana_diperbarui on public.treatment_plan_cases;
create trigger rencana_diperbarui before update on public.treatment_plan_cases for each row execute function public.rencana_diperbarui();
drop trigger if exists rencana_cek_nilai_paket on public.treatment_plan_cases;
create trigger rencana_cek_nilai_paket before update on public.treatment_plan_cases for each row execute function public.rencana_cek_nilai_paket();
drop trigger if exists rencana_cegah_hapus_berbayar on public.treatment_plan_cases;
create trigger rencana_cegah_hapus_berbayar before delete on public.treatment_plan_cases for each row execute function public.rencana_cegah_hapus_berbayar();
drop trigger if exists rencana_diperbarui on public.treatment_plan_stages;
create trigger rencana_diperbarui before update on public.treatment_plan_stages for each row execute function public.rencana_diperbarui();
drop trigger if exists rencana_cek_induk on public.treatment_plan_stages;
create trigger rencana_cek_induk before insert or update on public.treatment_plan_stages for each row execute function public.rencana_cek_induk();
drop trigger if exists rencana_diperbarui on public.treatment_plan_installments;
create trigger rencana_diperbarui before update on public.treatment_plan_installments for each row execute function public.rencana_diperbarui();
drop trigger if exists rencana_cek_induk on public.treatment_plan_installments;
create trigger rencana_cek_induk before insert or update on public.treatment_plan_installments for each row execute function public.rencana_cek_induk();
drop trigger if exists zz_cicilan_hitung_status on public.treatment_plan_installments;
create trigger zz_cicilan_hitung_status before insert or update on public.treatment_plan_installments for each row execute function public.cicilan_hitung_status();

-- Relasi lintas klinik ditolak (pemicu audit umum yang sudah dipakai tabel lain).
do $$
declare t text;
begin
  foreach t in array array['treatment_plan_cases', 'treatment_plan_stages', 'treatment_plan_installments', 'treatment_plan_installment_payments'] loop
    execute format('drop trigger if exists zz_audit_tenant_relations on public.%I', t);
    execute format('create trigger zz_audit_tenant_relations before insert or update on public.%I for each row execute function public.audit_tenant_relations()', t);
  end loop;
end $$;

-- 6. Hak akses & RLS ------------------------------------------------------------------
alter table public.treatment_plan_cases enable row level security;
alter table public.treatment_plan_stages enable row level security;
alter table public.treatment_plan_installments enable row level security;
alter table public.treatment_plan_installment_payments enable row level security;

revoke all on public.treatment_plan_cases, public.treatment_plan_stages,
  public.treatment_plan_installments, public.treatment_plan_installment_payments from anon, authenticated;
grant all on public.treatment_plan_cases, public.treatment_plan_stages,
  public.treatment_plan_installments, public.treatment_plan_installment_payments to service_role;

-- Paket & tahap: hanya dokter (data klinis), klinik sendiri.
grant select, insert, update, delete on public.treatment_plan_cases, public.treatment_plan_stages to authenticated;
-- Termin: baca dokter & resepsionis; jadwal termin ditulis dokter & resepsionis, kecuali kolom hasil hitung.
grant select on public.treatment_plan_installments to authenticated;
grant insert (clinic_id, case_id, stage_id, installment_no, label, amount_due_idr, due_date)
  on public.treatment_plan_installments to authenticated;
grant update (stage_id, installment_no, label, amount_due_idr, due_date, dibatalkan)
  on public.treatment_plan_installments to authenticated;
grant delete on public.treatment_plan_installments to authenticated;
-- Alokasi: baca saja (tulis hanya lewat RPC).
grant select on public.treatment_plan_installment_payments to authenticated;

do $$
declare t text;
begin
  foreach t in array array['treatment_plan_cases', 'treatment_plan_stages'] loop
    execute format('drop policy if exists rencana_dokter on public.%I', t);
    execute format('create policy rencana_dokter on public.%I for all to authenticated
      using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = ''dokter'')
      with check (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = ''dokter'')', t);
  end loop;
  foreach t in array array['treatment_plan_installments', 'treatment_plan_installment_payments'] loop
    execute format('drop policy if exists rencana_kasir_baca on public.%I', t);
    execute format('create policy rencana_kasir_baca on public.%I for select to authenticated
      using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) in (''dokter'', ''resepsionis''))', t);
  end loop;
end $$;

drop policy if exists rencana_kasir_tulis_i on public.treatment_plan_installments;
create policy rencana_kasir_tulis_i on public.treatment_plan_installments for insert to authenticated
  with check (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) in ('dokter', 'resepsionis'));
drop policy if exists rencana_kasir_tulis_u on public.treatment_plan_installments;
create policy rencana_kasir_tulis_u on public.treatment_plan_installments for update to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) in ('dokter', 'resepsionis'))
  with check (clinic_id = (select public.get_user_clinic_id()));
drop policy if exists rencana_kasir_tulis_d on public.treatment_plan_installments;
create policy rencana_kasir_tulis_d on public.treatment_plan_installments for delete to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) in ('dokter', 'resepsionis')
         and amount_paid_idr = 0);

-- 7. RPC ----------------------------------------------------------------------------
-- Alokasikan pembayaran kasir (biaya_tambahan sebuah pembayaran LUNAS) ke satu termin.
create or replace function public.bayar_cicilan_rencana(p_installment_id uuid, p_payment_id uuid, p_amount_idr numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid uuid := public.get_user_clinic_id();
  i public.treatment_plan_installments;
  c public.treatment_plan_cases;
  pay public.payments;
  v_teralokasi numeric;
  r public.treatment_plan_installments;
begin
  if cid is null or public.get_user_role() is distinct from 'resepsionis' then
    raise exception 'Hanya kasir (resepsionis) yang dapat mencatat pembayaran cicilan' using errcode = '42501';
  end if;
  if p_amount_idr is null or p_amount_idr <= 0 or p_amount_idr::text in ('NaN', 'Infinity') then
    raise exception 'Nominal tidak valid' using errcode = '22023';
  end if;
  select * into i from public.treatment_plan_installments where id = p_installment_id and clinic_id = cid for update;
  if not found then raise exception 'Termin tidak ditemukan' using errcode = '22023'; end if;
  if i.dibatalkan then raise exception 'Termin sudah dibatalkan' using errcode = '22023'; end if;
  select * into c from public.treatment_plan_cases where id = i.case_id;
  if c.status in ('batal', 'draft') then raise exception 'Paket belum disetujui atau sudah dibatalkan' using errcode = '22023'; end if;
  select * into pay from public.payments where id = p_payment_id and clinic_id = cid for update;
  if not found then raise exception 'Pembayaran tidak ditemukan' using errcode = '22023'; end if;
  if pay.status_pembayaran <> 'paid' then raise exception 'Pembayaran kunjungan belum lunas' using errcode = '22023'; end if;
  if pay.patient_id is distinct from c.patient_id then raise exception 'Pembayaran bukan milik pasien paket ini' using errcode = '22023'; end if;
  if p_amount_idr > i.amount_due_idr - i.amount_paid_idr then
    raise exception 'Nominal melebihi sisa termin (Rp %)', i.amount_due_idr - i.amount_paid_idr using errcode = '22023';
  end if;
  select coalesce(sum(amount_idr), 0) into v_teralokasi
    from public.treatment_plan_installment_payments where payment_id = p_payment_id and voided_at is null;
  if v_teralokasi + p_amount_idr > coalesce(pay.biaya_tambahan, 0) then
    raise exception 'Nominal cicilan melebihi biaya tambahan pada pembayaran ini (sisa Rp %)',
      coalesce(pay.biaya_tambahan, 0) - v_teralokasi using errcode = '22023';
  end if;

  insert into public.treatment_plan_installment_payments (clinic_id, installment_id, payment_id, amount_idr, processed_by)
  values (cid, i.id, p_payment_id, p_amount_idr, auth.uid());
  update public.treatment_plan_installments set updated_at = now() where id = i.id returning * into r; -- hitung ulang status
  if c.status = 'disetujui' then update public.treatment_plan_cases set status = 'berjalan' where id = c.id; end if;

  return jsonb_build_object('installment_id', r.id, 'status', r.status, 'amount_paid_idr', r.amount_paid_idr,
    'sisa_termin_idr', r.amount_due_idr - r.amount_paid_idr,
    'sisa_paket_idr', c.total_agreed_idr - (select coalesce(sum(a.amount_idr), 0)
      from public.treatment_plan_installment_payments a join public.treatment_plan_installments x on x.id = a.installment_id
      where x.case_id = c.id and a.voided_at is null));
end;
$$;

create or replace function public.batalkan_alokasi_cicilan(p_alokasi_id uuid, p_alasan text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare a public.treatment_plan_installment_payments;
begin
  if public.get_user_clinic_id() is null or public.get_user_role() is distinct from 'resepsionis' then
    raise exception 'Hanya kasir (resepsionis)' using errcode = '42501';
  end if;
  if length(trim(coalesce(p_alasan, ''))) < 5 then raise exception 'Alasan pembatalan wajib (minimal 5 karakter)' using errcode = '22023'; end if;
  select * into a from public.treatment_plan_installment_payments
   where id = p_alokasi_id and clinic_id = public.get_user_clinic_id() and voided_at is null for update;
  if not found then raise exception 'Alokasi tidak ditemukan' using errcode = '22023'; end if;
  update public.treatment_plan_installment_payments set voided_at = now(), voided_by = auth.uid(), void_reason = trim(p_alasan) where id = a.id;
  update public.treatment_plan_installments set updated_at = now() where id = a.installment_id;
  insert into public.audit_logs (user_id, user_role, clinic_id, module, action, previous_value, new_value, risk_level)
  values (auth.uid(), 'resepsionis', a.clinic_id, 'FINANCE', 'VOID_INSTALLMENT_ALLOCATION',
          jsonb_build_object('alokasi_id', a.id, 'amount_idr', a.amount_idr, 'payment_id', a.payment_id), jsonb_build_object('alasan', trim(p_alasan)), 'HIGH');
end;
$$;

-- Tampilan kasir (resepsionis & dokter): tanpa gigi, catatan, atau diagnosis.
create or replace function public.rencana_untuk_kasir(p_patient_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'title', c.title, 'status', c.status, 'payment_scheme', c.payment_scheme,
    'total_agreed_idr', c.total_agreed_idr,
    'total_paid_idr', (select coalesce(sum(i.amount_paid_idr), 0) from public.treatment_plan_installments i where i.case_id = c.id and not i.dibatalkan),
    'stages', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'stage_order', s.stage_order, 'title', s.title,
                 'status', s.status, 'target_date', s.target_date) order by s.stage_order), '[]'::jsonb)
               from public.treatment_plan_stages s where s.case_id = c.id),
    'installments', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'installment_no', i.installment_no, 'label', i.label,
                 'amount_due_idr', i.amount_due_idr, 'amount_paid_idr', i.amount_paid_idr, 'due_date', i.due_date,
                 'status', i.status, 'stage_id', i.stage_id) order by i.installment_no), '[]'::jsonb)
               from public.treatment_plan_installments i where i.case_id = c.id)
  ) order by c.created_at desc), '[]'::jsonb)
  from public.treatment_plan_cases c
  where c.patient_id = p_patient_id
    and c.clinic_id = public.get_user_clinic_id()
    and public.get_user_role() in ('dokter', 'resepsionis')
    and c.status <> 'draft';
$$;

-- Daftar jatuh tempo untuk dashboard resepsionis (nama pasien sudah boleh dibaca resepsionis).
create or replace function public.cicilan_jatuh_tempo(p_sampai date default (current_date + 7))
returns table (installment_id uuid, case_id uuid, patient_id uuid, case_title text, label text,
               due_date date, sisa_idr numeric, terlambat boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, c.id, c.patient_id, c.title, i.label, i.due_date, i.amount_due_idr - i.amount_paid_idr, i.due_date < current_date
  from public.treatment_plan_installments i
  join public.treatment_plan_cases c on c.id = i.case_id
  where i.clinic_id = public.get_user_clinic_id()
    and public.get_user_role() in ('dokter', 'resepsionis')
    and i.status in ('belum_bayar', 'sebagian') and c.status in ('disetujui', 'berjalan')
    and i.due_date is not null and i.due_date <= p_sampai
  order by i.due_date, c.title;
$$;

-- Admin: agregat piutang paket tanpa data pasien.
create or replace function public.ringkasan_piutang_rencana()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.get_user_role() = 'admin' and public.get_user_clinic_id() is not null then
    (select jsonb_build_object(
      'paket_aktif', count(*) filter (where c.status in ('disetujui', 'berjalan')),
      'paket_selesai', count(*) filter (where c.status = 'selesai'),
      'nilai_paket_aktif_idr', coalesce(sum(c.total_agreed_idr) filter (where c.status in ('disetujui', 'berjalan')), 0),
      'terbayar_idr', coalesce(sum(p.terbayar) filter (where c.status in ('disetujui', 'berjalan', 'selesai')), 0),
      'piutang_jatuh_tempo_idr', coalesce(sum(p.jatuh_tempo) filter (where c.status in ('disetujui', 'berjalan')), 0))
     from public.treatment_plan_cases c
     cross join lateral (
       select coalesce(sum(i.amount_paid_idr), 0) terbayar,
              coalesce(sum(i.amount_due_idr - i.amount_paid_idr) filter (where i.due_date < current_date and i.status in ('belum_bayar', 'sebagian')), 0) jatuh_tempo
       from public.treatment_plan_installments i where i.case_id = c.id and not i.dibatalkan) p
     where c.clinic_id = public.get_user_clinic_id())
  else null end;
$$;

revoke all on function public.rencana_diperbarui(), public.rencana_cek_induk(), public.cicilan_hitung_status(),
  public.rencana_cek_nilai_paket(), public.rencana_cegah_hapus_berbayar() from public, anon, authenticated;
revoke all on function public.bayar_cicilan_rencana(uuid, uuid, numeric), public.batalkan_alokasi_cicilan(uuid, text),
  public.rencana_untuk_kasir(uuid), public.cicilan_jatuh_tempo(date), public.ringkasan_piutang_rencana() from public, anon;
grant execute on function public.bayar_cicilan_rencana(uuid, uuid, numeric), public.batalkan_alokasi_cicilan(uuid, text),
  public.rencana_untuk_kasir(uuid), public.cicilan_jatuh_tempo(date), public.ringkasan_piutang_rencana() to authenticated;
