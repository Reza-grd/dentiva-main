-- =============================================================================
-- K4 · Fase 3: Order Laboratorium Gigi & sinkron jadwal kontrol
-- -----------------------------------------------------------------------------
-- 1. dental_labs              — master lab mitra (admin, dokter, resepsionis klinik sendiri).
-- 2. dental_lab_orders        — order pekerjaan lab. Nomor LAB-YYYYMM-NNN otomatis per klinik.
--    * Dokter membuat order & mengisi spesifikasi klinis; resepsionis mengurus logistik
--      (lab, perkiraan siap, jadwal kontrol, biaya). Spesifikasi klinis hanya bisa diubah
--      saat draft/revisi dan hanya oleh dokter.
--    * Status hanya berubah lewat RPC ubah_status_order_lab (transisi tervalidasi + log).
-- 3. dental_lab_order_logs    — riwayat status (ditulis sistem).
-- 4. Admin TIDAK membaca tabel order (berisi data klinis); admin memakai
--    daftar_order_lab_admin (nomor order, lab, jenis, status, tanggal, biaya; tanpa pasien,
--    gigi, atau instruksi) dan catat_biaya_lab_ke_pengeluaran (sekali per order, kategori
--    'Lab Gigi').
-- Keputusan pemilik: pengiriman ke lab = PDF + WA manual (wa.me); tidak ada kirim otomatis.
-- =============================================================================

-- 0. Sumber pengeluaran baru -------------------------------------------------------
alter table public.expenses drop constraint if exists expenses_sumber_check;
alter table public.expenses add constraint expenses_sumber_check
  check (sumber in ('manual', 'ai_nota', 'ai_agen', 'lab_gigi'));

-- 1. Master lab ---------------------------------------------------------------------
create table if not exists public.dental_labs (
  id                      uuid primary key default gen_random_uuid(),
  clinic_id               uuid not null references public.clinics (id) on delete cascade,
  name                    text not null check (length(trim(name)) between 2 and 120),
  contact_person          text check (contact_person is null or length(contact_person) <= 120),
  phone                   text check (phone is null or phone ~ '^\+?[0-9 ()-]{6,20}$'),
  address                 text check (address is null or length(address) <= 500),
  default_turnaround_days int not null default 7 check (default_turnaround_days between 1 and 120),
  notes                   text check (notes is null or length(notes) <= 1000),
  is_active               boolean not null default true,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique (clinic_id, name)
);

-- 2. Order --------------------------------------------------------------------------
create table if not exists public.dental_lab_orders (
  id                      uuid primary key default gen_random_uuid(),
  clinic_id               uuid not null references public.clinics (id) on delete cascade,
  order_number            text not null,
  patient_id              uuid not null references public.patients (id) on delete cascade,
  doctor_id               uuid references public.users (id) on delete set null,
  visit_id                uuid references public.visits (id) on delete set null,
  treatment_plan_stage_id uuid references public.treatment_plan_stages (id) on delete set null,
  lab_id                  uuid references public.dental_labs (id) on delete restrict,
  -- Spesifikasi klinis
  prosthesis_type         text not null default 'crown' check (prosthesis_type in ('crown', 'bridge', 'veneer', 'denture_full',
                            'denture_partial', 'inlay_onlay', 'retainer', 'aligner', 'night_guard', 'implant_abutment', 'lainnya')),
  tooth_numbers           text[] not null default '{}',
  material                text check (material is null or length(material) <= 80),
  shade_guide             text check (shade_guide is null or length(shade_guide) <= 40),
  instructions            text check (instructions is null or length(instructions) <= 4000),
  attachment_media_ids    uuid[] not null default '{}',
  -- Status & jadwal
  status                  text not null default 'draft' check (status in ('draft', 'dikirim', 'dikerjakan', 'try_in', 'revisi', 'diterima', 'terpasang', 'batal')),
  sent_at                 timestamptz,
  estimated_ready_date    date,
  received_at             timestamptz,
  installed_at            timestamptz,
  next_visit_id           uuid references public.visits (id) on delete set null,
  -- Biaya
  lab_cost_idr            numeric(12,2) not null default 0 check (lab_cost_idr >= 0),
  is_paid_to_lab          boolean not null default false,
  expense_id              uuid references public.expenses (id) on delete set null,
  created_by              uuid references public.users (id) on delete set null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique (clinic_id, order_number),
  constraint dlo_gigi_fdi check (tooth_numbers <@ array[
    '11','12','13','14','15','16','17','18','21','22','23','24','25','26','27','28',
    '31','32','33','34','35','36','37','38','41','42','43','44','45','46','47','48',
    '51','52','53','54','55','61','62','63','64','65','71','72','73','74','75','81','82','83','84','85']::text[]),
  constraint dlo_lampiran_maks check (cardinality(attachment_media_ids) <= 20)
);
create index if not exists dlo_status on public.dental_lab_orders (clinic_id, status, estimated_ready_date);
create index if not exists dlo_pasien on public.dental_lab_orders (patient_id);
create index if not exists dlo_kontrol on public.dental_lab_orders (next_visit_id) where next_visit_id is not null;

