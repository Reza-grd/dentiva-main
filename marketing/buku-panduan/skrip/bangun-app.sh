#!/usr/bin/env bash
# Membangun aplikasi Dentiva (kode rilis di wt-asesmen) dengan env sintetis ke folder _app milik buku ini.
# Proses berat: memakai kunci folder D:/dentiva/.kunci-berat bergantian dengan sesi lain.
set -u
KUNCI=/d/dentiva/.kunci-berat
SUMBER="${SUMBER_APP:-/d/dentiva/wt-buku-acuan/apps/clinic}"
KELUAR="$(cd "$(dirname "$0")/.." && pwd -W)/_app"
for i in $(seq 1 "${COBA:-1}"); do
  if mkdir "$KUNCI" 2>/dev/null; then
    trap 'rm -rf "$KUNCI"' EXIT
    echo "buku-panduan $(date +%H:%M) build aplikasi untuk gambar layar" > "$KUNCI/pemilik"
    cd "$SUMBER" || exit 1
    VITE_E2E_ISOLATED_ENV=1 VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_ANON_KEY=kunci-palsu-buku-panduan VITE_TURNSTILE_SITE_KEY=off \
      npx --no-install vite build --outDir "$KELUAR" --emptyOutDir 2>&1 | tail -15
    kode=${PIPESTATUS[0]}
    git -C "$SUMBER" status --short | head
    exit "$kode"
  fi
  [ "$i" = "${COBA:-1}" ] || sleep 20
done
echo "Kunci berat sedang dipakai: $(cat $KUNCI/pemilik 2>/dev/null)"; exit 75
