#!/usr/bin/env bash
set -euo pipefail
umask 077

: "${OCI_NAMESPACE:?Falta OCI_NAMESPACE}"
: "${OCI_BACKUP_BUCKET:?Falta OCI_BACKUP_BUCKET}"

temporal=$(mktemp -d)
trap 'rm -rf -- "$temporal"' EXIT
nombre="fiestas-$(date -u +%Y-%m-%dT%H%M%SZ)-${temporal##*.}.sqlite"
node scripts/respaldo.mjs /var/lib/fiestas/fiestas.sqlite "$temporal/$nombre"

# El respaldo se guarda fuera de la VM, en un bucket privado.
oci os object put --auth instance_principal --namespace-name "$OCI_NAMESPACE" \
  --bucket-name "$OCI_BACKUP_BUCKET" --name "sqlite/$nombre" \
  --file "$temporal/$nombre" --no-multipart --if-none-match '*' --force
