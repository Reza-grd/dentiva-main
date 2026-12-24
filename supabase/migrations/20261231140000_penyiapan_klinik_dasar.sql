-- Penyiapan klinik bersama Eira, bagian 1: tempat menyimpan kemajuan dan jejak baris bawaan.
-- Kontrak: docs/penyiapan-klinik.md. Tidak mengubah data klinik yang sudah ada.
--
-- Kedua tabel ada di skema private: tidak terjangkau lewat API. Draf memuat rencana gaji, jadi hanya bisa
-- dibaca lewat penyiapan_klinik_status() oleh manajer klinik itu sendiri.

create schema if not exists private;

create table if not exists private.penyiapan_klinik (
  clinic_id       uuid primary key references public.clinics (id) on delete cascade,
  status          text not null default 'belum' check (status in ('belum', 'berjalan', 'dilewati', 'selesai')),
  layar           text check (char_length(layar) <= 60),
  bagian          jsonb not null default '{}'::jsonb,
  draf            jsonb not null default '{}'::jsonb,
  jadwal          jsonb,                               -- jam buka: jadwal bawaan dokter baru
  gaji            jsonb not null default '{}'::jsonb,  -- aturan bawaan per peran
  ukuran          text,
  pasien_per_hari numeric,
  bobot           numeric,                             -- pembagi biaya bulanan
  templat         text[] not null default '{}',        -- templat bawaan yang pernah dipasang (tidak dipasang ulang setelah dihapus)
  kunci           jsonb not null default '{}'::jsonb,  -- kunci + balasan terakhir per bagian (aman dipanggil dua kali)
  updated_at      timestamptz not null default now()
);

-- Baris yang dibuat penyiapan beserta sidik isinya. Sidik berubah = sudah disentuh klinik, tidak boleh diubah lagi.
create table if not exists private.penyiapan_jejak (
  clinic_id uuid not null references public.clinics (id) on delete cascade,
  tabel     text not null,
  baris_id  uuid not null,
  sidik     text not null,
  primary key (tabel, baris_id)
);
create index if not exists penyiapan_jejak_klinik on private.penyiapan_jejak (clinic_id, tabel);

alter table private.penyiapan_klinik enable row level security;
alter table private.penyiapan_jejak enable row level security;
revoke all on private.penyiapan_klinik, private.penyiapan_jejak from public, anon, authenticated;

create or replace function private.sidik_baris(p_baris jsonb)
returns text language sql immutable set search_path = ''
as $function$ select md5((p_baris - 'updated_at' - 'created_at')::text) $function$;

/* Masih buatan penyiapan dan belum diubah siapa pun? */
create or replace function private.milik_penyiapan(p_clinic uuid, p_tabel text, p_id uuid, p_baris jsonb)
returns boolean language sql stable security definer set search_path = ''
as $function$
  select exists (select 1 from private.penyiapan_jejak j
                  where j.tabel = p_tabel and j.baris_id = p_id and j.clinic_id = p_clinic and j.sidik = private.sidik_baris(p_baris));
$function$;

create or replace function private.catat_jejak(p_clinic uuid, p_tabel text, p_id uuid, p_baris jsonb)
returns void language sql security definer set search_path = ''
as $function$
  insert into private.penyiapan_jejak (clinic_id, tabel, baris_id, sidik) values (p_clinic, p_tabel, p_id, private.sidik_baris(p_baris))
  on conflict (tabel, baris_id) do update set sidik = excluded.sidik;
$function$;

revoke all on function private.sidik_baris(jsonb) from public, anon, authenticated;
revoke all on function private.milik_penyiapan(uuid, text, uuid, jsonb) from public, anon, authenticated;
revoke all on function private.catat_jejak(uuid, text, uuid, jsonb) from public, anon, authenticated;

-- Pembatalan (sesudah migrasi 20261231140100–140400 dibatalkan):
--   drop table private.penyiapan_jejak, private.penyiapan_klinik;
--   drop function private.catat_jejak(uuid, text, uuid, jsonb), private.milik_penyiapan(uuid, text, uuid, jsonb), private.sidik_baris(jsonb);
