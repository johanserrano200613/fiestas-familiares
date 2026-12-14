#!/bin/bash
# Ejecútalo como usuario de despliegue sin privilegios, dentro del repositorio.
set -euo pipefail
raiz=/opt/cotizador
exec 9>"$raiz/publicar.lock"
flock -n 9
mountpoint -q /var/lib/fiestas
[[ $(node -p 'process.versions.node.split(".")[0]') == 24 ]]
anterior=$(readlink -f "$raiz/actual" || true)
nueva=$(mktemp -d "$raiz/version.XXXXXXXX")
git archive HEAD | tar -x -C "$nueva"
cd "$nueva"
export DATABASE_URL="file:$nueva/build.sqlite" NEXT_TELEMETRY_DISABLED=1
touch build.sqlite
npm ci
npm run db:migrate
npm run build
node --import tsx scripts/prueba-negocios.ts
rm build.sqlite
chmod -R a+rX "$nueva"
# Respaldar ambas instalaciones antes de cambiar sus esquemas.
sudo systemctl stop negocio@hermana negocio@tia
for negocio in hermana tia; do
  base=/var/lib/fiestas/$negocio/fiestas.sqlite
  if sudo test -s "$base"; then
    sudo -u "fiestas-$negocio" env -u DATABASE_URL node --env-file="/etc/cotizador/$negocio.env" -e       'require("node:child_process").execFileSync("bash",["deploy/dual/copiar.sh"],{stdio:"inherit"})'
  fi
done
for negocio in hermana tia; do
  sudo -u "fiestas-$negocio" env DATABASE_URL="file:/var/lib/fiestas/$negocio/fiestas.sqlite" node node_modules/prisma/build/index.js migrate deploy
done
ln -sfn "$nueva" "$raiz/siguiente"
mv -Tf "$raiz/siguiente" "$raiz/actual"
sudo systemctl enable --now negocio@hermana negocio@tia copia@hermana.timer copia@tia.timer
for puerto in 3000 3001; do
  curl -fsS --retry 10 --retry-connrefused --retry-delay 1 "http://127.0.0.1:$puerto/login" -o /dev/null || {
    echo "Revisa journalctl antes de volver a $anterior" >&2; exit 1;
  }
done
