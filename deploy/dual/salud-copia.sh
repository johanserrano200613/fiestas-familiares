#!/bin/bash
set -euo pipefail
source deploy/dual/oci-respaldo.sh
[[ ${FIESTAS_RESPALDO_REMOTO:-0} == 1 ]] || exit 0
oci_validar
base=${DATABASE_URL#file:}
registro="$(dirname "$base")/copias/.ultimo-verificado"
ahora=$(date +%s)
ultima=$(stat -c %Y -- "$registro" 2>/dev/null || echo 0)
salud=0
if [[ "$ultima" -gt 0 && "$ultima" -le "$ahora" && $((ahora-ultima)) -lt 93600 ]]; then salud=1; fi
oci_metrica BackupHealthy "$salud"