-- 3. Log ----------------------------------------------------------------------------
create table if not exists public.dental_lab_order_logs (
  id          uuid primary key default gen_random_uuid(),
  clinic_id   uuid not null references public.clinics (id) on delete cascade,
  order_id    uuid not null references public.dental_lab_orders (id) on delete cascade,
  from_status text,
  to_status   text not null,
  changed_by  uuid references public.users (id) on delete set null,
  notes       text,
  created_at  timestamptz not null default now()
);
create index if not exists dlol_order on public.dental_lab_order_logs (order_id, created_at);

-- 4. Pemicu -------------------------------------------------------------------------
create or replace function public.order_lab_sebelum_simpan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := public.get_user_role();
  v_bulan text;
  v_no int;
begin
  -- Relasi harus milik pasien yang sama.
  if new.visit_id is not null and not exists (select 1 from public.visits v where v.id = new.visit_id and v.patient_id = new.patient_id) then
    raise exception 'Kunjungan bukan milik pasien order ini' using errcode = '22023';
  end if;
  if new.next_visit_id is not null and not exists (select 1 from public.visits v where v.id = new.next_visit_id and v.patient_id = new.patient_id) then
    raise exception 'Jadwal kontrol bukan milik pasien order ini' using errcode = '22023';
  end if;
  if new.treatment_plan_stage_id is not null and not exists (
       select 1 from public.treatment_plan_stages s join public.treatment_plan_cases c on c.id = s.case_id
        where s.id = new.treatment_plan_stage_id and c.patient_id = new.patient_id) then
    raise exception 'Tahap rencana bukan milik pasien order ini' using errcode = '22023';
  end if;
  if cardinality(new.attachment_media_ids) > 0 and (
       select count(*) from public.patient_media m where m.id = any (new.attachment_media_ids) and m.patient_id = new.patient_id
     ) <> (select count(distinct x) from unnest(new.attachment_media_ids) x) then
    raise exception 'Lampiran harus foto/scan milik pasien order ini' using errcode = '22023';
  end if;
  if new.lab_id is not null and not exists (select 1 from public.dental_labs l where l.id = new.lab_id and l.clinic_id = new.clinic_id) then
    raise exception 'Laboratorium tidak ditemukan' using errcode = '22023';
  end if;

  if tg_op = 'INSERT' then
    new.status := 'draft';
    new.sent_at := null; new.received_at := null; new.installed_at := null;
    new.is_paid_to_lab := false; new.expense_id := null;
    new.created_by := coalesce(auth.uid(), new.created_by);
    -- Nomor order berurutan per klinik per bulan (kunci transaksi agar tidak bentrok).
    v_bulan := to_char(now() at time zone 'Asia/Jakarta', 'YYYYMM');
    perform pg_advisory_xact_lock(hashtext('lab-order:' || new.clinic_id::text || ':' || v_bulan));
    select coalesce(max(split_part(order_number, '-', 3)::int), 0) + 1 into v_no
      from public.dental_lab_orders where clinic_id = new.clinic_id and order_number like 'LAB-' || v_bulan || '-%';
    new.order_number := 'LAB-' || v_bulan || '-' || lpad(v_no::text, 3, '0');
    return new;
  end if;

  -- UPDATE
  new.updated_at := now();
  if new.order_number <> old.order_number or new.patient_id <> old.patient_id or new.clinic_id <> old.clinic_id then
    raise exception 'Nomor order, pasien, dan klinik tidak dapat diubah' using errcode = '22023';
  end if;
  if (new.prosthesis_type, new.tooth_numbers, new.material, new.shade_guide, new.instructions, new.attachment_media_ids)
     is distinct from (old.prosthesis_type, old.tooth_numbers, old.material, old.shade_guide, old.instructions, old.attachment_media_ids) then
    if v_role is distinct from 'dokter' and v_role is not null then
      raise exception 'Spesifikasi klinis hanya dapat diubah dokter' using errcode = '42501';
    end if;
    if old.status not in ('draft', 'revisi') then
      raise exception 'Spesifikasi hanya dapat diubah saat order berstatus draft atau revisi' using errcode = '22023';
    end if;
  end if;
  if old.expense_id is not null and new.lab_cost_idr <> old.lab_cost_idr then
    raise exception 'Biaya lab sudah dicatat sebagai pengeluaran; tidak dapat diubah' using errcode = '22023';
  end if;
  if old.status in ('terpasang', 'batal') and (new.lab_id, new.estimated_ready_date, new.next_visit_id, new.visit_id)
     is distinct from (old.lab_id, old.estimated_ready_date, old.next_visit_id, old.visit_id) then
    raise exception 'Order sudah selesai atau batal' using errcode = '22023';
  end if;
  return new;
