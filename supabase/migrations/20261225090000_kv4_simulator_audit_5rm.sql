-- =============================================================================
-- KV4 · Keuangan v2 (Modul D): Audit Acak 5 Rekam Medis oleh Dokter PJ Medis
-- -----------------------------------------------------------------------------
-- Catatan: Simulator Skema Gaji (PayrollSimulator.jsx) berjalan 100% di klien
-- memakai rata-rata uang masuk 6 bulan dari report_pnl (KV3), sehingga migrasi
-- ini khusus membangun fondasi backend Audit Acak 5 Rekam Medis:
--
--   1. public.clinical_audits
--      * RLS KETAT: HANYA dokter dengan users.is_medical_director = true pada
--        klinik sendiri yang boleh membaca/menulis (SELECT/INSERT/UPDATE).
--      * Admin, dokter non-PJ, resepsionis, anon, dan klinik lain = 0 akses.
--      * Pemicu zz_audit_tenant_relations mencegah relasi lintas klinik.
--   2. RPC public.pilih_audit_acak(p_period_month date default null)
--      * Hanya dokter is_medical_director = true.
--      * Idempoten per (clinic_id, period_month) dengan advisory lock transaksi.
--      * Memilih hingga 5 kunjungan completed acak, memprioritaskan kunjungan
--        dokter lain (bukan dokter PJ sendiri bila masih ada pilihan lain).
--   3. RPC public.simpan_hasil_audit_klinis(...)
--      * Hanya dokter is_medical_director = true.
--      * Checklist 4 indikator (diagnosis, consent, rencana, dokumentasi) +
--        skor otomatis (0/25/50/75/100) + audit_logs tanpa PHI.
--   4. RPC public.ringkasan_audit_klinis_admin(p_months int default 6)
--      * Admin & dokter PJ medis: HANYA agregat skor & kepatuhan per bulan,
--        tanpa visit_id, patient_id, nama pasien, nama dokter, atau catatan.
-- =============================================================================

-- 1. Tabel public.clinical_audits ---------------------------------------------
create table if not exists public.clinical_audits (
  id           uuid primary key default gen_random_uuid(),
  clinic_id    uuid not null default public.get_user_clinic_id()
               references public.clinics (id) on delete cascade,
  period_month date not null check (period_month = date_trunc('month', period_month)::date),
  visit_id     uuid not null references public.visits (id) on delete cascade,
  auditor_id   uuid not null references public.users (id) on delete restrict,
  checklist    jsonb not null default '{
    "diagnosis_sesuai_tindakan": null,
    "consent_tindakan_berisiko": null,
    "rencana_disetujui_pasien": null,
    "dokumentasi_lengkap": null
  }'::jsonb,
  skor         smallint check (skor is null or skor between 0 and 100),
  catatan      text check (catatan is null or length(catatan) <= 2000),
  status       text not null default 'draft' check (status in ('draft', 'selesai')),
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (clinic_id, period_month, visit_id)
);

create index if not exists ca_clinic_period
  on public.clinical_audits (clinic_id, period_month desc, status);

create index if not exists ca_visit
  on public.clinical_audits (visit_id);

drop trigger if exists zz_audit_tenant_relations on public.clinical_audits;
create trigger zz_audit_tenant_relations
  before insert or update on public.clinical_audits
  for each row execute function public.audit_tenant_relations();

-- 2. Hak akses & RLS ketat (khusus Dokter Penanggung Jawab Medis) -------------
alter table public.clinical_audits enable row level security;

revoke all on public.clinical_audits from anon, authenticated;
grant all on public.clinical_audits to service_role;
grant select, insert, update on public.clinical_audits to authenticated;

drop policy if exists clinical_audits_pj_medis on public.clinical_audits;
create policy clinical_audits_pj_medis on public.clinical_audits
  for all to authenticated
  using (
    clinic_id = (select public.get_user_clinic_id())
    and (select public.get_user_role()) = 'dokter'
    and exists (
      select 1 from public.users u
      where u.id = (select auth.uid())
        and u.clinic_id = clinic_id
        and u.role = 'dokter'
        and u.is_medical_director = true
    )
  )
  with check (
    clinic_id = (select public.get_user_clinic_id())
    and (select public.get_user_role()) = 'dokter'
    and exists (
      select 1 from public.users u
      where u.id = (select auth.uid())
        and u.clinic_id = clinic_id
        and u.role = 'dokter'
        and u.is_medical_director = true
    )
  );

