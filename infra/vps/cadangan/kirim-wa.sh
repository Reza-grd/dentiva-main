#!/usr/bin/env bash
# Kirim satu pesan peringatan ke WhatsApp pemilik. Dipakai penjaga.sh (server cadangan, user dentiva).
#   1) lewat agen Hermes (nomor WA khusus agen, home channel = nomor pemilik), dijalankan sebagai user "agen";
#   2) bila agen mati/belum tertaut: lewat pintu "kirim" di server utama (sidecar WA klinik → WA_NOMOR di pantau.env).
# Anti-blokir WA: maksimal BATAS_JAM pesan per jam (default 6) dan jeda ≥ 20 detik antarpesan. Pesan yang melewati batas
# tidak dikirim tetapi dicatat; begitu kuota tersedia, isinya dikirim sebagai satu pesan (penjaga.sh memanggil "--lepas" tiap 5 menit,
# supaya kabar "pulih" tidak tertahan selamanya).
# Kode keluar 0 = terkirim lewat salah satu jalur.
set -uo pipefail
t="${1:?teks}"
D=/opt/dentiva/penjaga; LOG="$D/kirim.log"; TAHAN="$D/ditahan.txt"; BATAS_JAM="${BATAS_JAM:-6}"
exec 9>"$D/.kirim.lock"; flock -w 120 9 || exit 1
now=$(date +%s)
n=$(awk -v t=$((now-3600)) '$1>t' "$LOG" 2>/dev/null | wc -l)
if [ "$t" = "--lepas" ]; then [ -s "$TAHAN" ] && [ "$n" -lt "$BATAS_JAM" ] || exit 0; t=""
elif [ "$n" -ge "$BATAS_JAM" ]; then echo "$(date '+%F %T') $t" >> "$TAHAN"; exit 0; fi
last=$(tail -1 "$LOG" 2>/dev/null | cut -d' ' -f1); [ -n "$last" ] && [ $((now-last)) -lt 20 ] && sleep $((20-(now-last)))
if [ -s "$TAHAN" ]; then t="${t:+$t

}Kabar yang tertahan (batas pesan per jam):
$(tail -8 "$TAHAN" | cut -c12-160)"; fi
H=/home/agen/.local/bin/hermes
ok=1
if [ -x "$H" ] && sudo -n -u agen -H "$H" send -q -t whatsapp "$t" >/dev/null 2>&1; then ok=0
elif ssh -n utama "kirim $t" 2>/dev/null | grep -q '^20'; then ok=0; fi
if [ $ok -eq 0 ]; then echo "$(date +%s) terkirim" >> "$LOG"; [ -s "$TAHAN" ] && mv "$TAHAN" "$TAHAN.$(date +%Y%m%d%H%M)"; fi
tail -200 "$LOG" > "$LOG.t" 2>/dev/null && mv "$LOG.t" "$LOG"
exit $ok
