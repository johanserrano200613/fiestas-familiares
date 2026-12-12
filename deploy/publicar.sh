#!/usr/bin/env bash
set -euo pipefail

# Se ejecuta desde el computador del administrador con su llave SSH.
destino=${1:?Uso: bash deploy/publicar.sh USUARIO@HOST PAQUETE.tar.gz|volver}
accion=${2:?Indica el paquete o volver}
if [[ $destino == -* ]]; then exit 2; fi

remoto=
if [[ $accion != volver ]]; then
  [[ -f $accion ]] || { echo "No existe el paquete: $accion" >&2; exit 1; }
  remoto=$(ssh "$destino" 'mktemp /tmp/fiestas.XXXXXXXX')
  # Solo se admite el nombre temporal generado en la VM.
  [[ $remoto =~ ^/tmp/fiestas\.[a-zA-Z0-9]+$ ]]
  trap 'ssh "$destino" rm -f -- "$remoto"' EXIT
  scp -- "$accion" "$destino:$remoto"
fi
ssh "$destino" bash -s -- "${remoto:-volver}" < "$(dirname "$0")/activar-version.sh"
