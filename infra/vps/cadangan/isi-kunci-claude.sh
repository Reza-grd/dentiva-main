#!/usr/bin/env bash
# Isi kunci API Claude untuk agen. Ketikan TIDAK tampil di layar dan tidak tersimpan di riwayat.
set -euo pipefail
E="$HOME/.hermes/.env"
read -rsp "Tempel kunci API Claude (sk-ant-...) lalu Enter: " K; echo
case "$K" in sk-ant-*) ;; *) echo "Bukan kunci Claude (harus diawali sk-ant-). Tidak disimpan."; exit 1;; esac
umask 077; T=$(mktemp "$E.XXXX"); grep -v "^ANTHROPIC_API_KEY=" "$E" > "$T" || true
printf "ANTHROPIC_API_KEY=%s\n" "$K" >> "$T"; mv "$T" "$E"; chmod 600 "$E"; unset K
echo "Tersimpan. Menguji ke Claude..."
"$HOME/.local/bin/hermes" chat --oneshot -q "Jawab satu kata saja: siap" 2>&1 | tail -3
