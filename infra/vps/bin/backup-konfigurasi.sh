#!/usr/bin/env bash
# Backup harian KONFIGURASI server Dentiva (cron 01:40, setelah backup-harian.sh).
# Isi: rahasia & pengaturan yang TIDAK ada di backup database: .env (JWT secret, kunci API, kata sandi DB),
# functions.env, wa-sidecar.env, semua docker-compose*.yml, Caddyfile, konfigurasi envoy (CORS), router fungsi,
# /opt/dentiva/bin, crontab. Dienkripsi age ke kunci publik pemilik (penerima.txt) — server tidak bisa membukanya.
# Sesi WhatsApp tidak disertakan (cukup tautkan ulang lewat QR).
set -Eeuo pipefail
umask 077
B=/opt/dentiva/backup; S=/opt/dentiva/supabase; TS=$(date +%Y%m%d-%H%M)
W=$(mktemp -d /dev/shm/dentiva-konf.XXXXXX); trap 'rm -rf "$W"' EXIT
O="$W/konfigurasi-$TS"; mkdir -p "$O/supabase" "$O/bin"
cd "$S"
cp -a .env functions.env docker-compose*.yml "$O/supabase/"
[ -f wa-sidecar.env ] && cp -a wa-sidecar.env "$O/supabase/"
mkdir -p "$O/supabase/volumes"; cp -a --parents volumes/proxy/caddy/Caddyfile volumes/api volumes/functions/main "$O/supabase/"
cp -a /opt/dentiva/bin/. "$O/bin/"
crontab -l > "$O/crontab.txt" 2>/dev/null || true
git -C /opt/dentiva 2>/dev/null rev-parse HEAD > /dev/null || true
date '+%F %T' > "$O/.selesai"
tar -C "$W" -cf - "konfigurasi-$TS" | age -R "$B/penerima.txt" > "$B/konfigurasi-$TS.tar.age.tmp"
mv "$B/konfigurasi-$TS.tar.age.tmp" "$B/konfigurasi-$TS.tar.age"
find "$B" -maxdepth 1 -name 'konfigurasi-*.tar.age' -mtime +14 -delete
echo "$(date '+%F %T') ✓ konfigurasi-$TS.tar.age $(du -h "$B/konfigurasi-$TS.tar.age" | cut -f1)"
