#!/usr/bin/env bash
set -euo pipefail
umask 077

: "${FIESTAS_BACKUP_BUCKET:?Falta FIESTAS_BACKUP_BUCKET}"
: "${FIESTAS_AGE_RECIPIENT:?Falta FIESTAS_AGE_RECIPIENT}"

temporal=$(mktemp -d)
trap 'rm -rf -- "$temporal"' EXIT
nombre="fiestas-$(date -u +%Y-%m-%dT%H%M%SZ)-${temporal##*.}.sqlite.age"
node scripts/respaldo.mjs /var/lib/fiestas/fiestas.sqlite "$temporal/copia.sqlite"
age -r "$FIESTAS_AGE_RECIPIENT" -o "$temporal/$nombre" "$temporal/copia.sqlite"

# La cuenta de la VM crea objetos nuevos. gcloud verifica la transferencia.
gcloud --quiet storage cp --if-generation-match=0 "$temporal/$nombre" \
  "gs://$FIESTAS_BACKUP_BUCKET/sqlite/$nombre"
