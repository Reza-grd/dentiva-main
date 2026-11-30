-- =============================================================================
-- KV1 · Keuangan v2 (Modul A): Buku Uang Masuk, Tutup Kasir Harian, & Umur Piutang
-- -----------------------------------------------------------------------------
-- 1. public.payment_receipts
--    Buku uang masuk (fondasi cash-basis) yang diisi otomatis oleh trigger
--    AFTER INSERT OR UPDATE pada public.payments.
--    * Uang efektif = CASE WHEN status_pembayaran = 'cancelled' THEN 0
--                     ELSE GREATEST(LEAST(COALESCE(jumlah_bayar,0), COALESCE(total_bayar,0)), 0) END
--    * delta = efektif_baru - efektif_lama
--    * delta = 0  -> keluar cepat tanpa menulis baris (aman untuk update wa_sent = true)
--    * delta > 0  -> insert source = 'kasir', amount_idr = delta (> 0)
--    * delta < 0  -> insert source = 'koreksi', amount_idr = delta (< 0) + audit_logs MEDIUM
--    * Backfill idempoten (WHERE NOT EXISTS) untuk payments lama 'paid' & 'partial'.
--    * CATATAN ANTI HITUNG GANDA: alokasi termin K3 (treatment_plan_installment_payments)
--      adalah pembagian uang yang sudah tercatat di payments/payment_receipts, sehingga
--      laporan kas & tutup kasir HANYA membaca payment_receipts.
--
-- 2. public.cashier_shifts + RPC buka_kasir, tutup_kasir, koreksi_shift_kasir
--    * expected_cash_idr = opening_cash_idr + sum(payment_receipts metode 'cash' pada shift_date WIB)
--    * expected_non_tunai_per_metode = jsonb map 5 metode non-tunai
--      (transfer, qris, debit, credit, insurance) dari payment_receipts pada shift_date WIB.
--    * variance_idr = actual_cash_idr - expected_cash_idr; selisih != 0 wajib catatan.
--    * Satu shift berstatus 'buka' per klinik per hari; terkunci setelah ditutup
--      (koreksi hanya lewat RPC khusus admin + audit log HIGH).
--
-- 3. RPC public.report_ar_aging(p_as_of date default null)
--    * Admin & resepsionis (isolasi tenant).
--    * Umur piutang (0-30, 31-60, 61-90, >90 hari) dari tagihan pending/partial
--      + termin cicilan K3 aktif yang jatuh tempo <= p_as_of, plus collection ratio.
--    * Admin hanya menerima agregat tanpa PHI / diagnosis klinis.
-- =============================================================================

-- 1. Tabel payment_receipts ---------------------------------------------------
create table if not exists public.payment_receipts (
  id                uuid primary key default gen_random_uuid(),
  clinic_id         uuid not null references public.clinics (id) on delete cascade,
  payment_id        uuid not null references public.payments (id) on delete no action,
  amount_idr        numeric(14,2) not null,
  metode_pembayaran text not null default 'cash'
                    check (metode_pembayaran in ('cash', 'transfer', 'qris', 'debit', 'credit', 'insurance')),
  source            text not null default 'kasir'
                    check (source in ('kasir', 'koreksi')),
  received_at       timestamptz not null default now(),
  received_by       uuid references public.users (id) on delete set null,
  notes             text check (notes is null or length(notes) <= 1000),
  created_at        timestamptz not null default now(),
  constraint payment_receipts_source_amount_check
    check ((source = 'kasir' and amount_idr > 0) or (source = 'koreksi' and amount_idr < 0))
);

create index if not exists pr_clinic_received
  on public.payment_receipts (clinic_id, received_at desc);
create index if not exists pr_payment
  on public.payment_receipts (payment_id);

-- 1b. F2 · Tabel payment_installment_claims (anti piutang ganda termin pada tagihan pending/partial)
create table if not exists public.payment_installment_claims (
  id             uuid primary key default gen_random_uuid(),
  clinic_id      uuid not null references public.clinics (id) on delete cascade,
  payment_id     uuid not null references public.payments (id) on delete cascade,
  installment_id uuid not null references public.treatment_plan_installments (id) on delete cascade,
  amount_idr     numeric(14,2) not null check (amount_idr > 0),
  created_by     uuid references public.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (payment_id, installment_id)
);

create index if not exists pic_clinic_inst
  on public.payment_installment_claims (clinic_id, installment_id);
create index if not exists pic_payment
  on public.payment_installment_claims (payment_id);

-- Hapus klaim otomatis ketika alokasi termin K3 benar-benar tercatat.
create or replace function public.bersihkan_klaim_saat_alokasi_k3()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.payment_installment_claims
  where payment_id = new.payment_id
    and installment_id = new.installment_id;
  return new;
end;
$$;

drop trigger if exists trg_k3_alokasi_bersihkan_klaim on public.treatment_plan_installment_payments;
create trigger trg_k3_alokasi_bersihkan_klaim
  after insert on public.treatment_plan_installment_payments
  for each row execute function public.bersihkan_klaim_saat_alokasi_k3();

