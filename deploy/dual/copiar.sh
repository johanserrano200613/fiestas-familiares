#!/bin/bash
set -euo pipefail
umask 077
source deploy/dual/oci-respaldo.sh
remoto=${FIESTAS_RESPALDO_REMOTO:-0}
base=${DATABASE_URL#file:}
: "${FIESTAS_AGE_RECIPIENT:?Falta la clave pública de age}"
[[ "$DATABASE_URL" == file:/* && "$remoto" =~ ^[01]$ ]]
destino=$(dirname "$base")/copias
mkdir -p "$destino"
exec 9>"$destino/.respaldo.lock"
flock -w 60 9
tmp=$(mktemp -d)
parcial=
limpiar() {
  local salida=$?
  rm -rf -- "$tmp"
  if [[ -n "$parcial" ]]; then rm -f -- "$parcial"; fi
  if [[ "$remoto" == 1 && "$salida" != 0 ]]; then
    oci_metrica BackupFailure 1 || echo "Respaldo: falló también el envío de la métrica OCI." >&2
  fi
  exit "$salida"
}
trap limpiar EXIT
if [[ "$remoto" == 1 ]]; then oci_validar; oci_bucket_privado; fi

# Copia consistente de SQLite incluso si el servidor sigue trabajando.
mkdir "$tmp/conjunto"
node scripts/respaldo.mjs "$base" "$tmp/conjunto/copia.sqlite"
node scripts/archivos-respaldo.mjs "$tmp/conjunto" "$FIESTAS_PDF_DIR"
node scripts/respaldo-finanzas.mjs "$tmp/conjunto/copia.sqlite" > "$tmp/conjunto/finanzas.json"
nombre="$(date -u +%Y%m%dT%H%M%S%NZ)"
parcial="$destino/$nombre.tmp"
tar -cz -C "$tmp/conjunto" . | age -r "$FIESTAS_AGE_RECIPIENT" -o "$parcial"
read -r huella _ < <(sha256sum -- "$parcial")
objeto="$nombre-$huella.tar.gz.age"
archivo="$destino/$objeto"
mv -- "$parcial" "$archivo"
parcial=

if [[ "$remoto" == 1 ]]; then
  # La llave privada jamás está en este host. Verificamos los bytes cifrados
  # descargados del destino, no un ETag (que varía en cargas multipartes).
  oci_respaldo os object put --namespace-name "$FIESTAS_OCI_NAMESPACE" --bucket-name "$FIESTAS_OCI_BUCKET" --name "$objeto" --file "$archivo" --no-overwrite >/dev/null
  oci_respaldo os object get --namespace-name "$FIESTAS_OCI_NAMESPACE" --bucket-name "$FIESTAS_OCI_BUCKET" --name "$objeto" --file "$tmp/verificado.age" >/dev/null
  read -r recibida _ < <(sha256sum -- "$tmp/verificado.age")
  [[ "$recibida" == "$huella" ]] || { echo "Respaldo: verificación remota SHA-256 fallida." >&2; exit 1; }
  printf '%s\n' "$objeto" > "$tmp/registro"
  install -m 600 "$tmp/registro" "$destino/.ultimo-verificado.tmp"
  mv -f -- "$destino/.ultimo-verificado.tmp" "$destino/.ultimo-verificado"
  oci_metrica BackupHealthy 1 || echo "Copia verificada, pero no se pudo publicar la métrica OCI." >&2
  echo "Respaldo cifrado subido y verificado en OCI: $objeto"
else
  echo "Respaldo cifrado local. OCI no está habilitado para este negocio."
fi
find "$destino" -type f -name '*.tar.gz.age' -mmin +43200 -delete
