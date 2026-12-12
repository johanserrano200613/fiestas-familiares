#!/usr/bin/env bash
set -euo pipefail

raiz=/opt/fiestas
paquete=${1:?Indica un paquete o volver}
exec 9>"$raiz/publicacion.lock"
flock -n 9 || { echo 'Ya hay una publicación en curso.' >&2; exit 1; }
mountpoint -q /var/lib/fiestas || { echo 'El disco de datos no está montado.' >&2; exit 1; }
anterior=$(readlink "$raiz/app" || true)
if [[ -e $raiz/app && ! -L $raiz/app ]]; then
  echo 'Mueve primero la instalación anterior a releases/ y crea el enlace app.' >&2
  exit 1
fi

enlazar() {
  local destino=$1 enlace=$2
  ln -sfn -- "$destino" "$raiz/.$enlace.nuevo"
  mv -Tf -- "$raiz/.$enlace.nuevo" "$raiz/$enlace"
}

reiniciar_y_verificar() {
  sudo -n systemctl restart fiestas.service || return 1
  for intento in {1..20}; do
    if curl -fsS --max-time 2 -o /dev/null http://127.0.0.1:3000/login; then return 0; fi
    sleep 1
  done
  return 1
}

if [[ $paquete == volver ]]; then
  nueva=$(readlink "$raiz/anterior")
  [[ -n $anterior && -d $nueva ]]
else
  nueva=$(mktemp -d "$raiz/releases/version.XXXXXXXX")
  trap 'if [[ -n $nueva ]]; then rm -rf -- "$nueva"; fi' EXIT
  chmod 755 "$nueva"
  tar -xzf "$paquete" --no-same-owner --no-same-permissions -C "$nueva"
  test -f "$nueva/.next/BUILD_ID"
  test -f "$nueva/node_modules/next/dist/bin/next"
  ln -s "$raiz/app.env" "$nueva/.env"
  trap - EXIT
fi

enlazar "$nueva" app
if ! reiniciar_y_verificar; then
  if [[ -n $anterior ]]; then
    enlazar "$anterior" app
    if reiniciar_y_verificar; then
      echo 'Se recuperó la versión anterior.' >&2
    else
      echo 'La versión anterior tampoco responde. Revisa el journal.' >&2
    fi
  else
    rm -- "$raiz/app"
    sudo -n systemctl stop fiestas.service
  fi
  echo 'La versión nueva no superó la comprobación HTTP.' >&2
  exit 1
fi

if [[ -n $anterior ]]; then enlazar "$anterior" anterior; fi
printf 'Versión activa: %s\n' "$nueva"