-- 3. RPC public.pilih_audit_acak ----------------------------------------------
create or replace function public.pilih_audit_acak(
  p_period_month date default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid         uuid := public.get_user_clinic_id();
  v_role      text := public.get_user_role();
  v_uid       uuid := auth.uid();
  v_today     date := (now() at time zone 'Asia/Jakarta')::date;
  v_cur_month date := date_trunc('month', v_today)::date;
  v_period    date := date_trunc('month', coalesce(p_period_month, v_today))::date;
  v_end       date := (date_trunc('month', coalesce(p_period_month, v_today)) + interval '1 month')::date;
  v_is_pj     boolean := false;
  v_sudah_ada boolean := false;
  v_inserted  int := 0;
  v_items     jsonb := '[]'::jsonb;
begin
  if cid is null or v_uid is null or v_role is distinct from 'dokter' then
    raise exception 'Hanya dokter penanggung jawab medis yang dapat memilih audit rekam medis' using errcode = '42501';
  end if;

  select exists (
    select 1 from public.users u
    where u.id = v_uid
      and u.clinic_id = cid
      and u.role = 'dokter'
      and u.is_medical_director = true
  ) into v_is_pj;

  if not v_is_pj then
    raise exception 'Hanya dokter penanggung jawab medis yang dapat memilih audit rekam medis' using errcode = '42501';
  end if;

  if v_period > v_cur_month then
    raise exception 'Periode audit tidak boleh berada di masa depan' using errcode = '22023';
  end if;

  -- Kunci transaksi per (clinic_id, period_month) agar idempoten saat dipanggil bersamaan.
  perform pg_advisory_xact_lock(hashtext(cid::text || ':clinical_audit:' || v_period::text));

  select exists (
    select 1 from public.clinical_audits ca
    where ca.clinic_id = cid and ca.period_month = v_period
  ) into v_sudah_ada;

  if not v_sudah_ada then
    -- Prioritaskan kunjungan dokter lain (bukan dokter PJ sendiri); baru ambil milik sendiri bila kandidat lain < 5.
    with kandidat as (
      select v.id as visit_id
      from public.visits v
      where v.clinic_id = cid
        and v.deleted_at is null
        and v.status = 'completed'
        and v.tanggal_kunjungan >= v_period
        and v.tanggal_kunjungan < v_end
      order by (v.dokter_id is not distinct from v_uid) asc, random()
      limit 5
    ),
    ins as (
      insert into public.clinical_audits (clinic_id, period_month, visit_id, auditor_id, status)
      select cid, v_period, k.visit_id, v_uid, 'draft'
      from kandidat k
      on conflict (clinic_id, period_month, visit_id) do nothing
      returning id
    )
    select count(*)::int into v_inserted from ins;

    if v_inserted > 0 then
      insert into public.audit_logs (
        user_id, user_role, clinic_id, module, action, new_value, risk_level
      ) values (
        v_uid,
        'dokter',
        cid,
        'CLINICAL',
        'CLINICAL_AUDIT_GENERATED',
        jsonb_build_object(
          'period_month', v_period,
          'jumlah_sampel', v_inserted
        ),
        'LOW'
      );
    end if;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id',                ca.id,
        'period_month',      ca.period_month,
        'visit_id',          ca.visit_id,
        'tanggal_kunjungan', v.tanggal_kunjungan,
        'nama_pasien',       pat.nama_lengkap,
        'no_rm',             pat.no_rm,
        'dokter_id',         v.dokter_id,
        'nama_dokter',       dok.full_name,
        'checklist',         ca.checklist,
        'skor',              ca.skor,
        'catatan',           ca.catatan,
        'status',            ca.status,
        'completed_at',      ca.completed_at,
        'created_at',        ca.created_at
      )
      order by v.tanggal_kunjungan asc, ca.created_at asc
    ),
    '[]'::jsonb
  )
  into v_items
  from public.clinical_audits ca
  join public.visits v on v.id = ca.visit_id and v.clinic_id = cid
  left join public.patients pat on pat.id = v.patient_id and pat.clinic_id = cid
  left join public.users dok on dok.id = v.dokter_id and dok.clinic_id = cid
  where ca.clinic_id = cid
    and ca.period_month = v_period;

  return jsonb_build_object(
    'period_month',   v_period,
    'sudah_ada',      v_sudah_ada,
    'jumlah_dipilih', jsonb_array_length(v_items),
    'items',          v_items
  );
end;
$$;

