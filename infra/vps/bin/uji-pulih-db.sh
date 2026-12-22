#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  Gladi pemulihan basis data dari backup harian (asesmen SATUSEHAT #23, docs/backup-dr.md §4).
#
#  Dijalankan di server (akun dentiva) SETELAH pemilik membuka backup di laptopnya
#  (kunci age hanya di laptop) lalu mengunggah isi folder dentiva-<waktu>/ ke ~/dr-uji:
#      lengkap.dump  hitungan.tsv  sidik-acl.tsv
#  Skrip ini:
#    1. menyalakan PostgreSQL bersih (image sama dengan supabase-db) TANPA jaringan, data di tmpfs;
#    2. memulihkan lengkap.dump;
#    3. mencocokkan jumlah tabel & baris (kueri sama dengan backup-harian.sh), sidik hak akses,
#       kebijakan RLS, dan membuka semua nilai terenkripsi (tanpa menampilkan isinya);
#    4. menghapus kontainer dan seluruh berkas uji (shred).
#  Catatan: jangan taruh berkas di /dev/shm — systemd menghapus /dev/shm milik akun saat sesi SSH
#  terakhir ditutup (RemoveIPC). Jalankan dalam satu sesi: bash uji-pulih-db.sh
# ─────────────────────────────────────────────────────────────────────────────
set -Eeuo pipefail
D="${1:-$HOME/dr-uji}"; BIN="$(cd "$(dirname "$0")" && pwd)"
IMG=$(docker inspect supabase-db --format '{{.Config.Image}}')
for f in lengkap.dump hitungan.tsv sidik-acl.tsv; do [ -s "$D/$f" ] || { echo "✗ $D/$f tidak ada"; exit 1; }; done
cp "$BIN/acl-sidik.sql" "$D/"; chmod 700 "$D"; chmod 644 "$D"/*
bersih() { docker rm -f dr-uji > /dev/null 2>&1 || true; shred -u "$D"/* 2> /dev/null || true; rmdir "$D" 2> /dev/null || true; }
trap bersih EXIT
cat > "$D/peran.sql" <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'supabase_realtime_admin') then create role supabase_realtime_admin nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_functions_admin') then create role supabase_functions_admin nologin noinherit createrole; end if;
end $$;
SQL
cat > "$D/verifikasi.sql" <<'SQL'
create temp table h_asal(s text, t text, n bigint);
\copy h_asal from '/dr/hitungan.tsv'
create temp table h_pulih as
select table_schema s, table_name t,
       (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text::bigint n
from information_schema.tables
where table_type = 'BASE TABLE'
  and (table_schema in ('public','private','platform','backup_20260929','supabase_migrations')
       or (table_schema, table_name) in (('auth','users'),('auth','identities'),('auth','mfa_factors'),('storage','buckets'),('storage','objects')));
select 'tabel asal/pulih', (select count(*) from h_asal) || ' / ' || (select count(*) from h_pulih)
union all select 'baris asal/pulih', (select sum(n) from h_asal) || ' / ' || (select sum(n) from h_pulih)
union all select 'tabel_selisih', count(*)::text from h_asal a full join h_pulih p using (s, t) where a.n is distinct from p.n
union all select 'kebijakan_rls', count(*)::text from pg_policies where schemaname in ('public','private','platform','storage')
union all select 'tabel_public_tanpa_rls', count(*)::text from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
union all select 'migrasi_terakhir', max(version) from supabase_migrations.schema_migrations;
do $$ declare r record; n bigint; ok bigint; tn bigint := 0; tok bigint := 0;
begin
  for r in select table_schema s, table_name t, column_name c from information_schema.columns
           join information_schema.tables using (table_schema, table_name)
           where table_schema in ('public','private','platform') and data_type = 'text' and table_type = 'BASE TABLE' loop
    execute format('select count(*), count(*) filter (where (private.read_envelope(%I)->>''value'') is not null) from %I.%I where %I ~ ''^PGPM?:''', r.c, r.s, r.t, r.c) into n, ok;
    tn := tn + n; tok := tok + ok;
  end loop;
  raise notice 'nilai terenkripsi: % · berhasil dibuka: %', tn, tok;
  if tn <> tok then raise exception 'ada nilai terenkripsi yang tidak bisa dibuka'; end if;
end $$;
SQL
T0=$(date +%s)
docker run -d --name dr-uji --network none --tmpfs /var/lib/postgresql/data:size=2g \
  -e POSTGRES_PASSWORD="$(head -c 24 /dev/urandom | base64 | tr -dc a-zA-Z0-9)" -v "$D":/dr:ro "$IMG" > /dev/null
for _ in $(seq 1 60); do docker exec dr-uji pg_isready -U postgres -q 2> /dev/null && break; sleep 2; done
sleep 15  # skrip init image selesai
docker exec dr-uji psql -X -q -v ON_ERROR_STOP=1 -U supabase_admin -d template1 \
  -c 'drop database postgres with (force)' -c 'create database postgres' -f /dr/peran.sql
galat=0; docker exec dr-uji pg_restore -U supabase_admin -d postgres /dr/lengkap.dump > "$D/pr.log" 2>&1 || galat=$(grep -c 'error:' "$D/pr.log" || true)
echo "pg_restore: galat=$galat · $(( $(date +%s) - T0 )) detik sejak kontainer dinyalakan"
docker exec dr-uji psql -X -q -v ON_ERROR_STOP=1 -U supabase_admin -d postgres -At -F ' = ' -f /dr/verifikasi.sql 2>&1 | sed 's/^psql:[^ ]* //'
docker exec -i dr-uji psql -X -q -U supabase_admin -d postgres -tA -F $'\t' < "$D/acl-sidik.sql" > "$D/sidik-pulih.tsv"
if diff <(sort "$D/sidik-acl.tsv") <(sort "$D/sidik-pulih.tsv") > /dev/null; then echo "sidik hak akses = IDENTIK"; else echo "✗ sidik hak akses BERBEDA"; exit 1; fi
[ "$galat" = 0 ] && echo "✓ GLADI PEMULIHAN LULUS" || { echo "✗ pg_restore ada galat"; exit 1; }
