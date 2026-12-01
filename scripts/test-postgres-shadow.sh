#!/usr/bin/env bash
set -Eeuo pipefail

DB=ams_customer_shadow_staging
SCHEMA="ams_sync_probe_${BASHPID}_${RANDOM}"
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
trap 'echo "POSTGRES_SHADOW_TEST_GAGAL; tidak ada cutover atau perubahan data aplikasi." >&2' ERR

sudo -v
{
  printf '%s\n' 'BEGIN;' "SET LOCAL lock_timeout = '10s';" "SET LOCAL statement_timeout = '60s';"
  for file in 003_sync_shadow.sql 004_sync_snapshot.sql 005_sync_snapshot_reconciliation.sql 006_sync_contract.sql; do
    sed "s/ams_sync_shadow/$SCHEMA/g" "$ROOT/server/postgres/migrations/$file"
  done
  sed "s/ams_sync_shadow/$SCHEMA/g" "$ROOT/tests/postgres/sync-shadow-smoke.sql"
  sed "s/ams_sync_shadow/$SCHEMA/g" "$ROOT/tests/postgres/sync-shadow-access.sql"
  printf '%s\n' 'ROLLBACK;'
} | sudo -u postgres -- psql -X -v ON_ERROR_STOP=1 -q -d "$DB"

remaining="$(sudo -u postgres -- psql -X -v ON_ERROR_STOP=1 -Atq -d "$DB" \
  -c "SELECT (SELECT count(*) FROM pg_namespace WHERE nspname = '$SCHEMA') + (SELECT count(*) FROM pg_roles WHERE rolname = '${SCHEMA}_access_probe')")"
if [[ "$remaining" != 0 ]]; then
  echo "Skema atau role uji masih ada; hentikan dan periksa sebelum tindakan lain." >&2
  exit 1
fi
echo "POSTGRES_SHADOW_TEST_OK: transaksi sintetis di-rollback, skema dan role uji tidak tersisa."
