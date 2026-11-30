#!/usr/bin/env bash
# Perbarui packages/supabase/src/database.types.ts dari skema database VPS (pengganti `npm run db:types`,
# yang masih memakai `--linked` ke proyek Supabase cloud lama dan tidak memerlukan Docker lokal).
# Tipe dibuat oleh pg-meta yang sudah berjalan di tumpukan Supabase VPS; tidak ada data yang dibaca, hanya skema.
#
#   bash infra/vps/perbarui-tipe.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
HOST="${DENTIVA_VPS:-dentiva@202.74.74.163}"
KEY="${DENTIVA_VPS_KEY:-$HOME/.ssh/dentiva_vps}"
OUT=packages/supabase/src/database.types.ts
TMP="$(mktemp)"

ssh -i "$KEY" -o BatchMode=yes "$HOST" 'c=$(docker ps --format "{{.Names}}" | grep -m1 -E "meta"); [ -n "$c" ] || { echo "Container pg-meta tidak ditemukan" >&2; exit 1; };
  docker exec "$c" node -e "fetch(\"http://localhost:8080/generators/typescript?included_schemas=public,platform\").then(async r=>{if(!r.ok){console.error(\"pg-meta HTTP \"+r.status);process.exit(1)}process.stdout.write(await r.text())}).catch(e=>{console.error(e.message);process.exit(1)})"' > "$TMP"

if ! grep -q "export type Database" "$TMP"; then
  echo "Keluaran tidak berisi tipe Database; berkas lama TIDAK diubah." >&2
  head -c 400 "$TMP" >&2; rm -f "$TMP"; exit 1
fi
mv "$TMP" "$OUT"
echo "✓ $OUT diperbarui ($(wc -l < "$OUT") baris)."
for t in payment_receipts cashier_shifts treatment_plan_cases dental_lab_orders payroll_runs clinical_audits; do
  grep -q "      $t: {" "$OUT" && echo "  ✓ $t" || echo "  ✗ $t tidak ditemukan"
done