-- 2. Trigger AFTER INSERT OR UPDATE pada public.payments ----------------------
create or replace function public.catat_penerimaan_pembayaran()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_efektif_baru numeric(14,2);
  v_efektif_lama numeric(14,2);
  v_delta        numeric(14,2);
  v_metode       text;
  v_received_at  timestamptz;
  v_received_by  uuid;
begin
  v_efektif_baru := case
    when new.status_pembayaran = 'cancelled' then 0
    else greatest(least(coalesce(new.jumlah_bayar, 0), coalesce(new.total_bayar, 0)), 0)
  end;

  if tg_op = 'INSERT' then
    v_efektif_lama := 0;
  else
    v_efektif_lama := case
      when old.status_pembayaran = 'cancelled' then 0
      else greatest(least(coalesce(old.jumlah_bayar, 0), coalesce(old.total_bayar, 0)), 0)
    end;
  end if;

  -- T2 · Hapus klaim termin otomatis HANYA saat tagihan dibatalkan ('cancelled').
  -- Saat tagihan menjadi 'paid', klaim tetap bertahan sampai alokasi K3 (bayar_cicilan_rencana)
  -- berhasil dijalankan dan pemicu bersihkan_klaim_saat_alokasi_k3 menghapusnya.
  if tg_op = 'UPDATE' and new.status_pembayaran = 'cancelled' then
    delete from public.payment_installment_claims where payment_id = new.id;
  end if;

  v_delta := v_efektif_baru - v_efektif_lama;

  -- Keluar cepat bila tidak ada perubahan uang efektif (mis. update wa_sent = true atau diskon 100%).
  if v_delta = 0 then
    return new;
  end if;

  v_metode := case
    when lower(coalesce(new.metode_pembayaran, '')) in ('cash', 'transfer', 'qris', 'debit', 'credit', 'insurance')
      then lower(new.metode_pembayaran)
    else 'cash'
  end;

  v_received_by := coalesce(new.processed_by, auth.uid());

  if v_delta > 0 then
    -- T1 · Semua penerimaan dari klien (auth.uid() IS NOT NULL) maupun semua UPDATE wajib memakai waktu nyata now()
    -- agar uang yang diterima hari ini tidak lolos ke jendela shift/periode gaji lampau.
    -- Jalur seed historis superuser (INSERT tanpa JWT) tetap menghormati tanggal_pembayaran demi kompatibilitas db:fase4.
    if tg_op = 'INSERT' and auth.uid() is null then
      v_received_at := coalesce(new.tanggal_pembayaran, new.created_at, now());
    else
      v_received_at := now();
    end if;
    insert into public.payment_receipts (
      clinic_id, payment_id, amount_idr, metode_pembayaran, source, received_at, received_by
    ) values (
      new.clinic_id, new.id, v_delta, v_metode, 'kasir', v_received_at, v_received_by
    );
  else
    -- Penurunan nominal / pembatalan dicatat sebagai baris koreksi (< 0) + audit_logs MEDIUM.
    insert into public.payment_receipts (
      clinic_id, payment_id, amount_idr, metode_pembayaran, source, received_at, received_by, notes
    ) values (
      new.clinic_id, new.id, v_delta, v_metode, 'koreksi', now(), v_received_by,
      case
        when new.status_pembayaran = 'cancelled' then 'Pembatalan pembayaran'
        else 'Koreksi penurunan nominal pembayaran'
      end
    );

    insert into public.audit_logs (
      user_id, user_role, clinic_id, patient_id, visit_id,
      module, action, previous_value, new_value, risk_level
    ) values (
      auth.uid(),
      coalesce(public.get_user_role(), 'system'),
      new.clinic_id,
      new.patient_id,
      new.visit_id,
      'FINANCE',
      case
        when new.status_pembayaran = 'cancelled' then 'PAYMENT_CANCELLED_CORRECTION'
        else 'PAYMENT_AMOUNT_CORRECTION'
      end,
      jsonb_build_object(
        'payment_id', new.id,
        'status_pembayaran', old.status_pembayaran,
        'jumlah_bayar', old.jumlah_bayar,
        'total_bayar', old.total_bayar,
        'efektif_lama_idr', v_efektif_lama
      ),
      jsonb_build_object(
        'payment_id', new.id,
        'status_pembayaran', new.status_pembayaran,
        'jumlah_bayar', new.jumlah_bayar,
        'total_bayar', new.total_bayar,
        'efektif_baru_idr', v_efektif_baru,
        'delta_idr', v_delta,
        'metode_pembayaran', v_metode
      ),
      'MEDIUM'
    );
  end if;

  return new;
end;
$$;

drop trigger if exists trg_payments_catat_penerimaan on public.payments;
create trigger trg_payments_catat_penerimaan
  after insert or update on public.payments
  for each row execute function public.catat_penerimaan_pembayaran();

-- F4 · Cegah penghapusan tagihan yang sudah memiliki penerimaan kas (kecuali cascade hapus klinik).
create or replace function public.cegah_hapus_tagihan_berpenerimaan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.payment_receipts pr where pr.payment_id = old.id)
     and exists (select 1 from public.clinics c where c.id = old.clinic_id) then
    raise exception 'Tagihan sudah menerima pembayaran; batalkan (status cancelled) agar tercatat sebagai koreksi.'
      using errcode = '22023';
  end if;
  return old;