end;
$$;

create or replace function public.order_lab_log_awal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.dental_lab_order_logs (clinic_id, order_id, from_status, to_status, changed_by)
  values (new.clinic_id, new.id, null, new.status, auth.uid());
  return null;
end;
$$;

create or replace function public.order_lab_cegah_hapus()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status <> 'draft' and exists (select 1 from public.patients p where p.id = old.patient_id) then
    raise exception 'Hanya order draft yang dapat dihapus; ubah status menjadi batal' using errcode = '42501';
  end if;
  return old;
end;
$$;

create or replace function public.lab_diperbarui()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;

drop trigger if exists order_lab_sebelum_simpan on public.dental_lab_orders;
create trigger order_lab_sebelum_simpan before insert or update on public.dental_lab_orders
  for each row execute function public.order_lab_sebelum_simpan();
drop trigger if exists order_lab_log_awal on public.dental_lab_orders;
create trigger order_lab_log_awal after insert on public.dental_lab_orders
  for each row execute function public.order_lab_log_awal();
drop trigger if exists order_lab_cegah_hapus on public.dental_lab_orders;
create trigger order_lab_cegah_hapus before delete on public.dental_lab_orders
  for each row execute function public.order_lab_cegah_hapus();
drop trigger if exists lab_diperbarui on public.dental_labs;
create trigger lab_diperbarui before update on public.dental_labs
  for each row execute function public.lab_diperbarui();

do $$
declare t text;
begin
  foreach t in array array['dental_labs', 'dental_lab_orders', 'dental_lab_order_logs'] loop
    execute format('drop trigger if exists zz_audit_tenant_relations on public.%I', t);
    execute format('create trigger zz_audit_tenant_relations before insert or update on public.%I for each row execute function public.audit_tenant_relations()', t);
  end loop;
