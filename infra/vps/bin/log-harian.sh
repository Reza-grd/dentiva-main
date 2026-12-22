#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  Arsip log harian terpusat Dentiva (asesmen keamanan #21, cron 00:20 WIB).
#
#  Mengumpulkan log KEMARIN (00:00–24:00 WIB) dari:
#    - semua kontainer Docker (Caddy/akses API, Auth, REST, Storage, fungsi edge, DB, WA, dst.)
#    - journal systemd (sshd, sudo, cron, ufw, kernel)
#    - fail2ban, pantau.sh, backup harian, salin situs
#  lalu mengemasnya menjadi satu arsip terenkripsi age ke kunci publik pemilik (penerima.txt):
#    /opt/dentiva/backup/log-<YYYYMMDD>.tar.age   (disimpan SIMPAN_HARI hari di server ini)
#
#  Server cadangan (101.50.2.184) MENARIK arsip ini bersama backup (tarik-backup.sh 02:30)
#  dan menyimpannya ≥ 120 hari → log terpusat di luar server produksi, retensi ≥ 90 hari.
#  Server produksi tidak bisa menghapus salinan di server cadangan (arah tarik, rrsync -ro).
#  Log bisa memuat data pribadi (IP, email login) → selalu terenkripsi; teks polos hanya di RAM.
#
#    log-harian.sh                 # arsip log kemarin
#    log-harian.sh 2026-12-22      # arsip log tanggal tertentu (journal ≤ 7 hari, Docker ≤ rotasi)
# ─────────────────────────────────────────────────────────────────────────────
set -Eeuo pipefail
umask 077
export LC_ALL=C TZ=Asia/Jakarta

B=/opt/dentiva/backup
PENERIMA="$B/penerima.txt"
SIMPAN_HARI="${SIMPAN_HARI:-14}"
TGL="${1:-$(date -d yesterday +%F)}"
SAMPAI=$(date -d "$TGL + 1 day" +%F)
KODE=$(date -d "$TGL" +%Y%m%d)
HASIL="$B/log-$KODE.tar.age"

[ -s "$PENERIMA" ] || { echo "GAGAL: $PENERIMA tidak ada"; exit 1; }
T=$(mktemp -d /dev/shm/log-harian.XXXXXX); trap 'rm -rf "$T"' EXIT
D="$T/log-$KODE"; mkdir -p "$D/docker" "$D/sistem"

# 1) Docker: semua kontainer yang ada (berjalan maupun berhenti), stdout+stderr bercap waktu
for c in $(docker ps -a --format '{{.Names}}'); do
  docker logs --timestamps --since "${TGL}T00:00:00+07:00" --until "${SAMPAI}T00:00:00+07:00" "$c" \
    > "$D/docker/$c.log" 2>&1 || echo "(gagal membaca log $c)" >> "$D/galat.txt"
done

# 2) Journal systemd (sshd, sudo, cron, ufw, kernel) — format ISO, lengkap
sudo -n journalctl --since "$TGL 00:00:00" --until "$SAMPAI 00:00:00" -o short-iso-precise --no-pager \
  > "$D/sistem/journal.log" 2>&1 || echo "(gagal membaca journal)" >> "$D/galat.txt"

# 3) Berkas log lain: hanya baris bertanggal TGL
ambil() { # ambil <berkas> <nama-tujuan>
  [ -r "$1" ] || sudo -n test -r "$1" 2>/dev/null || return 0
  sudo -n cat "$1" 2>/dev/null | grep -a "$TGL" > "$D/sistem/$2" || true
}
ambil /var/log/fail2ban.log fail2ban.log
ambil /opt/dentiva/pantau/pantau.log pantau.log
ambil /opt/dentiva/pantau/situs.log situs.log
ambil /opt/dentiva/backup/backup.log backup.log

# 4) Manifest + ringkasan (jumlah baris per sumber) untuk pemeriksaan cepat tanpa membuka isi
( cd "$D" && find . -type f ! -name manifest.sha256 -print0 | sort -z | xargs -0 sha256sum ) > "$D/manifest.sha256"
( cd "$D" && find . -type f -name '*.log' | sort | while read -r f; do printf '%s\t%s\n' "$(wc -l < "$f")" "$f"; done ) > "$D/ringkasan.tsv"
printf 'tanggal\t%s\nhost\t%s\ndibuat\t%s\n' "$TGL" "$(hostname)" "$(date -Is)" > "$D/info.txt"

# 5) Kemas → enkripsi ke kunci publik pemilik → tulis atomik
tar -C "$T" -czf - "log-$KODE" | age -R "$PENERIMA" -o "$HASIL.baru"
mv "$HASIL.baru" "$HASIL"

find "$B" -maxdepth 1 -name 'log-*.tar.age' -mtime +"$SIMPAN_HARI" -delete
baris=$(awk -F'\t' '{s+=$1} END {print s+0}' "$D/ringkasan.tsv")
echo "OK $(date '+%F %T') $(basename "$HASIL") $(du -h "$HASIL" | cut -f1) · $baris baris log · $(wc -l < "$D/ringkasan.tsv") sumber"
