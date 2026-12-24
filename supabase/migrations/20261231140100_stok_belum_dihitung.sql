-- Bahan yang stoknya belum pernah dihitung: ditandai, bukan dianggap 0 atau menipis.
-- Tanda hanya dipasang oleh penyiapan klinik; bahan yang sudah ada tetap false. Tanda hilang setelah opname atau stok masuk pertama.
-- Pemakaian oleh tindakan dan resep tidak diubah: tetap tercatat di kartu stok walau stoknya belum dihitung.

alter table public.master_bahan add column if not exists stok_belum_dihitung boolean not null default false;
comment on column public.master_bahan.stok_belum_dihitung is 'true = jumlah belum pernah dihitung klinik; stok_saat_ini belum bermakna';

create or replace function private.stok_sudah_dihitung()
returns trigger language plpgsql security definer set search_path = ''
as $function$
begin
  update public.master_bahan set stok_belum_dihitung = false
   where id = new.material_id and clinic_id = new.clinic_id and stok_belum_dihitung;
  return null;
end;
$function$;
revoke all on function private.stok_sudah_dihitung() from public, anon, authenticated;
drop trigger if exists zz_stok_sudah_dihitung on public.stok_opname;
create trigger zz_stok_sudah_dihitung after insert on public.stok_opname
  for each row execute function private.stok_sudah_dihitung();