end;
$$;

drop trigger if exists trg_payments_cegah_hapus_berpenerimaan on public.payments;
create trigger trg_payments_cegah_hapus_berpenerimaan
  before delete on public.payments
  for each row execute function public.cegah_hapus_tagihan_berpenerimaan();

-- 3. Backfill idempoten untuk pembayaran lama ('paid' & 'partial') ------------
insert into public.payment_receipts (
  clinic_id, payment_id, amount_idr, metode_pembayaran, source, received_at, received_by, notes
)
select
  p.clinic_id,
  p.id,
  greatest(least(coalesce(p.jumlah_bayar, 0), coalesce(p.total_bayar, 0)), 0)::numeric(14,2),
  case
    when lower(coalesce(p.metode_pembayaran, '')) in ('cash', 'transfer', 'qris', 'debit', 'credit', 'insurance')
      then lower(p.metode_pembayaran)
    else 'cash'
  end,
  'kasir',
  coalesce(p.tanggal_pembayaran, p.created_at, now()),
  p.processed_by,
  'Backfill penerimaan pembayaran lama'
from public.payments p
where p.status_pembayaran in ('paid', 'partial')
  and greatest(least(coalesce(p.jumlah_bayar, 0), coalesce(p.total_bayar, 0)), 0) > 0
  and not exists (
    select 1 from public.payment_receipts pr where pr.payment_id = p.id
  );

-- 4. Tabel cashier_shifts (tutup kasir harian) --------------------------------
create table if not exists public.cashier_shifts (
  id                            uuid primary key default gen_random_uuid(),
  clinic_id                     uuid not null references public.clinics (id) on delete cascade,
  shift_date                    date not null,
  opened_by                     uuid references public.users (id) on delete set null,
  opened_at                     timestamptz not null default now(),
  closed_by                     uuid references public.users (id) on delete set null,
  closed_at                     timestamptz,
  -- F3 · Jendela waktu shift (dari closed_at shift sebelumnya di tanggal sama / awal hari WIB s/d waktu tutup)
  window_start                  timestamptz,
  window_end                    timestamptz,
  opening_cash_idr              numeric(14,2) not null default 0 check (opening_cash_idr >= 0),
  -- expected_cash_idr = opening_cash_idr + total payment_receipts metode 'cash' dalam jendela shift
  expected_cash_idr             numeric(14,2) not null default 0,
  actual_cash_idr               numeric(14,2) check (actual_cash_idr is null or actual_cash_idr >= 0),
  variance_idr                  numeric(14,2),
  -- Peta 5 metode non-tunai (transfer, qris, debit, credit, insurance) dari payment_receipts dalam jendela shift
  expected_non_tunai_per_metode jsonb not null default '{"transfer":0,"qris":0,"debit":0,"credit":0,"insurance":0}'::jsonb,
  status                        text not null default 'buka' check (status in ('buka', 'ditutup')),
  notes                         text check (notes is null or length(notes) <= 2000),
  created_at                    timestamptz not null default now(),
  updated_at                    timestamptz not null default now()
);

create unique index if not exists cs_satu_buka_per_hari
  on public.cashier_shifts (clinic_id, shift_date)
  where status = 'buka';

create index if not exists cs_clinic_date
  on public.cashier_shifts (clinic_id, shift_date desc);

-- Pemicu audit relasi lintas klinik pada tabel baru KV1
do $$
declare t text;
begin
  foreach t in array array['payment_receipts', 'cashier_shifts', 'payment_installment_claims'] loop
    execute format('drop trigger if exists zz_audit_tenant_relations on public.%I', t);
    execute format('create trigger zz_audit_tenant_relations before insert or update on public.%I for each row execute function public.audit_tenant_relations()', t);
  end loop;
end $$;

-- 5. Hak akses & RLS ----------------------------------------------------------
alter table public.payment_receipts            enable row level security;
alter table public.cashier_shifts              enable row level security;
alter table public.payment_installment_claims  enable row level security;

revoke all on public.payment_receipts, public.cashier_shifts, public.payment_installment_claims from anon, authenticated;
grant all on public.payment_receipts, public.cashier_shifts, public.payment_installment_claims to service_role;

-- Klien hanya boleh SELECT (tulis hanya via trigger / RPC).
grant select on public.payment_receipts, public.cashier_shifts, public.payment_installment_claims to authenticated;

drop policy if exists payment_receipts_baca on public.payment_receipts;
create policy payment_receipts_baca on public.payment_receipts
  for select to authenticated
  using (
    clinic_id = (select public.get_user_clinic_id())
    and (select public.get_user_role()) in ('admin', 'resepsionis')
  );

drop policy if exists cashier_shifts_baca on public.cashier_shifts;
create policy cashier_shifts_baca on public.cashier_shifts
  for select to authenticated
  using (
    clinic_id = (select public.get_user_clinic_id())
    and (select public.get_user_role()) in ('admin', 'resepsionis')
  );

drop policy if exists payment_installment_claims_baca on public.payment_installment_claims;
create policy payment_installment_claims_baca on public.payment_installment_claims
  for select to authenticated
  using (
    clinic_id = (select public.get_user_clinic_id())
    and (select public.get_user_role()) in ('admin', 'resepsionis')
  );