-- 4. RPC public.simpan_hasil_audit_klinis -------------------------------------
create or replace function public.simpan_hasil_audit_klinis(
  p_audit_id  uuid,
  p_checklist jsonb,
  p_catatan   text default null,
  p_selesai   boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cid         uuid := public.get_user_clinic_id();
  v_role      text := public.get_user_role();
  v_uid       uuid := auth.uid();
  v_is_pj     boolean := false;
  v_row       public.clinical_audits;
  v_k         text;
  v_val       jsonb;
  v_clean     jsonb := '{}'::jsonb;
  v_diisi     int := 0;
  v_benar     int := 0;
  v_skor      smallint := null;
  v_catatan   text := nullif(btrim(coalesce(p_catatan, '')), '');
  v_keys      constant text[] := array[
    'diagnosis_sesuai_tindakan',
    'consent_tindakan_berisiko',
    'rencana_disetujui_pasien',
    'dokumentasi_lengkap'
  ];
begin
  if cid is null or v_uid is null or v_role is distinct from 'dokter' then
    raise exception 'Hanya dokter penanggung jawab medis yang dapat menyimpan hasil audit' using errcode = '42501';
  end if;

  select exists (
    select 1 from public.users u
    where u.id = v_uid
      and u.clinic_id = cid
      and u.role = 'dokter'
      and u.is_medical_director = true
  ) into v_is_pj;

  if not v_is_pj then
    raise exception 'Hanya dokter penanggung jawab medis yang dapat menyimpan hasil audit' using errcode = '42501';
  end if;

  if p_audit_id is null or p_checklist is null or jsonb_typeof(p_checklist) <> 'object' then
    raise exception 'Data checklist audit tidak valid' using errcode = '22023';
  end if;

  if v_catatan is not null and length(v_catatan) > 2000 then
    raise exception 'Catatan audit maksimal 2000 karakter' using errcode = '22023';
  end if;

  select * into v_row
  from public.clinical_audits
  where id = p_audit_id and clinic_id = cid
  for update;

  if not found then
    raise exception 'Data audit tidak ditemukan di klinik ini' using errcode = '22023';
  end if;

  foreach v_k in array v_keys loop
    v_val := p_checklist -> v_k;
    if v_val is null or jsonb_typeof(v_val) = 'null' then
      v_clean := v_clean || jsonb_build_object(v_k, null);
    elsif jsonb_typeof(v_val) = 'boolean' then
      v_clean := v_clean || jsonb_build_object(v_k, v_val);
      v_diisi := v_diisi + 1;
      if (v_val::text = 'true') then
        v_benar := v_benar + 1;
      end if;
    else
      raise exception 'Nilai checklist "%" harus berupa ya/tidak (boolean) atau kosong', v_k using errcode = '22023';
    end if;
  end loop;

  if coalesce(p_selesai, false) and v_diisi < 4 then
    raise exception 'Seluruh 4 poin checklist wajib diisi sebelum menandai audit selesai' using errcode = '22023';
  end if;

  if v_diisi > 0 then
    v_skor := round((v_benar::numeric / 4) * 100)::smallint;
  end if;

  update public.clinical_audits
  set
    checklist    = v_clean,
    skor         = v_skor,
    catatan      = v_catatan,
    status       = case when coalesce(p_selesai, false) then 'selesai' else 'draft' end,
    completed_at = case when coalesce(p_selesai, false) then now() else null end,
    updated_at   = now()
  where id = v_row.id
  returning * into v_row;

  if v_row.status = 'selesai' then
    insert into public.audit_logs (
      user_id, user_role, clinic_id, module, action, new_value, risk_level
    ) values (
      v_uid,
      'dokter',
      cid,
      'CLINICAL',
      'CLINICAL_AUDIT_COMPLETED',
      jsonb_build_object(
        'audit_id',     v_row.id,
        'period_month', v_row.period_month,
        'skor',         v_row.skor,
        'status',       v_row.status
      ),
      'LOW'
    );
  end if;

  return jsonb_build_object(
    'id',           v_row.id,
    'period_month', v_row.period_month,
    'visit_id',     v_row.visit_id,
    'checklist',    v_row.checklist,
    'skor',         v_row.skor,
    'catatan',      v_row.catatan,
    'status',       v_row.status,
    'completed_at', v_row.completed_at,
    'updated_at',   v_row.updated_at
  );
end;
$$;

-- 5. RPC public.ringkasan_audit_klinis_admin (agregat bulanan bebas PHI) ------
create or replace function public.ringkasan_audit_klinis_admin(
  p_months int default 6
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cid         uuid := public.get_user_clinic_id();
  v_role      text := public.get_user_role();
  v_uid       uuid := auth.uid();
  v_is_pj     boolean := false;
  v_cur_month date := date_trunc('month', (now() at time zone 'Asia/Jakarta')::date)::date;
  v_start     date;
  v_bulanan   jsonb := '[]'::jsonb;
begin
  if cid is null or v_uid is null then
    raise exception 'Akses ditolak' using errcode = '42501';
  end if;

  if v_role = 'dokter' then
    select exists (
      select 1 from public.users u
      where u.id = v_uid
        and u.clinic_id = cid
        and u.role = 'dokter'
        and u.is_medical_director = true
    ) into v_is_pj;
  end if;

  if v_role is distinct from 'admin' and not v_is_pj then
    raise exception 'Hanya admin atau dokter penanggung jawab medis yang dapat melihat ringkasan audit' using errcode = '42501';
  end if;

  if p_months is null or p_months < 1 or p_months > 24 then
    raise exception 'Rentang bulan harus di antara 1 sampai 24 bulan' using errcode = '22023';
  end if;

  v_start := (v_cur_month - ((p_months - 1) || ' months')::interval)::date;

  with per_bulan as (
    select
      ca.period_month,
      count(*)::int as jumlah_sampel,
      count(*) filter (where ca.status = 'selesai')::int as jumlah_selesai,
      round(avg(ca.skor) filter (where ca.status = 'selesai'), 2) as rata_rata_skor,
      case
        when count(*) filter (where ca.status = 'selesai') > 0 then
          round(
            (count(*) filter (where ca.status = 'selesai' and (ca.checklist ->> 'diagnosis_sesuai_tindakan') = 'true')::numeric
             / count(*) filter (where ca.status = 'selesai')::numeric) * 100,
            2
          )
        else null::numeric
      end as kepatuhan_diagnosis_pct,
      case
        when count(*) filter (where ca.status = 'selesai') > 0 then
          round(
            (count(*) filter (where ca.status = 'selesai' and (ca.checklist ->> 'consent_tindakan_berisiko') = 'true')::numeric
             / count(*) filter (where ca.status = 'selesai')::numeric) * 100,
            2
          )
        else null::numeric
      end as kepatuhan_consent_pct,
      case
        when count(*) filter (where ca.status = 'selesai') > 0 then
          round(
            (count(*) filter (where ca.status = 'selesai' and (ca.checklist ->> 'rencana_disetujui_pasien') = 'true')::numeric
             / count(*) filter (where ca.status = 'selesai')::numeric) * 100,
            2
          )
        else null::numeric
      end as kepatuhan_rencana_pct,
      case
        when count(*) filter (where ca.status = 'selesai') > 0 then
          round(
            (count(*) filter (where ca.status = 'selesai' and (ca.checklist ->> 'dokumentasi_lengkap') = 'true')::numeric
             / count(*) filter (where ca.status = 'selesai')::numeric) * 100,
            2
          )
        else null::numeric
      end as kepatuhan_dokumentasi_pct
    from public.clinical_audits ca
    where ca.clinic_id = cid
      and ca.period_month >= v_start
      and ca.period_month <= v_cur_month
    group by ca.period_month
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'period_month',              pb.period_month,
        'jumlah_sampel',             pb.jumlah_sampel,
        'jumlah_selesai',            pb.jumlah_selesai,
        'rata_rata_skor',            pb.rata_rata_skor,
        'kepatuhan_diagnosis_pct',   pb.kepatuhan_diagnosis_pct,
        'kepatuhan_consent_pct',     pb.kepatuhan_consent_pct,
        'kepatuhan_rencana_pct',     pb.kepatuhan_rencana_pct,
        'kepatuhan_dokumentasi_pct', pb.kepatuhan_dokumentasi_pct
      )
      order by pb.period_month desc
    ),
    '[]'::jsonb
  )
  into v_bulanan
  from per_bulan pb;

  return jsonb_build_object(
    'rentang_bulan', p_months,
    'dari_bulan',    v_start,
    'sampai_bulan',  v_cur_month,
    'bulanan',       v_bulanan
  );
end;
$$;

-- 6. Grant & Revoke fungsi ----------------------------------------------------
revoke all on function
  public.pilih_audit_acak(date),
  public.simpan_hasil_audit_klinis(uuid, jsonb, text, boolean),
  public.ringkasan_audit_klinis_admin(int)
from public, anon;

grant execute on function
  public.pilih_audit_acak(date),
  public.simpan_hasil_audit_klinis(uuid, jsonb, text, boolean),
  public.ringkasan_audit_klinis_admin(int)
to authenticated;
