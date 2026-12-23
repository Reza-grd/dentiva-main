-- Audit fungsional 23 Des 2026 (U1, U1b, U1c): kartu ringkasan di daftar Pembayaran & Kasir dihitung
-- di klien dari halaman yang sedang tampil, menjumlahkan tagihan batal, dan melewatkan sisa cicilan.
-- Fungsi ini menghitung ringkasan atas SELURUH hasil saringan (bukan per halaman), dengan saringan yang
-- sama persis dengan daftar (status, rentang tanggal_pembayaran, nomor invoice / daftar pasien).
--
-- Definisi (sama dengan report_ar_aging & tutup kasir):
--   jumlah        : banyaknya tagihan yang cocok dengan saringan (semua status, sama dengan daftar).
--   dibatalkan    : banyaknya tagihan berstatus cancelled di antaranya.
--   tagihan_aktif : jumlah total_bayar tagihan yang TIDAK dibatalkan.
--   diterima      : uang bersih yang diterima = jumlah payment_receipts (sudah tanpa kembalian;
--                   pembatalan tercatat sebagai koreksi negatif sehingga tagihan batal bernilai 0).
--   piutang       : sisa tagihan pending/partial = total_bayar - penerimaan (tidak kurang dari 0).

create or replace function public.ringkasan_pembayaran(
  p_status      text        default null,
  p_dari        timestamptz default null,
  p_sampai      timestamptz default null,
  p_invoice     text        default null,
  p_patient_ids uuid[]      default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  cid    uuid := public.get_user_clinic_id();
  v_role text := public.get_user_role();
  v_cari boolean := nullif(btrim(coalesce(p_invoice, '')), '') is not null or p_patient_ids is not null;
  hasil  jsonb;
begin
  if cid is null or v_role not in ('admin', 'resepsionis') then
    raise exception 'Hanya admin atau resepsionis yang dapat melihat ringkasan pembayaran' using errcode = '42501';
  end if;

  with f as (
    select
      coalesce(p.status_pembayaran, 'pending')::text as st,
      coalesce(p.total_bayar, 0)::numeric(14,2)       as total,
      coalesce((select sum(pr.amount_idr) from public.payment_receipts pr
                where pr.payment_id = p.id and pr.clinic_id = cid), 0)::numeric(14,2) as masuk
    from public.payments p
    where p.clinic_id = cid
      and (p_status is null or p.status_pembayaran = p_status)
      and (p_dari is null or p.tanggal_pembayaran >= p_dari)
      and (p_sampai is null or p.tanggal_pembayaran < p_sampai)
      and (
        not v_cari
        or (nullif(btrim(coalesce(p_invoice, '')), '') is not null
            and p.invoice_number ilike '%' || btrim(p_invoice) || '%')
        or (p_patient_ids is not null and p.patient_id = any (p_patient_ids))
      )
  )
  select jsonb_build_object(
    'jumlah',        count(*),
    'dibatalkan',    count(*) filter (where st = 'cancelled'),
    'tagihan_aktif', coalesce(sum(total) filter (where st <> 'cancelled'), 0),
    'diterima',      coalesce(sum(masuk), 0),
    'piutang',       coalesce(sum(greatest(total - masuk, 0)) filter (where st in ('pending', 'partial')), 0)
  )
  into hasil
  from f;

  return hasil;
end;
$$;

revoke all on function public.ringkasan_pembayaran(text, timestamptz, timestamptz, text, uuid[]) from public, anon;
grant execute on function public.ringkasan_pembayaran(text, timestamptz, timestamptz, text, uuid[]) to authenticated;
