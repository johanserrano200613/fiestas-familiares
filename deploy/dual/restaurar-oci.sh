#!/bin/bash
# En un equipo de restauración aislado, con una identidad OCI de solo lectura.
set -euo pipefail
umask 077
source deploy/dual/oci-respaldo.sh
objeto=${1:?Indica el nombre del objeto del bucket}
llave=${2:?Indica el archivo privado de age}
destino=${3:?Indica un directorio NUEVO fuera de producción}
[[ "$objeto" =~ ^[0-9]{8}T[0-9]{15}Z-([a-f0-9]{64})\.tar\.gz\.age$ ]] || {
  echo "Nombre del respaldo inválido." >&2; exit 2;
}
huella=${BASH_REMATCH[1]}
[[ ! -e "$destino" && ! -L "$destino" && -r "$llave" ]]
oci_validar
oci_bucket_privado
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
oci_respaldo os object get --namespace-name "$FIESTAS_OCI_NAMESPACE" --bucket-name "$FIESTAS_OCI_BUCKET" --name "$objeto" --file "$tmp/remoto.age" >/dev/null
read -r descargada _ < <(sha256sum -- "$tmp/remoto.age")
[[ "$descargada" == "$huella" ]]
mkdir "$tmp/datos"
age -d -i "$llave" -o "$tmp/remoto.tar.gz" "$tmp/remoto.age"
python3 - "$tmp/remoto.tar.gz" "$tmp/datos" <<'PY'
import pathlib, re, shutil, sys, tarfile
destino = pathlib.Path(sys.argv[2])
vistos = set()
with tarfile.open(sys.argv[1], "r:gz") as archive:
    for m in archive:
        nombre = m.name.removeprefix("./")
        if m.isdir() and nombre in ("", ".", "pdfs"):
            continue
        permitido = nombre in {
            "copia.sqlite", "finanzas.json", "configuracion-pdf.json", "imagenes-pdf.json", "logo-pdf"
        } or re.fullmatch(r"pdfs/[a-f0-9]{32}(\.publico)?\.pdf", nombre)
        if not permitido or not m.isfile() or nombre in vistos:
            raise SystemExit("El archivo contiene una entrada inesperada; restauración detenida.")
        vistos.add(nombre)
        archivo = destino / nombre
        archivo.parent.mkdir(parents=True, exist_ok=True)
        with archive.extractfile(m) as origen, archivo.open("xb") as salida:
            shutil.copyfileobj(origen, salida)
PY
node scripts/archivos-respaldo.mjs "$tmp/datos"
node scripts/respaldo-finanzas.mjs "$tmp/datos/copia.sqlite" > "$tmp/finanzas-restauradas.json"
cmp -s -- "$tmp/datos/finanzas.json" "$tmp/finanzas-restauradas.json" || {
  echo "El estado financiero restaurado no coincide con la copia original." >&2; exit 1;
}
# Solo se escribe el destino después de verificar la copia; nunca se reemplaza otro.
mkdir -m 700 -- "$destino"
cp -a -- "$tmp/datos/." "$destino/"
echo "Restauración OCI verificada: SQLite, PDFs y manifiesto de cobros, pagos y saldos."