-- 6. RPC buka_kasir, tutup_kasir, koreksi_shift_kasir -------------------------
create or replace function public.buka_kasir(
  p_opening_cash_idr numeric default 0,
  p_shift_date       date default null,
  p_catatan          text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid     uuid := public.get_user_clinic_id();
  v_role  text := public.get_user_role();
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_date  date := coalesce(p_shift_date, (now() at time zone 'Asia/Jakarta')::date);
  v_s     public.cashier_shifts;
begin
  if cid is null or v_role not in ('admin', 'resepsionis') then
    raise exception 'Hanya admin atau resepsionis yang dapat membuka shift kasir' using errcode = '42501';
  end if;

  if v_date < (v_today - 1) or v_date > v_today then
    raise exception 'Tanggal shift hanya diperbolehkan hari ini atau kemarin (WIB)' using errcode = '22023';
  end if;

  if p_opening_cash_idr is null or p_opening_cash_idr < 0 or p_opening_cash_idr::text in ('NaN', 'Infinity') then
    raise exception 'Nominal modal awal kas tidak valid' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.cashier_shifts
    where clinic_id = cid and shift_date = v_date and status = 'buka'
  ) then
    raise exception 'Sudah ada shift kasir yang terbuka pada tanggal %', v_date using errcode = '22023';
  end if;

  insert into public.cashier_shifts (
    clinic_id, shift_date, opened_by, opening_cash_idr, expected_cash_idr, status, notes
  ) values (
    cid, v_date, auth.uid(), p_opening_cash_idr, p_opening_cash_idr, 'buka', nullif(trim(coalesce(p_catatan, '')), '')
  )
  returning * into v_s;

  return jsonb_build_object(
    'id', v_s.id,
    'clinic_id', v_s.clinic_id,
    'shift_date', v_s.shift_date,
    'opened_by', v_s.opened_by,
    'opened_at', v_s.opened_at,
    'opening_cash_idr', v_s.opening_cash_idr,
    'status', v_s.status,
    'notes', v_s.notes
  );
end;
$$;