end $$;

-- 5. Hak akses & RLS ----------------------------------------------------------------
alter table public.dental_labs enable row level security;
alter table public.dental_lab_orders enable row level security;
alter table public.dental_lab_order_logs enable row level security;

revoke all on public.dental_labs, public.dental_lab_orders, public.dental_lab_order_logs from anon, authenticated;
grant all on public.dental_labs, public.dental_lab_orders, public.dental_lab_order_logs to service_role;

grant select, insert, update, delete on public.dental_labs to authenticated;
grant select, delete on public.dental_lab_orders to authenticated;
grant insert (clinic_id, patient_id, doctor_id, visit_id, treatment_plan_stage_id, lab_id, prosthesis_type, tooth_numbers,
              material, shade_guide, instructions, attachment_media_ids, estimated_ready_date, next_visit_id, lab_cost_idr)
  on public.dental_lab_orders to authenticated;
grant update (visit_id, treatment_plan_stage_id, lab_id, prosthesis_type, tooth_numbers, material, shade_guide, instructions,
              attachment_media_ids, estimated_ready_date, next_visit_id, lab_cost_idr)
  on public.dental_lab_orders to authenticated;
grant select on public.dental_lab_order_logs to authenticated;

drop policy if exists lab_klinik on public.dental_labs;
create policy lab_klinik on public.dental_labs for all to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) in ('admin', 'dokter', 'resepsionis'))
  with check (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) in ('admin', 'dokter', 'resepsionis'));

drop policy if exists order_lab_baca on public.dental_lab_orders;
create policy order_lab_baca on public.dental_lab_orders for select to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) in ('dokter', 'resepsionis'));
drop policy if exists order_lab_buat on public.dental_lab_orders;
create policy order_lab_buat on public.dental_lab_orders for insert to authenticated
  with check (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = 'dokter');
drop policy if exists order_lab_ubah on public.dental_lab_orders;
create policy order_lab_ubah on public.dental_lab_orders for update to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) in ('dokter', 'resepsionis'))
  with check (clinic_id = (select public.get_user_clinic_id()));
drop policy if exists order_lab_hapus on public.dental_lab_orders;
create policy order_lab_hapus on public.dental_lab_orders for delete to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) = 'dokter' and status = 'draft');

drop policy if exists order_lab_log_baca on public.dental_lab_order_logs;
create policy order_lab_log_baca on public.dental_lab_order_logs for select to authenticated
  using (clinic_id = (select public.get_user_clinic_id()) and (select public.get_user_role()) in ('dokter', 'resepsionis'));

-- 6. RPC ----------------------------------------------------------------------------
create or replace function public.ubah_status_order_lab(p_order_id uuid, p_status text, p_catatan text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := public.get_user_role();
  o public.dental_lab_orders;
  v_boleh jsonb := '{
    "draft":      ["dikirim", "batal"],
    "dikirim":    ["dikerjakan", "try_in", "diterima", "batal"],
    "dikerjakan": ["try_in", "diterima", "batal"],
    "try_in":     ["revisi", "diterima", "terpasang"],
    "revisi":     ["dikirim", "dikerjakan", "try_in", "diterima", "batal"],
    "diterima":   ["try_in", "revisi", "terpasang"],
    "terpasang":  [],
    "batal":      []
  }';
  v_catatan text := nullif(trim(coalesce(p_catatan, '')), '');
  v_hari int;
  v_lama text;
