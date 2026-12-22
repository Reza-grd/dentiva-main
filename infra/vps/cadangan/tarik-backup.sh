#!/usr/bin/env bash
# Tarik backup terenkripsi dari server utama Dentiva (177.202.255.171) ke server cadangan ini. Cron 02:30.
# Arah TARIK: server utama tidak punya akses ke sini, jadi bila server utama dibobol, salinan di sini tidak bisa dihapus.
# Kunci tarik_backup di server utama dibatasi rrsync -ro (hanya baca folder backup, tanpa shell).
# Berkas tetap terenkripsi age; kunci pembukanya hanya di laptop pemilik.
# Juga menarik arsip log harian (log-*.tar.age, log-harian.sh di server utama) = log terpusat,
# disimpan SIMPAN_LOG_HARI (bawaan 120) hari — asesmen keamanan #21 (retensi log ≥ 90 hari).
set -Eeuo pipefail
umask 077
D=/opt/dentiva/cadangan; SIMPAN_HARI="${SIMPAN_HARI:-60}"; SIMPAN_LOG_HARI="${SIMPAN_LOG_HARI:-120}"; ST=$D/status.txt
mkdir -p "$D/log"
trap 'echo "GAGAL $(date "+%F %T") baris $LINENO" > "$ST"' ERR
rsync -a --timeout=600 -e "ssh -i $HOME/.ssh/tarik_backup -o BatchMode=yes" \
  --include='dentiva-*.tar.age' --include='konfigurasi-*.tar.age' --include='terakhir.txt' --exclude='*' \
  dentiva@177.202.255.171:/ "$D/"
rsync -a --timeout=600 -e "ssh -i $HOME/.ssh/tarik_backup -o BatchMode=yes" \
  --include='log-*.tar.age' --exclude='*' dentiva@177.202.255.171:/ "$D/log/"
find "$D/log" -maxdepth 1 -name 'log-*.tar.age' -mtime +"$SIMPAN_LOG_HARI" -delete
find "$D" -maxdepth 1 \( -name 'dentiva-*.tar.age' -o -name 'konfigurasi-*.tar.age' \) -mtime +"$SIMPAN_HARI" -delete
L=$(ls -1t "$D"/dentiva-*.tar.age | head -1); K=$(ls -1t "$D"/konfigurasi-*.tar.age | head -1)
jl=$(( ( $(date +%s) - $(stat -c %Y "$L") ) / 3600 ))
[ "$jl" -le 30 ] || { echo "GAGAL $(date '+%F %T') backup terbaru berumur ${jl} jam ($(basename "$L"))" > "$ST"; exit 1; }
head -c 21 "$L" | grep -q 'age-encryption.org' || { echo "GAGAL $(date '+%F %T') $(basename "$L") bukan berkas age" > "$ST"; exit 1; }
n=$(ls -1 "$D"/dentiva-*.tar.age | wc -l)
LG=$(ls -1t "$D"/log/log-*.tar.age | head -1)
jg=$(( ( $(date +%s) - $(stat -c %Y "$LG") ) / 3600 ))
[ "$jg" -le 30 ] || { echo "GAGAL $(date '+%F %T') arsip log terbaru berumur ${jg} jam ($(basename "$LG"))" > "$ST"; exit 1; }
nl=$(ls -1 "$D"/log/log-*.tar.age | wc -l)
echo "OK $(date '+%F %T') $(basename "$L") + $(basename "$K"); $n backup database, $nl arsip log harian tersimpan; disk $(df --output=pcent / | tail -1 | tr -d ' ')" | tee "$ST"
