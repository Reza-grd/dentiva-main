#!/usr/bin/env bash
# Pintu perintah untuk agen Hermes di server cadangan (101.50.2.184). Dipanggil lewat authorized_keys:
#   command="/opt/dentiva/bin/agen-perintah.sh",restrict ssh-ed25519 … hermes-agen
# Agen TIDAK punya shell di server utama: hanya daftar perintah di bawah. Tiap panggilan dicatat ke /opt/dentiva/pantau/agen.log.
# Tidak ada perintah yang mencetak rahasia, mengubah database, menghapus data, atau deploy.
set -uo pipefail
S=/opt/dentiva/supabase; P=/opt/dentiva/pantau; mkdir -p "$P"
read -r -a A <<< "${SSH_ORIGINAL_COMMAND:-bantuan}"
cmd="${A[0]:-bantuan}"; arg="${A[1]:-}"; arg2="${A[2]:-}"
echo "$(date '+%F %T') ${SSH_ORIGINAL_COMMAND:-bantuan}" >> "$P/agen.log"
LAYANAN_LOG="db auth rest realtime storage functions api-gw caddy wa-sidecar supavisor meta studio"
LAYANAN_RESTART="auth rest realtime storage functions api-gw caddy wa-sidecar"
ada() { case " $2 " in *" $1 "*) return 0;; esac; return 1; }
cd "$S" || exit 1
case "$cmd" in
  status)
    echo "== $(hostname) $(date '+%F %T %Z') · $(uptime -p)"
    bash /opt/dentiva/bin/pantau.sh --uji
    echo "== layanan"; docker compose ps --format '{{.Service}}: {{.Status}}'
    echo "== memori"; free -h | sed -n 1,3p; echo "== disk"; df -h / | tail -1 ;;
  layanan) docker compose ps --format '{{.Service}}: {{.Status}}' ;;
  log)
    ada "$arg" "$LAYANAN_LOG" || { echo "layanan tidak dikenal. Pilihan: $LAYANAN_LOG"; exit 2; }
    n="${arg2:-100}"; [[ "$n" =~ ^[0-9]+$ ]] || n=100; [ "$n" -le 300 ] || n=300
    docker compose logs --no-color --tail "$n" "$arg" 2>&1 ;;
  backup-status)
    ls -lh /opt/dentiva/backup | grep -E 'tar.age' | tail -8; echo "== log"; tail -12 /opt/dentiva/backup/backup.log ;;
  backup-sekarang)
    flock -n /tmp/agen-backup.lock bash -c '/opt/dentiva/bin/backup-harian.sh && /opt/dentiva/bin/backup-konfigurasi.sh' 2>&1 | tail -8 ;;
  restart)
    ada "$arg" "$LAYANAN_RESTART" || { echo "restart hanya untuk: $LAYANAN_RESTART (database tidak boleh lewat agen)"; exit 2; }
    docker compose restart "$arg" 2>&1 | tail -3; sleep 8; docker compose ps --format '{{.Service}}: {{.Status}}' "$arg" ;;
  keamanan) tail -20 /opt/dentiva/pantau/pantau.log 2>/dev/null; echo "== status"; cat "$P/status.json" ;;
  kirim)
    # Jalur cadangan peringatan: teks hanya ke nomor PEMILIK (WA_NOMOR di pantau.env) lewat sidecar WA klinik.
    [ -f "$P/pantau.env" ] && { set -a; . "$P/pantau.env"; set +a; }
    [ -n "${WA_NOMOR:-}" ] && [ -n "${WA_SIDECAR_KEY:-}" ] || { echo "pantau.env belum diisi"; exit 3; }
    teks="${SSH_ORIGINAL_COMMAND#kirim }"; teks="${teks:0:600}"
    jq -n --arg to "$WA_NOMOR" --arg text "$teks" '{to:$to,text:$text}' \
      | curl -s -m 15 -o /dev/null -w '%{http_code}\n' -X POST "${WA_SIDECAR_URL:-http://127.0.0.1:3002}/send" \
          -H "x-api-key: $WA_SIDECAR_KEY" -H 'Content-Type: application/json' --data-binary @- ;;
  *) cat <<H
Perintah agen di server utama (177.202.255.171):
  status                 ringkasan kesehatan (pemantau, layanan, memori, disk)
  layanan                daftar layanan Docker
  log <layanan> [baris]  log layanan (maks 300 baris): $LAYANAN_LOG
  backup-status          backup terbaru dan lognya
  backup-sekarang        jalankan backup database + konfigurasi sekarang
  restart <layanan>      restart satu layanan: $LAYANAN_RESTART
  keamanan               status pemantau terakhir
  kirim <teks>           kirim pesan ke WA pemilik (jalur cadangan)
H
  ;;
esac