-- Ubahan kecil pada fungsi yang ada. Migrasi berhenti bila isi fungsi di server berbeda dari yang diharapkan.
do $tambal$
declare r record; v_def text;
begin
  for r in select * from (values
    -- Stok masuk pertama: mulai dari 0, bukan dari minus akibat pemakaian sebelum dihitung.
    (1, 'public.trg_purchase_update_stok()',
     '  v_harga_baru_rata2 NUMERIC;',
     '  v_harga_baru_rata2 NUMERIC;' || chr(10) || '  v_belum BOOLEAN;'),
    (2, 'public.trg_purchase_update_stok()',
     'SELECT stok_saat_ini, harga_rata2 INTO v_stok_sebelum, v_harga_lama',
     'SELECT stok_saat_ini, harga_rata2, stok_belum_dihitung INTO v_stok_sebelum, v_harga_lama, v_belum'),
    (3, 'public.trg_purchase_update_stok()',
     '  v_stok_sesudah := v_stok_sebelum + NEW.jumlah_dasar;',
     $baru$  IF v_belum AND v_stok_sebelum <> 0 THEN
    INSERT INTO public.stok_movements (clinic_id, material_id, tipe, jumlah, stok_sebelum, stok_sesudah, referensi_tipe, referensi_id, catatan)
    VALUES (NEW.clinic_id, NEW.material_id, 'penyesuaian', -v_stok_sebelum, v_stok_sebelum, 0, 'purchase', NEW.id,
            'Stok belum pernah dihitung: dimulai dari 0 sebelum stok masuk pertama');
    v_stok_sebelum := 0;
  END IF;
  -- Harga beli yang belum diisi di penyiapan bukan harga Rp 0, jadi tidak ikut dirata-ratakan.
  IF v_harga_lama = 0 AND v_stok_sebelum > 0
     AND EXISTS (SELECT 1 FROM private.penyiapan_jejak WHERE tabel = 'master_bahan' AND baris_id = NEW.material_id) THEN
    v_harga_lama := NEW.total_harga / NEW.jumlah_dasar;
  END IF;

  v_stok_sesudah := v_stok_sebelum + NEW.jumlah_dasar;$baru$),
    (4, 'public.trg_purchase_update_stok()',
     'SET stok_saat_ini = v_stok_sesudah, harga_rata2 = v_harga_baru_rata2, updated_at = NOW()',
     'SET stok_saat_ini = v_stok_sesudah, harga_rata2 = v_harga_baru_rata2, stok_belum_dihitung = false, updated_at = NOW()'),

    -- Eira: peringatan, saran pesan, dan ringkasan gudang tidak menghitung bahan yang belum dihitung.
    (5, 'public.ai_stock_alerts()',
     'stok_minimum is not null and stok_saat_ini <= stok_minimum), ''[]''),',
     'stok_minimum is not null and stok_saat_ini <= stok_minimum and not stok_belum_dihitung), ''[]''),' || chr(10)
     || '    ''belum_dihitung'', (select count(*) from public.master_bahan where clinic_id = v_clinic and coalesce(is_active, true) and stok_belum_dihitung),'),
    (6, 'public.ai_saran_pemesanan(integer, integer)',
     'where b.clinic_id = v_clinic and b.is_active',
     'where b.clinic_id = v_clinic and b.is_active and not b.stok_belum_dihitung'),
    (7, 'public.ai_ringkasan_gudang()',
     'is_active and stok_saat_ini <= 0),',
     'is_active and stok_saat_ini <= 0 and not stok_belum_dihitung),' || chr(10)
     || '    ''belum_dihitung'', (select count(*) from public.master_bahan where clinic_id = v_clinic and is_active and stok_belum_dihitung),'),
    (8, 'public.ai_cari_bahan(text, boolean, integer)',
     '''stok'', stok_saat_ini,',
     '''stok'', case when not stok_belum_dihitung then stok_saat_ini end,'),
    (9, 'public.ai_cari_bahan(text, boolean, integer)',
     '''nilai_stok'', round(stok_saat_ini * harga_rata2),',
     '''nilai_stok'', case when not stok_belum_dihitung then round(stok_saat_ini * harga_rata2) end,'),
    (10, 'public.ai_cari_bahan(text, boolean, integer)',
     '''status'', case when stok_saat_ini <= 0',
     '''status'', case when stok_belum_dihitung then ''belum dihitung'' when stok_saat_ini <= 0'),
    (11, 'public.ai_kartu_stok(text, integer)',
     '''stok'', b.stok_saat_ini,',
     '''stok'', case when not b.stok_belum_dihitung then b.stok_saat_ini end, ''belum_dihitung'', b.stok_belum_dihitung,'),
    (12, 'public.ai_agent_bahan(uuid, text)',
     '''stok'', stok_saat_ini)',
     '''stok'', case when not stok_belum_dihitung then stok_saat_ini end)'),
    (13, 'public.ai_agent_p_stok_masuk(uuid, jsonb)',
     'format(''Stok: %s → %s %s'', public.ai_agent_q(b.stok_saat_ini), public.ai_agent_q(b.stok_saat_ini + jd), b.satuan_dasar)',
     'format(''Stok: %s → %s %s'', case when b.stok_belum_dihitung then ''belum dihitung'' else public.ai_agent_q(b.stok_saat_ini) end,'
     || ' public.ai_agent_q(case when b.stok_belum_dihitung then jd else b.stok_saat_ini + jd end), b.satuan_dasar)'),
    (14, 'public.ai_agent_p_batch_buang(uuid, jsonb)',
     '  if jml > b.stok_saat_ini then',
     '  if b.stok_belum_dihitung then perform public.ai_agent_fail(format(''Stok "%s" belum dihitung. Lakukan stok opname dulu.'', b.nama_bahan)); end if;'
     || chr(10) || '  if jml > b.stok_saat_ini then'),

    -- Opname lewat Eira: hitungan pertama sah walau hasilnya sama dengan angka sistem (mis. memang 0).
    (15, 'public.ai_agent_p_stok_opname(uuid, jsonb)', '  if sel = 0 then', '  if sel = 0 and not b.stok_belum_dihitung then'),
    (16, 'public.ai_agent_p_stok_opname(uuid, jsonb)',
$lama$  rinc := rinc || to_jsonb(format('Stok sistem: %s → fisik: %s %s (selisih %s%s)', public.ai_agent_q(b.stok_saat_ini), public.ai_agent_q(fisik), b.satuan_dasar, case when sel > 0 then '+' else '' end, public.ai_agent_q(sel)));
  rinc := rinc || to_jsonb(format('Perkiraan nilai selisih: %s (harga rata-rata %s)', public.ai_agent_rp(sel * b.harga_rata2), public.ai_agent_rp(b.harga_rata2)));$lama$,
$baru$  if b.stok_belum_dihitung then
    rinc := rinc || to_jsonb(format('Stok sistem: belum dihitung → fisik: %s %s', public.ai_agent_q(fisik), b.satuan_dasar));
  else
    rinc := rinc || to_jsonb(format('Stok sistem: %s → fisik: %s %s (selisih %s%s)', public.ai_agent_q(b.stok_saat_ini), public.ai_agent_q(fisik), b.satuan_dasar, case when sel > 0 then '+' else '' end, public.ai_agent_q(sel)));
    rinc := rinc || to_jsonb(format('Perkiraan nilai selisih: %s (harga rata-rata %s)', public.ai_agent_rp(sel * b.harga_rata2), public.ai_agent_rp(b.harga_rata2)));
  end if;$baru$),
    (17, 'public.ai_agent_x_stok_opname(uuid, uuid, jsonb)', '  if sel = 0 then', '  if sel = 0 and not b.stok_belum_dihitung then'),
    (18, 'public.ai_agent_x_stok_opname(uuid, uuid, jsonb)',
     'jsonb_build_object(''stok'', b.stok_saat_ini), ''bisa_batal'', true)',
     'jsonb_build_object(''stok'', b.stok_saat_ini, ''belum_dihitung'', b.stok_belum_dihitung), ''bisa_batal'', true)'),
    (19, 'public.ai_agent_u_stok_opname(uuid, uuid, public.ai_actions)',
     'set stok_saat_ini = (r.before ->> ''stok'')::numeric, updated_at = now()',
     'set stok_saat_ini = (r.before ->> ''stok'')::numeric, stok_belum_dihitung = coalesce((r.before ->> ''belum_dihitung'')::boolean, false), updated_at = now()')
  ) as t (urut, fungsi, lama, baru) order by urut
  loop
    v_def := replace(pg_get_functiondef(r.fungsi::regprocedure), chr(13), '');
    continue when position(r.baru in v_def) > 0;
    if position(r.lama in v_def) = 0 then raise exception 'Fungsi % berbeda dari yang diharapkan (langkah %)', r.fungsi, r.urut; end if;
    execute replace(v_def, r.lama, r.baru);
  end loop;
end
$tambal$;

-- Pembatalan: jalankan blok di atas dengan `lama` dan `baru` ditukar (urut dari 19 ke 1), lalu
--   drop trigger zz_stok_sudah_dihitung on public.stok_opname; drop function private.stok_sudah_dihitung();
--   alter table public.master_bahan drop column stok_belum_dihitung;