create or replace function public.tutup_kasir(
  p_actual_cash_idr numeric,
  p_catatan         text default null,
  p_shift_id        uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid              uuid := public.get_user_clinic_id();
  v_role           text := public.get_user_role();
  v_s              public.cashier_shifts;
  v_prev_closed_at timestamptz;
  v_day_start      timestamptz;
  v_day_end        timestamptz;
  v_now            timestamptz := now();
  v_window_start   timestamptz;
  v_window_end     timestamptz;
  v_cash_receipts  numeric(14,2) := 0;
  v_expected_cash  numeric(14,2) := 0;
  v_variance       numeric(14,2) := 0;
  v_non_tunai      jsonb;
  v_catatan        text := nullif(trim(coalesce(p_catatan, '')), '');
begin
  if cid is null or v_role not in ('admin', 'resepsionis') then
    raise exception 'Hanya admin atau resepsionis yang dapat menutup shift kasir' using errcode = '42501';
  end if;

  if p_actual_cash_idr is null or p_actual_cash_idr < 0 or p_actual_cash_idr::text in ('NaN', 'Infinity') then
    raise exception 'Nominal kas aktual tidak valid' using errcode = '22023';
  end if;

  if p_shift_id is not null then
    select * into v_s
    from public.cashier_shifts
    where id = p_shift_id and clinic_id = cid
    for update;
  else
    select * into v_s
    from public.cashier_shifts
    where clinic_id = cid and status = 'buka'
    order by shift_date desc, opened_at desc
    limit 1
    for update;
  end if;

  if not found then
    raise exception 'Shift kasir terbuka tidak ditemukan' using errcode = '22023';
  end if;

  if v_s.status = 'ditutup' then
    raise exception 'Shift kasir sudah ditutup dan terkunci' using errcode = '22023';
  end if;

  -- F3 · Tentukan jendela waktu shift agar shift sore tidak menghitung ulang uang shift pagi.
  select max(coalesce(cs.window_end, cs.closed_at))
  into v_prev_closed_at
  from public.cashier_shifts cs
  where cs.clinic_id = cid
    and cs.shift_date = v_s.shift_date
    and cs.status = 'ditutup'
    and cs.id <> v_s.id;

  v_day_start    := (v_s.shift_date::timestamp at time zone 'Asia/Jakarta');
  v_day_end      := ((v_s.shift_date + 1)::timestamp at time zone 'Asia/Jakarta');
  v_window_start := coalesce(v_prev_closed_at, v_day_start);
  v_window_end   := least(v_now, v_day_end);

  -- Hitung penerimaan dalam jendela shift HANYA dari payment_receipts (anti hitung ganda dengan alokasi termin K3).
  select
    coalesce(sum(pr.amount_idr) filter (where pr.metode_pembayaran = 'cash'), 0)::numeric(14,2),
    jsonb_build_object(
      'transfer',  coalesce(sum(pr.amount_idr) filter (where pr.metode_pembayaran = 'transfer'), 0)::numeric(14,2),
      'qris',      coalesce(sum(pr.amount_idr) filter (where pr.metode_pembayaran = 'qris'), 0)::numeric(14,2),
      'debit',     coalesce(sum(pr.amount_idr) filter (where pr.metode_pembayaran = 'debit'), 0)::numeric(14,2),
      'credit',    coalesce(sum(pr.amount_idr) filter (where pr.metode_pembayaran = 'credit'), 0)::numeric(14,2),
      'insurance', coalesce(sum(pr.amount_idr) filter (where pr.metode_pembayaran = 'insurance'), 0)::numeric(14,2)
    )
  into v_cash_receipts, v_non_tunai
  from public.payment_receipts pr
  where pr.clinic_id = cid
    and (
      (v_prev_closed_at is null and pr.received_at >= v_window_start)
      or (v_prev_closed_at is not null and pr.received_at > v_window_start)
    )
    and (
      (v_now < v_day_end and pr.received_at <= v_window_end)
      or (v_now >= v_day_end and pr.received_at < v_day_end)
    );

  v_expected_cash := v_s.opening_cash_idr + v_cash_receipts;
  v_variance := p_actual_cash_idr - v_expected_cash;

  if v_variance <> 0 and v_catatan is null then
    raise exception 'Catatan wajib diisi apabila terdapat selisih kas (selisih Rp %)', v_variance using errcode = '22023';
  end if;

  update public.cashier_shifts
  set
    closed_by                     = auth.uid(),
    closed_at                     = v_now,
    window_start                  = v_window_start,
    window_end                    = v_window_end,
    expected_cash_idr             = v_expected_cash,
    actual_cash_idr               = p_actual_cash_idr,
    variance_idr                  = v_variance,
    expected_non_tunai_per_metode = v_non_tunai,
    status                        = 'ditutup',
    notes                         = coalesce(v_catatan, notes),
    updated_at                    = v_now
  where id = v_s.id
  returning * into v_s;

  insert into public.audit_logs (
    user_id, user_role, clinic_id, module, action, new_value, risk_level
  ) values (
    auth.uid(),
    v_role,
    cid,
    'FINANCE',
    'CASHIER_SHIFT_CLOSED',
    jsonb_build_object(
      'shift_id', v_s.id,
      'shift_date', v_s.shift_date,
      'window_start', v_s.window_start,
      'window_end', v_s.window_end,
      'opening_cash_idr', v_s.opening_cash_idr,
      'cash_receipts_idr', v_cash_receipts,
      'expected_cash_idr', v_s.expected_cash_idr,
      'actual_cash_idr', v_s.actual_cash_idr,
      'variance_idr', v_s.variance_idr,
      'expected_non_tunai_per_metode', v_s.expected_non_tunai_per_metode
    ),
    case when v_variance = 0 then 'LOW' else 'MEDIUM' end
  );

  return jsonb_build_object(
    'id', v_s.id,
    'clinic_id', v_s.clinic_id,
    'shift_date', v_s.shift_date,
    'opened_by', v_s.opened_by,
    'closed_by', v_s.closed_by,
    'closed_at', v_s.closed_at,
    'window_start', v_s.window_start,
    'window_end', v_s.window_end,
    'opening_cash_idr', v_s.opening_cash_idr,
    'cash_receipts_idr', v_cash_receipts,
    'expected_cash_idr', v_s.expected_cash_idr,
    'actual_cash_idr', v_s.actual_cash_idr,
    'variance_idr', v_s.variance_idr,
    'expected_non_tunai_per_metode', v_s.expected_non_tunai_per_metode,
    'status', v_s.status,
    'notes', v_s.notes
  );
end;
$$;

-- Koreksi shift yang sudah ditutup: hanya admin + wajib catatan + audit_logs HIGH.
create or replace function public.koreksi_shift_kasir(
  p_shift_id        uuid,
  p_actual_cash_idr numeric,
  p_catatan         text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid        uuid := public.get_user_clinic_id();
  v_role     text := public.get_user_role();
  v_s        public.cashier_shifts;
  v_lama     jsonb;
  v_variance numeric(14,2);
  v_catatan  text := nullif(trim(coalesce(p_catatan, '')), '');
begin
  if cid is null or v_role is distinct from 'admin' then
    raise exception 'Hanya admin yang dapat mengoreksi shift kasir yang sudah ditutup' using errcode = '42501';
  end if;

  if p_actual_cash_idr is null or p_actual_cash_idr < 0 or p_actual_cash_idr::text in ('NaN', 'Infinity') then
    raise exception 'Nominal kas aktual tidak valid' using errcode = '22023';
  end if;

  if v_catatan is null or length(v_catatan) < 5 then
    raise exception 'Catatan koreksi wajib diisi (minimal 5 karakter)' using errcode = '22023';
  end if;

  select * into v_s
  from public.cashier_shifts
  where id = p_shift_id and clinic_id = cid
  for update;

  if not found then
    raise exception 'Shift kasir tidak ditemukan' using errcode = '22023';
  end if;

  if v_s.status <> 'ditutup' then
    raise exception 'Gunakan tutup_kasir untuk shift yang masih terbuka' using errcode = '22023';
  end if;

  v_lama := jsonb_build_object(
    'actual_cash_idr', v_s.actual_cash_idr,
    'variance_idr', v_s.variance_idr,
    'notes', v_s.notes
  );

  v_variance := p_actual_cash_idr - v_s.expected_cash_idr;

  update public.cashier_shifts
  set
    actual_cash_idr = p_actual_cash_idr,
    variance_idr    = v_variance,
    notes           = v_catatan,
    updated_at      = now()
  where id = v_s.id
  returning * into v_s;

  insert into public.audit_logs (
    user_id, user_role, clinic_id, module, action, previous_value, new_value, risk_level
  ) values (
    auth.uid(),
    'admin',
    cid,
    'FINANCE',
    'CASHIER_SHIFT_CORRECTED',
    v_lama,
    jsonb_build_object(
      'shift_id', v_s.id,
      'actual_cash_idr', v_s.actual_cash_idr,
      'variance_idr', v_s.variance_idr,
      'notes', v_s.notes
    ),
    'HIGH'
  );

  return jsonb_build_object(
    'id', v_s.id,
    'shift_date', v_s.shift_date,
    'expected_cash_idr', v_s.expected_cash_idr,
    'actual_cash_idr', v_s.actual_cash_idr,
    'variance_idr', v_s.variance_idr,
    'status', v_s.status,
    'notes', v_s.notes
  );
end;
$$;

-- 6b. F2 · RPC klaim_termin_tagihan (anti piutang ganda termin pada tagihan pending/partial)
create or replace function public.klaim_termin_tagihan(
  p_payment_id     uuid,
  p_installment_id uuid,
  p_amount_idr     numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid         uuid := public.get_user_clinic_id();
  v_role      text := public.get_user_role();
  v_pay       public.payments;
  v_inst      public.treatment_plan_installments;
  v_sisa_inst numeric(14,2);
  v_claim     public.payment_installment_claims;
begin
  if cid is null or v_role is distinct from 'resepsionis' then
    raise exception 'Hanya resepsionis yang dapat menandai klaim termin pada tagihan' using errcode = '42501';
  end if;

  if p_payment_id is null or p_installment_id is null then
    raise exception 'ID tagihan dan ID termin wajib diisi' using errcode = '22023';
  end if;

  if p_amount_idr is null or p_amount_idr < 0 or p_amount_idr::text in ('NaN', 'Infinity') then
    raise exception 'Nominal klaim termin tidak valid' using errcode = '22023';
  end if;

  -- Nominal 0 menghapus klaim untuk pasangan (payment_id, installment_id).
  if p_amount_idr = 0 then
    delete from public.payment_installment_claims
    where clinic_id = cid
      and payment_id = p_payment_id
      and installment_id = p_installment_id;
    return jsonb_build_object(
      'status', 'dihapus',
      'payment_id', p_payment_id,
      'installment_id', p_installment_id,
      'amount_idr', 0
    );
  end if;

  select * into v_pay
  from public.payments
  where id = p_payment_id and clinic_id = cid;
  if not found then
    raise exception 'Tagihan tidak ditemukan di klinik ini' using errcode = '22023';
  end if;

  if v_pay.status_pembayaran not in ('pending', 'partial') then
    raise exception 'Klaim termin hanya berlaku untuk tagihan berstatus pending atau partial' using errcode = '22023';
  end if;

  select * into v_inst
  from public.treatment_plan_installments
  where id = p_installment_id and clinic_id = cid;
  if not found then
    raise exception 'Termin cicilan tidak ditemukan di klinik ini' using errcode = '22023';
  end if;

  if v_inst.dibatalkan or v_inst.status not in ('belum_bayar', 'sebagian') then
    raise exception 'Termin cicilan sudah lunas atau dibatalkan' using errcode = '22023';
  end if;

  -- Termin harus milik pasien yang sama dengan tagihan dan paketnya masih aktif.
  if not exists (
    select 1 from public.treatment_plan_cases c
    where c.id = v_inst.case_id
      and c.clinic_id = cid
      and c.patient_id is not distinct from v_pay.patient_id
      and c.status in ('disetujui', 'berjalan')
  ) then
    raise exception 'Termin bukan milik pasien tagihan ini atau paket perawatan tidak aktif' using errcode = '22023';
  end if;

  if p_amount_idr > coalesce(v_pay.total_bayar, 0) then
    raise exception 'Nominal klaim (Rp %) melebihi total tagihan (Rp %)', p_amount_idr, v_pay.total_bayar using errcode = '22023';
  end if;

  -- Sisa termin dikurangi klaim aktif dari tagihan LAIN (klaim tagihan ini akan ditimpa).
  v_sisa_inst := greatest(
    v_inst.amount_due_idr - v_inst.amount_paid_idr - coalesce((
      select sum(pic.amount_idr)
      from public.payment_installment_claims pic
      join public.payments pm on pm.id = pic.payment_id
      where pic.installment_id = p_installment_id
        and pic.payment_id <> p_payment_id
        and pic.clinic_id = cid
        and pm.status_pembayaran in ('pending', 'partial', 'paid')
    ), 0), 0)::numeric(14,2);
  if p_amount_idr > v_sisa_inst then
    raise exception 'Nominal klaim (Rp %) melebihi sisa termin yang belum ditagihkan (Rp %)', p_amount_idr, v_sisa_inst using errcode = '22023';
  end if;

  insert into public.payment_installment_claims (
    clinic_id, payment_id, installment_id, amount_idr, created_by
  ) values (
    cid, p_payment_id, p_installment_id, p_amount_idr::numeric(14,2), auth.uid()
  )
  on conflict (payment_id, installment_id) do update
    set amount_idr = excluded.amount_idr,
        updated_at = now()
  returning * into v_claim;

  return jsonb_build_object(
    'status', 'aktif',
    'id', v_claim.id,
    'payment_id', v_claim.payment_id,
    'installment_id', v_claim.installment_id,
    'amount_idr', v_claim.amount_idr
  );
end;
$$;

-- 7. RPC report_ar_aging (Umur Piutang & Collection Ratio) --------------------
create or replace function public.report_ar_aging(
  p_as_of date default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cid            uuid := public.get_user_clinic_id();
  v_role         text := public.get_user_role();
  v_as_of        date := coalesce(p_as_of, (now() at time zone 'Asia/Jakarta')::date);
  v_awal_bulan   date := date_trunc('month', v_as_of)::date;
  v_tagihan_bln  numeric(14,2) := 0;
  v_masuk_bln    numeric(14,2) := 0;
  v_ratio        numeric(6,2)  := 0;
  v_ringkasan    jsonb;
  v_buckets      jsonb;
  v_daftar       jsonb := '[]'::jsonb;
begin
  if cid is null or v_role not in ('admin', 'resepsionis') then
    raise exception 'Hanya admin atau resepsionis yang dapat mengakses laporan piutang' using errcode = '42501';
  end if;

  -- Collection ratio periode bulan berjalan (awal bulan s/d v_as_of WIB).
  -- F1 · Memakai tanggal terbit tagihan yang tidak berubah (p.created_at WIB).
  -- HANYA menghitung payment_receipts vs payments (tidak menjumlahkan alokasi termin K3).
  select coalesce(sum(p.total_bayar), 0)::numeric(14,2)
  into v_tagihan_bln
  from public.payments p
  where p.clinic_id = cid
    and coalesce(p.status_pembayaran, 'pending') <> 'cancelled'
    and (p.created_at at time zone 'Asia/Jakarta')::date between v_awal_bulan and v_as_of;

  select coalesce(sum(pr.amount_idr), 0)::numeric(14,2)
  into v_masuk_bln
  from public.payment_receipts pr
  where pr.clinic_id = cid
    and (pr.received_at at time zone 'Asia/Jakarta')::date between v_awal_bulan and v_as_of;

  v_ratio := case
    when v_tagihan_bln > 0 then round((v_masuk_bln / v_tagihan_bln) * 100, 2)
    else 0::numeric
  end;

  -- Gabungkan piutang tagihan (pending/partial) + termin cicilan K3 aktif yang jatuh tempo <= v_as_of.
  with piutang_tagihan as (
    select
      'tagihan'::text                                                as sumber,
      p.id                                                           as ref_id,
      p.patient_id                                                   as patient_id,
      coalesce(p.invoice_number, 'Tagihan')::text                    as referensi,
      (p.created_at at time zone 'Asia/Jakarta')::date               as tanggal_acuan,
      coalesce(p.total_bayar, 0)::numeric(14,2)                      as total_tagihan_idr,
      coalesce(pr_sum.terbayar, 0)::numeric(14,2)                    as sudah_bayar_idr,
      greatest(coalesce(p.total_bayar, 0) - coalesce(pr_sum.terbayar, 0), 0)::numeric(14,2) as sisa_piutang_idr
    from public.payments p
    left join lateral (
      select coalesce(sum(pr.amount_idr), 0) as terbayar
      from public.payment_receipts pr
      where pr.payment_id = p.id
    ) pr_sum on true
    where p.clinic_id = cid
      and p.status_pembayaran in ('pending', 'partial')
      and (p.created_at at time zone 'Asia/Jakarta')::date <= v_as_of
      and greatest(coalesce(p.total_bayar, 0) - coalesce(pr_sum.terbayar, 0), 0) > 0
  ),
  piutang_cicilan as (
    select
      'cicilan'::text                                                as sumber,
      i.id                                                           as ref_id,
      c.patient_id                                                   as patient_id,
      (c.title || ' - ' || i.label)::text                            as referensi,
      coalesce(i.due_date, (i.created_at at time zone 'Asia/Jakarta')::date) as tanggal_acuan,
      i.amount_due_idr::numeric(14,2)                                as total_tagihan_idr,
      i.amount_paid_idr::numeric(14,2)                               as sudah_bayar_idr,
      greatest(i.amount_due_idr - i.amount_paid_idr - coalesce(klaim_sum.diklaim, 0), 0)::numeric(14,2) as sisa_piutang_idr
    from public.treatment_plan_installments i
    join public.treatment_plan_cases c on c.id = i.case_id
    left join lateral (
      select coalesce(sum(pic.amount_idr), 0) as diklaim
      from public.payment_installment_claims pic
      join public.payments pm on pm.id = pic.payment_id
      where pic.installment_id = i.id
        and pic.clinic_id = cid
        and pm.clinic_id = cid
        and pm.status_pembayaran in ('pending', 'partial', 'paid')
    ) klaim_sum on true
    where i.clinic_id = cid
      and c.clinic_id = cid
      and not i.dibatalkan
      and i.status in ('belum_bayar', 'sebagian')
      and c.status in ('disetujui', 'berjalan')
      and coalesce(i.due_date, (i.created_at at time zone 'Asia/Jakarta')::date) <= v_as_of
      and greatest(i.amount_due_idr - i.amount_paid_idr - coalesce(klaim_sum.diklaim, 0), 0) > 0
  ),
  semua as (
    select
      u.*,
      greatest(v_as_of - u.tanggal_acuan, 0)::int as umur_hari,
      case
        when greatest(v_as_of - u.tanggal_acuan, 0) <= 30 then '0-30'
        when greatest(v_as_of - u.tanggal_acuan, 0) <= 60 then '31-60'
        when greatest(v_as_of - u.tanggal_acuan, 0) <= 90 then '61-90'
        else '>90'
      end as bucket
    from (
      select * from piutang_tagihan
      union all
      select * from piutang_cicilan
    ) u
  )
  select
    jsonb_build_object(
      'total_piutang_idr',           coalesce(sum(s.sisa_piutang_idr), 0)::numeric(14,2),
      'total_piutang_tagihan_idr',   coalesce(sum(s.sisa_piutang_idr) filter (where s.sumber = 'tagihan'), 0)::numeric(14,2),
      'total_piutang_cicilan_idr',   coalesce(sum(s.sisa_piutang_idr) filter (where s.sumber = 'cicilan'), 0)::numeric(14,2),
      'jumlah_item',                 count(*)::int,
      'total_tagihan_periode_idr',   v_tagihan_bln,
      'total_uang_masuk_periode_idr', v_masuk_bln,
      'collection_ratio_persen',     v_ratio
    ),
    jsonb_build_object(
      '0-30', jsonb_build_object(
        'jumlah',    count(*) filter (where s.bucket = '0-30'),
        'total_idr', coalesce(sum(s.sisa_piutang_idr) filter (where s.bucket = '0-30'), 0)::numeric(14,2)
      ),
      '31-60', jsonb_build_object(
        'jumlah',    count(*) filter (where s.bucket = '31-60'),
        'total_idr', coalesce(sum(s.sisa_piutang_idr) filter (where s.bucket = '31-60'), 0)::numeric(14,2)
      ),
      '61-90', jsonb_build_object(
        'jumlah',    count(*) filter (where s.bucket = '61-90'),
        'total_idr', coalesce(sum(s.sisa_piutang_idr) filter (where s.bucket = '61-90'), 0)::numeric(14,2)
      ),
      '>90', jsonb_build_object(
        'jumlah',    count(*) filter (where s.bucket = '>90'),
        'total_idr', coalesce(sum(s.sisa_piutang_idr) filter (where s.bucket = '>90'), 0)::numeric(14,2)
      )
    ),
    case
      when v_role = 'resepsionis' then
        coalesce(
          jsonb_agg(
            jsonb_build_object(
              'sumber',            s.sumber,
              'ref_id',            s.ref_id,
              'patient_id',        s.patient_id,
              'nama_pasien',       pat.nama_lengkap,
              'no_rm',             pat.no_rm,
              'no_wa',             pat.no_wa,
              'referensi',         s.referensi,
              'tanggal_acuan',     s.tanggal_acuan,
              'umur_hari',         s.umur_hari,
              'bucket',            s.bucket,
              'total_tagihan_idr', s.total_tagihan_idr,
              'sudah_bayar_idr',   s.sudah_bayar_idr,
              'sisa_piutang_idr',  s.sisa_piutang_idr
            )
            order by s.umur_hari desc, s.sisa_piutang_idr desc
          ),
          '[]'::jsonb
        )
      else '[]'::jsonb
    end
  into v_ringkasan, v_buckets, v_daftar
  from semua s
  left join public.patients pat on pat.id = s.patient_id and pat.clinic_id = cid;

  return jsonb_build_object(
    'as_of',         v_as_of,
    'ringkasan',     v_ringkasan,
    'buckets',       v_buckets,
    'daftar_piutang', v_daftar
  );
end;
$$;

-- 8. Grant & Revoke fungsi ----------------------------------------------------
revoke all on function
  public.catat_penerimaan_pembayaran(),
  public.cegah_hapus_tagihan_berpenerimaan(),
  public.bersihkan_klaim_saat_alokasi_k3()
from public, anon, authenticated;

revoke all on function
  public.buka_kasir(numeric, date, text),
  public.tutup_kasir(numeric, text, uuid),
  public.koreksi_shift_kasir(uuid, numeric, text),
  public.klaim_termin_tagihan(uuid, uuid, numeric),
  public.report_ar_aging(date)
from public, anon;

grant execute on function
  public.buka_kasir(numeric, date, text),
  public.tutup_kasir(numeric, text, uuid),
  public.koreksi_shift_kasir(uuid, numeric, text),
  public.klaim_termin_tagihan(uuid, uuid, numeric),
  public.report_ar_aging(date)
to authenticated;
