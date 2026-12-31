#!/usr/bin/env bash
# Spielt die Migration des KI-Tageslimits in eine leere Wegwerf-Datenbank und prüft sie.
# Braucht psql und PGHOST/PGUSER eines lokalen Servers. Nie gegen eine echte Datenbank.
set -euo pipefail
cd "$(dirname "$0")/../.."
case "${PGHOST:?PGHOST fehlt}" in 127.0.0.1|localhost|/*) ;; *) echo "Nur lokale Server: $PGHOST"; exit 1;; esac
db="ai_limit_$$"
createdb "$db"
trap 'dropdb "$db"' EXIT
q() { psql -X -q -v ON_ERROR_STOP=1 -d "$db" "$@"; }
q -f tests/database/supabase-stub.sql
q -1 -f supabase/migrations/20261231170000_ai_daily_limit.sql
q -f tests/database/ai-limit.sql

# 20 gleichzeitige Verbindungen dürfen zusammen nicht über das Limit kommen (noch 5 frei).
q -c "INSERT INTO ai_usage VALUES ('00000000-0000-0000-0000-000000000003', (now() AT TIME ZONE 'utc')::date, 'pitch', 35)"
got=$(for _ in $(seq 20); do
  q -At -c "SET ROLE authenticated; SET test.uid = '00000000-0000-0000-0000-000000000003'; SELECT take_ai_call('pitch')" &
done | grep -c '^t$')
[ "$got" = 5 ] || { echo "FEHLER: $got statt 5 gleichzeitige Aufrufe erlaubt"; exit 1; }
echo "KI-Tageslimit: alle Prüfungen bestanden"
