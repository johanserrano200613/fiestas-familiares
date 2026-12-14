#!/bin/bash
# Solo prepara configuraciones nuevas, sin modificar cuentas ni bases existentes.
set -euo pipefail
umask 077
[[ $EUID == 0 ]] || exit 1
hermana=${1:?Falta el dominio de la hermana}
tia=${2:?Falta el dominio de la tía}
clave=${3:?Falta la clave pública age}
[[ $hermana != "$tia" && $clave =~ ^age1[a-z0-9]+$ ]] || exit 2
for dominio in "$hermana" "$tia"; do
  [[ $dominio =~ ^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$ ]] || exit 2
done
mountpoint -q /var/lib/fiestas
command -v age >/dev/null
printf prueba | age -r "$clave" >/dev/null
install -d -m 755 /etc/cotizador
for nombre in hermana tia; do
  modo=individual; puerto=3000; dominio=$hermana
  if [[ $nombre == tia ]]; then modo=equipo; puerto=3001; dominio=$tia; fi
  usuario=fiestas-$nombre
  raiz=/var/lib/fiestas/$nombre
  id "$usuario" >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin "$usuario"
  install -d -m 700 -o "$usuario" "$raiz"
  archivo=/etc/cotizador/$nombre.env
  if [[ ! -e $archivo ]]; then
    cat >"$archivo" <<FIN
PORT=$puerto
DATABASE_URL=file:$raiz/fiestas.sqlite
FIESTAS_MODO=$modo
FIESTAS_URL_PUBLICA=https://$dominio
FIESTAS_PDF_DIR=$raiz/pdfs
FIESTAS_CONFIG_PDF=$raiz/configuracion-pdf.json
FIESTAS_IMAGENES_PDF=$raiz/imagenes-pdf.json
FIESTAS_AGE_RECIPIENT=$clave
FIN
    chgrp "$(id -gn "$usuario")" "$archivo"
    chmod 640 "$archivo"
  fi
  grep -Fxq "FIESTAS_URL_PUBLICA=https://$dominio" "$archivo"
  if [[ ! -e $raiz/fiestas.sqlite ]]; then
    install -o "$usuario" -m 600 /dev/null "$raiz/fiestas.sqlite"
  fi
  cat >"/etc/cotizador/$nombre.caddy" <<FIN
$dominio {
  reverse_proxy 127.0.0.1:$puerto {
    header_up X-Fiestas-IP {remote_host}
  }
}
FIN
  chmod 644 "/etc/cotizador/$nombre.caddy"
done
install -m 644 deploy/dual/*@.service deploy/dual/*@.timer /etc/systemd/system/
systemctl daemon-reload
