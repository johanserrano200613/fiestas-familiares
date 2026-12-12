#!/usr/bin/env bash
set -euo pipefail

# Incluye las dependencias nativas ya instaladas y la CLI para migraciones manuales.
salida=$(realpath -m "${1:?Uso: bash deploy/empaquetar.sh RUTA.tar.gz}")
lista=(.next public node_modules generated package.json package-lock.json next.config.ts
       prisma prisma.config.ts scripts deploy lib tsconfig.json)
tar --exclude=.next/cache --exclude=.next/dev -czf "$salida" "${lista[@]}"
