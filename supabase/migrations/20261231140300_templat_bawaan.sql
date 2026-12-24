-- Templat SOAP dan edukasi bawaan untuk klinik yang memakai penyiapan.
-- - Ditandai `bawaan_perlu_ditinjau` sampai disunting atau ditandai sudah ditinjau oleh dokter/manajer.
-- - Isi SOAP hanya kerangka dengan titik-titik yang dilengkapi dokter. Diagnosa selalu kosong.
-- - Edukasi umum, tanpa nama atau dosis obat. Yang belum ditinjau tidak pernah dikirim lewat WhatsApp
--   (send-visit-notifications versi baru harus terpasang LEBIH DULU).
-- - Migrasi ini tidak memasang templat ke klinik mana pun dan tidak mengubah setelan WhatsApp.

alter table public.soap_templates add column if not exists bawaan_perlu_ditinjau boolean not null default false;
alter table public.treatment_education_templates add column if not exists bawaan_perlu_ditinjau boolean not null default false;

-- Nama templat edukasi dulu unik untuk SEMUA klinik, sehingga klinik kedua tidak bisa memakai nama yang sama.
alter table public.treatment_education_templates drop constraint if exists treatment_education_templates_treatment_type_key;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'treatment_education_templates_klinik_nama_key') then
    alter table public.treatment_education_templates
      add constraint treatment_education_templates_klinik_nama_key unique (clinic_id, treatment_type);
  end if;
end $$;

/* Isi templat berubah = sudah diperiksa orang. Berlaku juga untuk aplikasi versi lama. */
create or replace function private.templat_sudah_ditinjau()
returns trigger language plpgsql set search_path = ''
as $function$
declare v_abaikan text[] := array['bawaan_perlu_ditinjau', 'updated_at', 'last_updated_at', 'last_updated_by'];
begin
  if not old.bawaan_perlu_ditinjau or (to_jsonb(new) - v_abaikan) is distinct from (to_jsonb(old) - v_abaikan) then
    new.bawaan_perlu_ditinjau := false;
  end if;
  return new;
end;
$function$;
revoke all on function private.templat_sudah_ditinjau() from public, anon, authenticated;
drop trigger if exists templat_sudah_ditinjau on public.soap_templates;
create trigger templat_sudah_ditinjau before update on public.soap_templates
  for each row execute function private.templat_sudah_ditinjau();
drop trigger if exists templat_sudah_ditinjau on public.treatment_education_templates;
create trigger templat_sudah_ditinjau before update on public.treatment_education_templates
  for each row execute function private.templat_sudah_ditinjau();

