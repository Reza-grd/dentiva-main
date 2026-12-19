#!/usr/bin/env bash
# Penjaga kedua server Dentiva, dijalankan di server cadangan (cron tiap 5 menit). BUKAN AI: tetap jalan walau agen/kredit Claude mati.
# Memeriksa: situs klinik & console (Vercel), API publik, server utama (lewat pintu agen "ssh utama status" = pantau.sh di sana),
# dan server cadangan sendiri (tarikan backup, disk, memori, agen Hermes).
# Peringatan WA lewat /opt/dentiva/bin/kirim-wa.sh: satu pesan per jenis masalah per 6 jam, plus pesan "pulih" saat beres.
# Situs dicek sampai 3 kali sebelum dianggap gangguan; "pulih" dikirim setelah 2 pemeriksaan bersih berturut-turut (koneksi putus-sambung
# tidak membanjiri WA). Bila situs mati tetapi API sehat, pesan menyebut status resmi Vercel (pelajaran gangguan Vercel Singapura 16 Des 2026).
# Uji: bash penjaga.sh --uji (cetak saja, tidak mengirim)
set -uo pipefail
D=/opt/dentiva/penjaga; UJI=0; [ "${1:-}" = "--uji" ] && UJI=1
if [ "$UJI" = 0 ]; then exec 8>"$D/.penjaga.lock"; flock -n 8 || exit 0; fi
MASALAH=(); INFO=()
web() { # kode HTTP; 000 = tidak tersambung. Ulangi sampai 3 kali, jeda 8 detik
  local k i
  for i in 1 2 3; do
    k=$(curl -s -m 15 -o /dev/null -w '%{http_code}' "$1" 2>/dev/null); k=${k:-000}
    case "$k" in 200|30?|401) break;; esac
    [ "$i" = 3 ] || sleep 8
  done
  printf '%s' "$k"
}
vercel_info() { # keterangan resmi Vercel: insiden aktif, atau insiden yang dibuat 3 jam terakhir
  curl -s -m 15 https://www.vercel-status.com/api/v2/incidents.json 2>/dev/null | jq -r '
    [.incidents[] | select(.status!="resolved" and .status!="postmortem" or ((.created_at|sub("\\.[0-9]+";"")|fromdateiso8601) > now-10800)) | .name][0] // empty' 2>/dev/null | cut -c1-120
}
# 1) API dulu (menentukan penyebab), lalu situs
k=$(web https://api.dentiva.id/auth/v1/health); api_ok=0
case "$k" in 200|401) INFO+=("api=$k"); api_ok=1;; *) MASALAH+=("API api.dentiva.id → HTTP $k");; esac
for u in https://app.dentiva.id https://console.dentiva.id; do k=$(web "$u"); case "$k" in 200|30?) ;; *)
  ket=""
  if [ $api_ok = 1 ]; then v=$(vercel_info); ket=" — server kita sehat; masalah di Vercel atau jalur internet"; [ -z "$v" ] || ket="$ket. Status Vercel: $v"; fi
  c="${u/.dentiva.id/2.dentiva.id}"; [ "$(web "$c")" = 200 ] && ket="${ket:- —}. Sementara pakai alamat cadangan: $c"
  [ "$k" = 000 ] && k="tidak tersambung" || k="HTTP $k"
  MASALAH+=("situs ${u#https://} → $k$ket");; esac; done
# alamat cadangan di server sendiri (salin-situs.py); diperiksa setelah DNS-nya ada
for c in app2 console2; do getent hosts $c.dentiva.id >/dev/null || continue; k=$(web https://$c.dentiva.id)
  if [ "$k" = 200 ]; then INFO+=("$c=ok"); else MASALAH+=("alamat cadangan $c.dentiva.id → HTTP $k"); fi; done
# 2) server utama (hasil pantau.sh di sana)
out=$(timeout 60 ssh -n utama status 2>&1); rc=$?
if [ $rc -ne 0 ] || ! grep -q '^info:' <<<"$out"; then MASALAH+=("server utama 177.202.255.171 tidak menjawab (ssh kode $rc)")
else while IFS= read -r l; do MASALAH+=("utama: ${l#✗ }"); done < <(grep '^✗' <<<"$out"); INFO+=("utama=ok"); fi
# 3) server cadangan sendiri
st=/opt/dentiva/cadangan/status.txt
if [ -f "$st" ]; then head -c 2 "$st" | grep -q OK || MASALAH+=("tarik backup: $(head -c 140 "$st")")
  j=$(( ( $(date +%s) - $(stat -c %Y "$st") ) / 3600 )); [ "$j" -le 26 ] || MASALAH+=("tarik backup tidak berjalan ${j} jam")
else MASALAH+=("tarik backup belum pernah berjalan"); fi
dp=$(df --output=pcent / | tail -1 | tr -dc 0-9); [ "$dp" -lt 85 ] || MASALAH+=("cadangan: disk ${dp}%"); INFO+=("disk=${dp}%")
mp=$(free | awk '/Mem:/{printf "%d", ($3/$2)*100}'); [ "$mp" -lt 92 ] || MASALAH+=("cadangan: memori ${mp}%"); INFO+=("mem=${mp}%")
if [ -f "$D/agen-aktif" ]; then pgrep -u agen -f 'hermes.*gateway' >/dev/null || MASALAH+=("agen Hermes (gateway) tidak berjalan"); fi
printf '%s\n' "$(date '+%F %T') ${INFO[*]:-} | ${#MASALAH[@]} masalah" > "$D/status.txt"; printf '%s\n' "${MASALAH[@]:-}" >> "$D/status.txt"
if [ "$UJI" = 1 ]; then echo "info: ${INFO[*]:-}"; [ ${#MASALAH[@]} -eq 0 ] && echo "✓ tidak ada masalah" || printf '✗ %s\n' "${MASALAH[@]}"; exit 0; fi
kirim() { [ -x /opt/dentiva/bin/kirim-wa.sh ] && /opt/dentiva/bin/kirim-wa.sh "$1" >/dev/null 2>&1; }
aktif=()
for m in "${MASALAH[@]:-}"; do [ -n "$m" ] || continue
  # jenis masalah = teks tanpa angka, tanpa kode setelah " → ", dan tanpa keterangan setelah " — "
  j=${m%% — *}; h=$(printf '%s' "${j%% → *}" | tr -d '0-9' | sha1sum | cut -c1-12); f="$D/.masalah-$h"; aktif+=("$h"); rm -f "$D/.bersih-$h"
  if [ ! -f "$f" ] || [ $(( $(date +%s) - $(stat -c %Y "$f") )) -gt 21600 ]; then kirim "⚠️ Penjaga Dentiva: $m" && printf '%s' "$m" > "$f"; fi
done
for f in "$D"/.masalah-*; do [ -e "$f" ] || continue; h=${f##*-}
  case " ${aktif[*]:-} " in *" $h "*) continue;; esac
  if [ ! -f "$D/.bersih-$h" ]; then : > "$D/.bersih-$h"; continue; fi
  m=$(cat "$f"); m=${m%% — *}; kirim "✅ Pulih, sudah normal lagi: ${m%% → *}" && rm -f "$f" "$D/.bersih-$h"
done
# pesan yang tertahan batas per jam: kirim begitu kuota tersedia
[ -s "$D/ditahan.txt" ] && /opt/dentiva/bin/kirim-wa.sh --lepas >/dev/null 2>&1
exit 0
