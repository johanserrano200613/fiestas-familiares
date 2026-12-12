#!/usr/bin/env bash
set -euo pipefail
umask 077

objeto=${1:?Uso: bash deploy/probar-restauracion.sh gs://BUCKET/sqlite/ARCHIVO.age CLAVE.age}
clave=${2:?Indica el archivo privado de age}
[[ $objeto == gs://*/sqlite/*.sqlite.age ]] || exit 2
temporal=$(mktemp -d)
trap 'rm -rf -- "$temporal"' EXIT
gcloud --quiet storage cp "$objeto" "$temporal/copia.age"
age -d -i "$clave" -o "$temporal/restaurada.sqlite" "$temporal/copia.age"

# Lee una copia aislada y muestra solo recuentos, sin exponer datos de clientes.
[[ $(sqlite3 -readonly "$temporal/restaurada.sqlite" 'PRAGMA integrity_check;') == ok ]]
sqlite3 -readonly -header "$temporal/restaurada.sqlite" \
  'SELECT (SELECT count(*) FROM Cotizacion) AS cotizaciones, (SELECT count(*) FROM Version) AS versiones;'
echo 'Restauración de prueba verificada.'
