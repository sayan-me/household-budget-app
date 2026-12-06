#!/usr/bin/env bash
# Runs the Supabase migration + RLS policy tests on a throwaway local Postgres.
# Needs the Postgres server binaries (initdb, pg_ctl). With the Supabase CLI
# you can run `supabase test db` instead (real pgTAP, real stack).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
DIR="$(mktemp -d)"
PORT="${PG_TEST_PORT:-54329}"
RUN_AS=()
if [ "$(id -u)" = "0" ]; then
  # Postgres refuses to run as root.
  id postgres >/dev/null 2>&1 || useradd -r postgres
  chown -R postgres "$DIR"
  RUN_AS=(sudo -u postgres)
  command -v sudo >/dev/null || RUN_AS=(su postgres -c)
fi
run() { if [ ${#RUN_AS[@]} -eq 0 ]; then "$@"; elif [ "${RUN_AS[0]}" = "su" ]; then su postgres -s /bin/bash -c "$(printf '%q ' "$@")"; else "${RUN_AS[@]}" "$@"; fi; }
cleanup() { run "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT
run "$BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
run "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" start >/dev/null
PSQL=(psql -X -q -v ON_ERROR_STOP=1 -h "$DIR" -p "$PORT" -U postgres -d postgres)
"${PSQL[@]}" -f "$ROOT/supabase/tests/local/supabase-stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do "${PSQL[@]}" -f "$f"; done
"${PSQL[@]}" -f "$ROOT/supabase/tests/local/pgtap-shim.sql"
for f in "$ROOT"/supabase/tests/*.sql; do
  echo "# $f"
  "${PSQL[@]}" -t -A -f "$f"
done
