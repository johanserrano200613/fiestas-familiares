#!/usr/bin/env bash
set -euo pipefail
umask 077

objeto=${1:?Uso: bash deploy/probar-restauracion.sh gs://BUCKET/sqlite/ARCHIVO.age CLAVE.age}
clave=${2:?Indica el archivo privado de age}
[[ $objeto == gs://*/sqlite/*.sqlite.age || $objeto == gs://*/sqlite/*.tar.gz.age ]] || exit 2
temporal=$(mktemp -d)
trap 'rm -rf -- "$temporal"' EXIT
gcloud --quiet storage cp "$objeto" "$temporal/copia.age"
if [[ $objeto == *.tar.gz.age ]]; then
  age -d -i "$clave" "$temporal/copia.age" | tar -xz -C "$temporal" --no-same-owner --no-same-permissions
else
  age -d -i "$clave" -o "$temporal/copia.sqlite" "$temporal/copia.age"
fi
node "$(dirname "$0")/../scripts/archivos-respaldo.mjs" "$temporal"
echo 'Restauración de prueba verificada.'
