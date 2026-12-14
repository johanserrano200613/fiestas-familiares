#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ $(node -p 'process.versions.node.split(".")[0]') == 24 ]] || { echo "Usa Node 24"; exit 1; }
npm ci
node .web/pc/servicio.mjs configurar
node .web/pc/servicio.mjs copia
if node -e 'process.exit(require(process.env.HOME+"/.serranos-pc/config.json").numero?0:1)'; then
 node --import tsx .web/pc/servicio.mjs vincular
fi
mkdir -p "$HOME/.config/systemd/user"
cat > "$HOME/.config/systemd/user/serranos.service" <<UNIT
[Unit]
Description=Copias y avisos de Serrano
[Service]
WorkingDirectory="$PWD"
Environment="PATH=$PATH"
ExecStart="$(command -v node)" --import tsx .web/pc/servicio.mjs iniciar
Restart=on-failure
RestartSec=60
UMask=0077
[Install]
WantedBy=default.target
UNIT
systemctl --user daemon-reload
systemctl --user enable --now serranos.service
systemctl --user restart serranos.service