begin
  if public.get_user_clinic_id() is null or v_role not in ('dokter', 'resepsionis') then
    raise exception 'Hanya dokter atau resepsionis' using errcode = '42501';
  end if;
  select * into o from public.dental_lab_orders where id = p_order_id and clinic_id = public.get_user_clinic_id() for update;
  if not found then raise exception 'Order lab tidak ditemukan' using errcode = '22023'; end if;
  v_lama := o.status;
  if not coalesce(v_boleh -> o.status ? p_status, false) then
    raise exception 'Perubahan status dari % ke % tidak diizinkan', o.status, coalesce(p_status, '-') using errcode = '22023';
  end if;
  if p_status = 'terpasang' and v_role <> 'dokter' then
    raise exception 'Hanya dokter yang dapat menandai pekerjaan lab terpasang' using errcode = '42501';
  end if;
  if p_status in ('batal', 'revisi') and (v_catatan is null or length(v_catatan) < 5) then
    raise exception 'Alasan wajib diisi (minimal 5 karakter)' using errcode = '22023';
  end if;
  if p_status = 'dikirim' then
    if o.lab_id is null then raise exception 'Pilih laboratorium sebelum mengirim order' using errcode = '22023'; end if;
    if cardinality(o.tooth_numbers) = 0 and o.prosthesis_type not in ('denture_full', 'retainer', 'aligner', 'night_guard') then
      raise exception 'Nomor gigi wajib diisi sebelum mengirim order' using errcode = '22023';
    end if;
    select default_turnaround_days into v_hari from public.dental_labs where id = o.lab_id;
  end if;

  update public.dental_lab_orders set
    status = p_status,
    sent_at = case when p_status = 'dikirim' then now() else sent_at end,
    estimated_ready_date = case when p_status = 'dikirim' and (o.status = 'draft' or estimated_ready_date is null)
                                then coalesce(o.estimated_ready_date, (now() at time zone 'Asia/Jakarta')::date + v_hari)
                                else estimated_ready_date end,
    received_at = case when p_status = 'diterima' then now() when p_status in ('dikirim', 'dikerjakan') then null else received_at end,
    installed_at = case when p_status = 'terpasang' then now() else installed_at end
  where id = o.id
  returning * into o;

  insert into public.dental_lab_order_logs (clinic_id, order_id, from_status, to_status, changed_by, notes)
  values (o.clinic_id, o.id, v_lama,
          p_status, auth.uid(), v_catatan);

  return jsonb_build_object('id', o.id, 'order_number', o.order_number, 'status', o.status, 'sent_at', o.sent_at,
    'estimated_ready_date', o.estimated_ready_date, 'received_at', o.received_at, 'installed_at', o.installed_at);
end;
$$;

