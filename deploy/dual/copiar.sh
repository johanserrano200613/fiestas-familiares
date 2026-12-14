#!/bin/bash
set -euo pipefail
umask 077
: "${FIESTAS_AGE_RECIPIENT:?Falta la clave pública de age}"
base=${DATABASE_URL#file:}
destino=$(dirname "$base")/copias
mkdir -p "$destino"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
node scripts/respaldo.mjs "$base" "$tmp/copia.sqlite"
node scripts/archivos-respaldo.mjs "$tmp" "$FIESTAS_PDF_DIR"
archivo="$destino/$(date -u +%Y%m%dT%H%M%S%NZ).tar.gz.age"
tar -cz -C "$tmp" . | age -r "$FIESTAS_AGE_RECIPIENT" -o "$archivo.tmp"
mv "$archivo.tmp" "$archivo"
find "$destino" -type f -name '*.tar.gz.age' -mmin +43200 -delete
