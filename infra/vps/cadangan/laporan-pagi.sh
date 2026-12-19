#!/usr/bin/env bash
# Data mentah untuk laporan pagi (cron Hermes 07:00). Hanya membaca; agen merangkumnya jadi pesan WA.
echo "### Penjaga otomatis (server cadangan, cek tiap 5 menit)"
cat /opt/dentiva/penjaga/status.txt 2>/dev/null || echo "status penjaga tidak terbaca"
echo; echo "### Server cadangan"
echo "uptime: $(uptime -p)"; df -h / | tail -1; free -h | sed -n 2p
echo; echo "### Server utama: status"
timeout 60 ssh -n utama status 2>&1 | head -40
echo; echo "### Server utama: backup"
timeout 60 ssh -n utama backup-status 2>&1 | head -25