-- Peringatan operasional: order belum tiba yang terlambat atau mepet jadwal kontrol (< 2 hari).
create or replace function public.order_lab_peringatan()
returns table (order_id uuid, order_number text, patient_id uuid, lab_name text, status text,
               estimated_ready_date date, next_visit_id uuid, next_visit_date date, terlambat boolean, kritis boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with hari as (select (now() at time zone 'Asia/Jakarta')::date d)
  select o.id, o.order_number, o.patient_id, l.name, o.status, o.estimated_ready_date, o.next_visit_id, v.tanggal_kunjungan,
         o.estimated_ready_date < hari.d,
         o.estimated_ready_date < hari.d or (v.tanggal_kunjungan is not null and o.estimated_ready_date > v.tanggal_kunjungan - 2)
  from public.dental_lab_orders o
  cross join hari
  left join public.dental_labs l on l.id = o.lab_id
  left join public.visits v on v.id = o.next_visit_id
  where o.clinic_id = public.get_user_clinic_id()
    and public.get_user_role() in ('dokter', 'resepsionis')
    and o.status in ('dikirim', 'dikerjakan', 'revisi')
    and o.estimated_ready_date is not null
    and (o.estimated_ready_date < hari.d
         or (v.tanggal_kunjungan is not null and o.estimated_ready_date > v.tanggal_kunjungan - 2)
         or o.estimated_ready_date <= hari.d + 2)
  order by o.estimated_ready_date, o.order_number;
$$;

-- Admin: daftar order + biaya tanpa data pasien/klinis.
create or replace function public.daftar_order_lab_admin(p_dari date default null, p_sampai date default null)
returns table (id uuid, order_number text, lab_name text, prosthesis_type text, status text, sent_at timestamptz,
               estimated_ready_date date, received_at timestamptz, installed_at timestamptz,
               lab_cost_idr numeric, is_paid_to_lab boolean, expense_id uuid, terlambat boolean, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.order_number, l.name, o.prosthesis_type, o.status, o.sent_at, o.estimated_ready_date, o.received_at, o.installed_at,
         o.lab_cost_idr, o.is_paid_to_lab, o.expense_id,
         o.status in ('dikirim', 'dikerjakan', 'revisi') and o.estimated_ready_date < (now() at time zone 'Asia/Jakarta')::date,
         o.created_at
  from public.dental_lab_orders o
  left join public.dental_labs l on l.id = o.lab_id
  where public.get_user_role() = 'admin'
    and o.clinic_id = public.get_user_clinic_id()
    and o.status <> 'draft'
    and (p_dari is null or o.created_at >= p_dari)
    and (p_sampai is null or o.created_at < p_sampai + 1)
  order by o.created_at desc;
$$;

-- Admin: catat biaya lab sebagai pengeluaran (sekali per order).
create or replace function public.catat_biaya_lab_ke_pengeluaran(p_order_id uuid, p_tanggal date default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid uuid := public.get_user_clinic_id();
  o public.dental_lab_orders;
  v_lab text;
  v_id uuid;
begin
  if cid is null or public.get_user_role() is distinct from 'admin' then
    raise exception 'Hanya admin yang dapat mencatat pengeluaran' using errcode = '42501';
  end if;
  select * into o from public.dental_lab_orders where id = p_order_id and clinic_id = cid for update;
  if not found then raise exception 'Order lab tidak ditemukan' using errcode = '22023'; end if;
  if o.expense_id is not null then raise exception 'Biaya order ini sudah dicatat sebagai pengeluaran' using errcode = '22023'; end if;
  if o.status = 'draft' then raise exception 'Order draft belum dikirim ke lab' using errcode = '22023'; end if;
  if o.lab_cost_idr <= 0 then raise exception 'Isi biaya lab terlebih dahulu' using errcode = '22023'; end if;
  select name into v_lab from public.dental_labs where id = o.lab_id;

  insert into public.expenses (clinic_id, tanggal_expense, kategori, deskripsi, jumlah, pemasok, nomor_nota, sumber, recorded_by)
  values (cid, coalesce(p_tanggal, (now() at time zone 'Asia/Jakarta')::date), 'Lab Gigi',
          format('Biaya lab %s (%s)', o.order_number, o.prosthesis_type), o.lab_cost_idr, v_lab, o.order_number, 'lab_gigi', auth.uid())
  returning id into v_id;
  update public.dental_lab_orders set expense_id = v_id, is_paid_to_lab = true where id = o.id;
  insert into public.audit_logs (user_id, user_role, clinic_id, module, action, new_value, risk_level)
  values (auth.uid(), 'admin', cid, 'FINANCE', 'LAB_COST_EXPENSED',
          jsonb_build_object('order_number', o.order_number, 'expense_id', v_id, 'jumlah', o.lab_cost_idr), 'MEDIUM');
  return v_id;
end;
$$;

revoke all on function public.order_lab_sebelum_simpan(), public.order_lab_log_awal(), public.order_lab_cegah_hapus(),
  public.lab_diperbarui() from public, anon, authenticated;
revoke all on function public.ubah_status_order_lab(uuid, text, text), public.order_lab_peringatan(),
  public.daftar_order_lab_admin(date, date), public.catat_biaya_lab_ke_pengeluaran(uuid, date) from public, anon;
grant execute on function public.ubah_status_order_lab(uuid, text, text), public.order_lab_peringatan(),
  public.daftar_order_lab_admin(date, date), public.catat_biaya_lab_ke_pengeluaran(uuid, date) to authenticated;