/* Dokter atau manajer menyatakan templat bawaan sudah diperiksa tanpa mengubah isinya. */
create or replace function public.templat_tandai_ditinjau(p_jenis text, p_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $function$
declare v_clinic uuid := public.get_user_clinic_id();
begin
  if v_clinic is null or coalesce(public.get_user_role(), '') not in ('admin', 'dokter') then
    raise exception 'Templat hanya bisa ditinjau dokter atau manajer.';
  end if;
  if p_jenis = 'soap' then
    update public.soap_templates set bawaan_perlu_ditinjau = false, updated_at = now() where id = p_id and clinic_id = v_clinic;
  elsif p_jenis = 'edukasi' then
    update public.treatment_education_templates set bawaan_perlu_ditinjau = false, last_updated_by = auth.uid(), last_updated_at = now()
     where id = p_id and clinic_id = v_clinic;
  else
    raise exception 'Jenis templat tidak dikenal.';
  end if;
  if not found then raise exception 'Templat tidak ditemukan.'; end if;
  return true;
end;
$function$;
revoke all on function public.templat_tandai_ditinjau(text, uuid) from public, anon;
grant execute on function public.templat_tandai_ditinjau(text, uuid) to authenticated;

/* Isi templat bawaan. `pola` = nama tindakan yang membuat templat ini dipasang. */
create or replace function private.templat_bawaan()
returns jsonb language sql immutable set search_path = ''
as $function$ select $templat$[
  {
    "nama": "Pemeriksaan dan Konsultasi", "pola": "pemeriksaan|konsultasi", "kata_kunci": ["pemeriksaan", "konsultasi"],
    "keluhan": "Keluhan utama: …\nSejak: …\nNyeri (ya/tidak, pemicu, skala): …\nRiwayat penyakit, obat rutin, dan alergi: …",
    "pemeriksaan": "Ekstraoral: …\nIntraoral (jaringan lunak dan gusi): …\nGigi yang diperiksa dan temuannya: …\nPemeriksaan penunjang (bila ada): …",
    "terapi": "Penjelasan kepada pasien: …\nRencana perawatan: …\nKontrol: …",
    "edukasi": "• Sikat gigi dua kali sehari dengan pasta gigi berfluoride: sesudah sarapan dan sebelum tidur.\n• Bersihkan sela gigi setiap hari.\n• Kurangi makanan dan minuman manis di antara waktu makan.\n• Lanjutkan perawatan sesuai rencana yang dijelaskan dokter.\n• Hubungi klinik bila muncul nyeri, bengkak, atau keluhan baru."
  },
  {
    "nama": "Scaling (Pembersihan Karang Gigi)", "pola": "scaling|karang gigi", "kata_kunci": ["scaling", "karang gigi"],
    "keluhan": "Keluhan utama: …\nGusi berdarah (ya/tidak, sejak kapan): …\nTerakhir membersihkan karang gigi: …\nRiwayat penyakit, obat rutin, dan alergi: …",
    "pemeriksaan": "Karang gigi (lokasi dan banyaknya): …\nKondisi gusi: …\nPoket atau gigi goyang (bila ada): …",
    "terapi": "Area yang dibersihkan: …\nKondisi setelah tindakan: …\nKontrol: …",
    "edukasi": "• Gigi bisa terasa ngilu dan gusi sedikit berdarah selama beberapa hari. Ini umumnya berkurang sendiri.\n• Hindari makanan atau minuman yang sangat panas, sangat dingin, atau berwarna kuat pada hari pertama.\n• Tetap sikat gigi dengan lembut, termasuk di batas gusi.\n• Hubungi klinik bila perdarahan tidak berhenti, gusi bengkak, atau ngilu bertambah berat."
  },
  {
    "nama": "Penambalan Gigi", "pola": "tambal|restorasi", "kata_kunci": ["tambal", "restorasi"],
    "keluhan": "Keluhan utama: …\nNgilu atau nyeri (pemicu, lama): …\nRiwayat perawatan gigi ini: …\nRiwayat penyakit dan alergi: …",
    "pemeriksaan": "Gigi: …\nLetak dan kedalaman lubang: …\nTes vitalitas: …\nPerkusi/palpasi: …",
    "terapi": "Gigi dan permukaan yang ditambal: …\nBahan yang dipakai: …\nAnestesi (bila ada): …\nPemeriksaan gigitan: …\nKontrol: …",
    "edukasi": "• Bila dibius, jangan makan sampai rasa kebas hilang supaya bibir dan lidah tidak tergigit.\n• Hindari menggigit makanan keras atau lengket dengan gigi yang ditambal pada hari pertama.\n• Ngilu ringan bisa terasa beberapa hari.\n• Hubungi klinik bila gigitan terasa mengganjal, tambalan lepas, atau nyeri bertambah."
  },
  {
    "nama": "Pencabutan Gigi", "pola": "cabut|ekstraksi", "kata_kunci": ["cabut", "ekstraksi"],
    "keluhan": "Keluhan utama: …\nNyeri atau bengkak (sejak kapan): …\nRiwayat penyakit, obat rutin (termasuk pengencer darah), dan alergi: …\nPengalaman cabut gigi sebelumnya: …",
    "pemeriksaan": "Gigi: …\nKondisi mahkota dan akar: …\nGoyang (derajat): …\nJaringan sekitar: …\nTekanan darah: …\nRontgen (bila ada): …",
    "terapi": "Persetujuan tindakan: …\nAnestesi (jenis dan jumlah): …\nJalannya pencabutan: …\nPerdarahan setelah tindakan: …\nInstruksi kepada pasien: …\nKontrol: …",
    "edukasi": "• Gigit kasa sesuai lama waktu yang diminta dokter, lalu buang perlahan.\n• Pada hari pertama, jangan berkumur kuat, jangan sering meludah, jangan minum dengan sedotan, dan jangan merokok.\n• Pilih makanan lunak yang tidak panas, dan kunyah di sisi lain.\n• Tetap sikat gigi, hati-hati di sekitar bekas pencabutan.\n• Segera hubungi klinik bila perdarahan tidak berhenti, nyeri atau bengkak bertambah, atau demam."
  },
  {
    "nama": "Perawatan Saluran Akar", "pola": "saluran akar|psa|endodon|pulpotomi|pulpektomi", "kata_kunci": ["saluran akar", "endodon", "pulpotomi", "pulpektomi"],
    "keluhan": "Keluhan utama: …\nNyeri (spontan/dipicu, lama, malam hari): …\nRiwayat perawatan gigi ini: …\nRiwayat penyakit dan alergi: …",
    "pemeriksaan": "Gigi: …\nTes vitalitas: …\nPerkusi/palpasi: …\nBengkak atau fistula: …\nRontgen: …",
    "terapi": "Kunjungan ke: …\nAnestesi (bila ada): …\nYang dikerjakan (pembukaan, panjang kerja, irigasi, obat saluran akar, pengisian): …\nTambalan sementara/tetap: …\nRencana kunjungan berikutnya: …",
    "edukasi": "• Gigi bisa terasa tidak nyaman saat dipakai menggigit selama beberapa hari.\n• Jangan mengunyah makanan keras dengan gigi yang dirawat sampai perawatan selesai.\n• Datang sesuai jadwal. Perawatan yang terhenti di tengah jalan bisa membuat gigi bermasalah lagi.\n• Hubungi klinik bila tambalan sementara lepas, gigi bengkak, nyeri bertambah, atau demam."
  },
  {
    "nama": "Bedah Mulut", "pola": "odontektomi|impaksi|sisa akar|alveolo|eksisi|insisi|abses|bedah|operkul", "kata_kunci": ["odontektomi", "impaksi", "alveolo", "eksisi", "insisi", "abses", "operkul"],
    "keluhan": "Keluhan utama: …\nNyeri, bengkak, atau sulit membuka mulut (sejak kapan): …\nRiwayat penyakit, obat rutin (termasuk pengencer darah), dan alergi: …",
    "pemeriksaan": "Area: …\nEkstraoral (bengkak, demam): …\nIntraoral: …\nTekanan darah: …\nRontgen: …",
    "terapi": "Persetujuan tindakan: …\nAnestesi (jenis dan jumlah): …\nJalannya tindakan: …\nJahitan: …\nPerdarahan setelah tindakan: …\nInstruksi kepada pasien: …\nKontrol dan lepas jahitan: …",
    "edukasi": "• Gigit kasa sesuai arahan dokter dan istirahat pada hari pertama.\n• Kompres dingin dari luar pipi secara berselang pada hari pertama untuk membantu mengurangi bengkak.\n• Jangan berkumur kuat, jangan minum dengan sedotan, dan jangan merokok.\n• Pilih makanan lunak yang tidak panas.\n• Datang untuk kontrol dan lepas jahitan sesuai jadwal.\n• Segera hubungi klinik bila perdarahan tidak berhenti, bengkak atau nyeri bertambah, demam, atau sulit menelan. Bila sulit bernapas, langsung ke IGD terdekat."
  },
  {
    "nama": "Gigi Tiruan Lepasan", "pola": "gigi tiruan|denture|protesa", "kata_kunci": ["gigi tiruan", "denture", "protesa"],
    "keluhan": "Keluhan utama: …\nGigi yang hilang dan sejak kapan: …\nPengalaman memakai gigi tiruan: …\nRiwayat penyakit dan alergi: …",
    "pemeriksaan": "Area tanpa gigi: …\nKondisi gigi penyangga dan gusi: …\nGigitan: …",
    "terapi": "Tahap (cetak, coba, pasang, penyesuaian): …\nJenis dan bahan: …\nWarna gigi: …\nKontrol: …",
    "edukasi": "• Rasa mengganjal dan air liur lebih banyak umum terjadi pada hari-hari pertama.\n• Mulai dengan makanan lunak dan potongan kecil.\n• Lepas gigi tiruan sebelum tidur, sikat bersih, lalu rendam dalam air biasa.\n• Jangan membentuk atau mengikir gigi tiruan sendiri.\n• Hubungi klinik bila gusi luka, gigi tiruan longgar, atau patah."
  },
  {
    "nama": "Mahkota, Jembatan, dan Veneer", "pola": "mahkota|crown|jembatan|bridge|veneer|inlay|onlay", "kata_kunci": ["mahkota", "crown", "jembatan", "bridge", "veneer", "inlay", "onlay"],
    "keluhan": "Keluhan utama: …\nHarapan pasien: …\nRiwayat perawatan gigi ini: …\nRiwayat penyakit dan alergi: …",
    "pemeriksaan": "Gigi: …\nKondisi gigi dan gusi: …\nGigitan: …\nRontgen (bila ada): …",
    "terapi": "Tahap (preparasi, cetak, pasang sementara, pasang tetap): …\nBahan dan warna: …\nSemen yang dipakai: …\nPemeriksaan gigitan: …\nKontrol: …",
    "edukasi": "• Hindari makanan keras dan lengket dengan gigi yang baru dipasang pada hari pertama.\n• Jangan memakai gigi untuk membuka kemasan atau menggigit benda keras.\n• Sikat batas gusi dan bersihkan sela gigi setiap hari.\n• Hubungi klinik bila terasa mengganjal, longgar, lepas, atau nyeri."
  },
  {
    "nama": "Behel (Kawat Gigi)", "pola": "ortodon|behel|kawat gigi|bracket|aligner|retainer", "kata_kunci": ["ortodon", "behel", "kawat gigi", "bracket", "retainer"],
    "keluhan": "Keluhan utama: …\nKeluhan sejak kontrol terakhir (bracket lepas, kawat menusuk, sariawan): …\nRiwayat penyakit dan alergi: …",
    "pemeriksaan": "Kebersihan mulut: …\nKondisi bracket dan kawat: …\nPerkembangan susunan gigi: …",
    "terapi": "Yang dikerjakan (pasang, ganti kawat, ganti karet, lepas): …\nUkuran kawat dan karet: …\nPesan kepada pasien: …\nKontrol berikutnya: …",
    "edukasi": "• Gigi bisa terasa ngilu beberapa hari setelah behel dipasang atau dikencangkan. Pilih makanan lunak dulu.\n• Hindari makanan keras dan lengket supaya bracket tidak lepas.\n• Sikat gigi setiap habis makan, termasuk di sekitar bracket.\n• Datang kontrol sesuai jadwal.\n• Hubungi klinik bila bracket lepas, kawat menusuk, atau ada luka yang tidak membaik."
  },
  {
    "nama": "Implan Gigi", "pola": "implan", "kata_kunci": ["implan"],
    "keluhan": "Keluhan utama: …\nGigi yang hilang dan sejak kapan: …\nRiwayat penyakit, obat rutin, alergi, dan merokok: …",
    "pemeriksaan": "Area: …\nKondisi gusi dan tulang: …\nGigitan: …\nRontgen/CBCT: …",
    "terapi": "Tahap: …\nPersetujuan tindakan: …\nAnestesi (jenis dan jumlah): …\nJenis dan ukuran implan: …\nJahitan: …\nKontrol: …",
    "edukasi": "• Istirahat pada hari pertama dan jangan menyentuh area implan dengan lidah atau jari.\n• Pilih makanan lunak yang tidak panas dan kunyah di sisi lain.\n• Jangan merokok, karena dapat mengganggu penyembuhan.\n• Jaga kebersihan mulut sesuai arahan dokter dan datang kontrol sesuai jadwal.\n• Segera hubungi klinik bila perdarahan tidak berhenti, bengkak atau nyeri bertambah, demam, atau implan terasa goyang."
  },
  {
    "nama": "Fluor dan Pelapis Gigi", "pola": "sealant|fluor", "kata_kunci": ["sealant", "fluor"],
    "keluhan": "Alasan datang: …\nKebiasaan makan manis dan menyikat gigi: …\nRiwayat penyakit dan alergi: …",
    "pemeriksaan": "Gigi yang akan dirawat: …\nKondisi permukaan gigi: …\nKebersihan mulut: …",
    "terapi": "Gigi yang dirawat: …\nBahan yang dipakai: …\nPesan kepada pasien atau orang tua: …\nKontrol: …",
    "edukasi": "• Ikuti arahan dokter tentang kapan boleh makan dan minum lagi.\n• Hindari makanan keras dan lengket pada hari pertama.\n• Tetap sikat gigi dua kali sehari. Anak kecil perlu dibantu orang tua.\n• Kontrol berkala untuk memeriksa apakah lapisannya masih utuh.\n• Hubungi klinik bila ada keluhan setelah perawatan."
  },
  {
    "nama": "Pemutihan Gigi", "pola": "bleaching|pemutihan", "kata_kunci": ["bleaching", "pemutihan"],
    "keluhan": "Keluhan utama: …\nHarapan pasien: …\nGigi sensitif (ya/tidak): …\nRiwayat penyakit dan alergi: …",
    "pemeriksaan": "Warna gigi awal: …\nLubang, tambalan, atau retak: …\nKondisi gusi: …",
    "terapi": "Bahan dan lama pemakaian: …\nPelindung gusi: …\nWarna gigi setelah tindakan: …\nKontrol: …",
    "edukasi": "• Gigi bisa terasa ngilu sementara setelah pemutihan.\n• Hindari kopi, teh, rokok, dan makanan berwarna kuat selama beberapa hari sesuai arahan dokter.\n• Hindari makanan atau minuman yang sangat panas atau sangat dingin bila ngilu.\n• Hubungi klinik bila ngilu tidak berkurang atau gusi terasa perih."
  },
  {
    "nama": "Kuretase Gusi", "pola": "kuretase|root planing|gingivek|gingivopl|periodon", "kata_kunci": ["kuretase", "root planing", "gingivek", "periodon"],
    "keluhan": "Keluhan utama: …\nGusi berdarah, bengkak, atau gigi goyang: …\nRiwayat penyakit, obat rutin, alergi, dan merokok: …",
    "pemeriksaan": "Regio: …\nKedalaman poket: …\nPerdarahan saat diperiksa: …\nGigi goyang: …\nRontgen (bila ada): …",
    "terapi": "Regio yang dikerjakan: …\nAnestesi (bila ada): …\nYang dikerjakan: …\nKondisi setelah tindakan: …\nKontrol: …",
    "edukasi": "• Gusi bisa terasa perih dan sedikit berdarah selama beberapa hari.\n• Pilih makanan lunak yang tidak pedas dan tidak panas.\n• Jangan merokok selama masa penyembuhan.\n• Bersihkan gigi dengan lembut sesuai arahan dokter.\n• Hubungi klinik bila perdarahan tidak berhenti, bengkak, atau nyeri bertambah."
  }
]$templat$::jsonb $function$;
revoke all on function private.templat_bawaan() from public, anon, authenticated;

/* Pasang templat yang cocok dengan tindakan klinik. Jenis yang sudah punya templat buatan klinik dilewati seluruhnya.
   Templat yang pernah dipasang lalu dihapus klinik tidak dipasang lagi. Dipanggil dari penyiapan (baris klinik sudah terkunci). */
create or replace function private.isi_templat_bawaan(p_clinic uuid)
returns integer language plpgsql security definer set search_path = ''
as $function$
declare v jsonb; v_pernah text[]; v_n integer := 0; v_soap boolean; v_edu boolean;
begin
  select templat into v_pernah from private.penyiapan_klinik where clinic_id = p_clinic;
  if not found then return 0; end if;
  v_soap := exists (select 1 from public.soap_templates s where s.clinic_id = p_clinic and s.treatment_type <> all (v_pernah));
  v_edu := exists (select 1 from public.treatment_education_templates s where s.clinic_id = p_clinic and s.treatment_type <> all (v_pernah));
  for v in select e from jsonb_array_elements(private.templat_bawaan()) e loop
    continue when (v ->> 'nama') = any (v_pernah);
    continue when not exists (select 1 from public.treatments t where t.clinic_id = p_clinic and coalesce(t.is_active, true) and lower(t.nama_treatment) ~ (v ->> 'pola'));
    if not v_soap then
      insert into public.soap_templates (clinic_id, treatment_type, keluhan, pemeriksaan_fisik, diagnosa, terapi, bawaan_perlu_ditinjau)
      values (p_clinic, v ->> 'nama', v ->> 'keluhan', v ->> 'pemeriksaan', '', v ->> 'terapi', true);
      v_n := v_n + 1;
    end if;
    if not v_edu then
      insert into public.treatment_education_templates (clinic_id, treatment_type, education_text, medication_instructions, keywords, bawaan_perlu_ditinjau)
      values (p_clinic, v ->> 'nama', v ->> 'edukasi', '', array(select jsonb_array_elements_text(v -> 'kata_kunci')), true)
      on conflict (clinic_id, treatment_type) do nothing;
      v_n := v_n + 1;
    end if;
    update private.penyiapan_klinik set templat = templat || (v ->> 'nama') where clinic_id = p_clinic;
  end loop;
  return v_n;
end;
$function$;
revoke all on function private.isi_templat_bawaan(uuid) from public, anon, authenticated;

-- Pembatalan (hapus dulu templat yang belum ditinjau bila tidak diinginkan):
--   delete from public.soap_templates where bawaan_perlu_ditinjau; delete from public.treatment_education_templates where bawaan_perlu_ditinjau;
--   drop function private.isi_templat_bawaan(uuid), private.templat_bawaan(), public.templat_tandai_ditinjau(text, uuid);
--   drop trigger templat_sudah_ditinjau on public.soap_templates; drop trigger templat_sudah_ditinjau on public.treatment_education_templates;
--   drop function private.templat_sudah_ditinjau();
--   alter table public.soap_templates drop column bawaan_perlu_ditinjau; alter table public.treatment_education_templates drop column bawaan_perlu_ditinjau;
--   (batas unik per klinik boleh dibiarkan)
