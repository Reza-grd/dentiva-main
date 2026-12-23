-- F35 & F42 (uji klinik ramai 24 Des 2026).
-- F35: stok obat berkurang saat obat diserahkan (status "diberikan") atau saat tagihannya lunas, sekali saja.
--      Yang dibandingkan adalah total per kunjungan & obat: seharusnya keluar − yang sudah tercatat keluar,
--      jadi menyimpan ulang resep tidak memotong stok dua kali dan pembatalan mengembalikan stok.
-- F42: setelah opname, jumlah sisa batch tidak boleh lebih besar daripada stok.

-- Kurangi (p_jumlah > 0, kadaluarsa terdekat dulu) atau kembalikan (p_jumlah < 0) sisa batch.
create or replace function private.ubah_sisa_batch(p_clinic uuid, p_material uuid, p_jumlah numeric)
returns void language plpgsql security definer set search_path = ''
as $function$
declare b record; v_sisa numeric := abs(p_jumlah); v_n numeric;
begin
  if p_jumlah > 0 then
    for b in select id, qty_sisa from public.material_batches where clinic_id = p_clinic and material_id = p_material and qty_sisa > 0
              order by tanggal_kadaluarsa nulls last, tanggal_masuk, id for update loop
      exit when v_sisa <= 0;
      v_n := least(b.qty_sisa, v_sisa);
      update public.material_batches set qty_sisa = qty_sisa - v_n where id = b.id;
      v_sisa := v_sisa - v_n;
    end loop;
  elsif p_jumlah < 0 then
    for b in select id, qty_awal - qty_sisa as ruang from public.material_batches where clinic_id = p_clinic and material_id = p_material and qty_sisa < qty_awal
              order by tanggal_kadaluarsa desc nulls first, tanggal_masuk desc, id for update loop
      exit when v_sisa <= 0;
      v_n := least(b.ruang, v_sisa);
      update public.material_batches set qty_sisa = qty_sisa + v_n where id = b.id;
      v_sisa := v_sisa - v_n;
    end loop;
  end if;
end;
$function$;

create or replace function private.sesuaikan_stok_obat(p_visit uuid)
returns void language plpgsql security definer set search_path = ''
as $function$
declare v record; r record; v_beda numeric; v_stok numeric; v_harga numeric; v_lunas boolean;
begin
  select id, clinic_id into v from public.visits where id = p_visit for update;
  if not found then return; end if;
  v_lunas := exists (select 1 from public.payments where visit_id = p_visit and status_pembayaran = 'paid');
  for r in
    select m.material_id, sum(m.seharusnya) - sum(m.sudah) as beda
      from (
        select coalesce(o.master_bahan_id, o.obat_id) as material_id, o.qty::numeric as seharusnya, 0::numeric as sudah
          from public.visit_obat o
         where o.visit_id = p_visit and coalesce(o.master_bahan_id, o.obat_id) is not null and (v_lunas or o.status = 'diberikan')
        union all
        select s.material_id, 0, -s.jumlah from public.stok_movements s
         where s.clinic_id = v.clinic_id and s.referensi_tipe = 'visit_obat' and s.referensi_id = p_visit
      ) m
     group by m.material_id having sum(m.seharusnya) <> sum(m.sudah) order by m.material_id
  loop
    select stok_saat_ini, harga_rata2 into v_stok, v_harga from public.master_bahan
     where id = r.material_id and clinic_id = v.clinic_id for update;
    continue when not found;
    v_beda := r.beda;
    update public.master_bahan set stok_saat_ini = v_stok - v_beda, updated_at = now() where id = r.material_id;
    perform private.ubah_sisa_batch(v.clinic_id, r.material_id, v_beda);
    insert into public.stok_movements (clinic_id, material_id, tipe, jumlah, stok_sebelum, stok_sesudah, referensi_tipe, referensi_id, harga_saat_itu, catatan, created_by)
    values (v.clinic_id, r.material_id, case when v_beda > 0 then 'keluar' else 'masuk' end, -v_beda, v_stok, v_stok - v_beda,
            'visit_obat', p_visit, v_harga,
            case when v_beda < 0 then 'Obat dikembalikan (resep diubah)'
                 when v_stok - v_beda < 0 then 'Obat diserahkan ke pasien. PERINGATAN: stok minus, perlu restock segera'
                 else 'Obat diserahkan ke pasien' end, auth.uid());
  end loop;
end;
$function$;
create index if not exists idx_stok_movements_referensi on public.stok_movements (referensi_tipe, referensi_id);

create or replace function public.trg_stok_obat_resep()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' and new.status is distinct from 'diberikan' then return null; end if;
  if tg_op = 'DELETE' and old.status is distinct from 'diberikan' then return null; end if;
  if tg_op = 'UPDATE' and new.status is not distinct from old.status and new.qty = old.qty
     and coalesce(new.master_bahan_id, new.obat_id) is not distinct from coalesce(old.master_bahan_id, old.obat_id) then return null; end if;
  if tg_op = 'UPDATE' and 'diberikan' not in (coalesce(new.status, ''), coalesce(old.status, '')) then return null; end if;
  perform private.sesuaikan_stok_obat(case when tg_op = 'DELETE' then old.visit_id else new.visit_id end);
  return null;
end;
$function$;
drop trigger if exists zz_stok_obat_resep on public.visit_obat;
create trigger zz_stok_obat_resep after insert or update or delete on public.visit_obat
  for each row execute function public.trg_stok_obat_resep();

-- Hanya saat tagihan BERUBAH menjadi lunas; tagihan lama yang sudah lunas tidak dihitung mundur.
create or replace function public.trg_stok_obat_lunas()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  if new.visit_id is not null and new.status_pembayaran = 'paid' and (tg_op = 'INSERT' or old.status_pembayaran is distinct from 'paid') then
    perform private.sesuaikan_stok_obat(new.visit_id);
  end if;
  return null;
end;
$function$;
drop trigger if exists zz_stok_obat_lunas on public.payments;
create trigger zz_stok_obat_lunas after insert or update of status_pembayaran on public.payments
  for each row execute function public.trg_stok_obat_lunas();

create or replace function public.trg_opname_rapikan_batch()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare v_lebih numeric;
begin
  select coalesce(sum(qty_sisa), 0) - greatest(new.stok_sesudah, 0) into v_lebih
    from public.material_batches where clinic_id = new.clinic_id and material_id = new.material_id;
  if v_lebih > 0 then perform private.ubah_sisa_batch(new.clinic_id, new.material_id, v_lebih); end if;
  return null;
end;
$function$;
drop trigger if exists zz_opname_rapikan_batch on public.stok_movements;
create trigger zz_opname_rapikan_batch after insert on public.stok_movements
  for each row when (new.tipe = 'opname') execute function public.trg_opname_rapikan_batch();

revoke all on function private.ubah_sisa_batch(uuid, uuid, numeric), private.sesuaikan_stok_obat(uuid) from public, anon, authenticated;
revoke all on function public.trg_stok_obat_resep(), public.trg_stok_obat_lunas(), public.trg_opname_rapikan_batch() from public, anon, authenticated;
