#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
export BASE="$(cd .. && pwd)"
mkdir -p recursos/happy-day recursos/serranos
cp ../lib/finanzas.ts fuente/lib/
cp ../public/happy-day/logo.png recursos/happy-day/
cp ../public/serranos/* recursos/serranos/
# Para ensayos locales, generar solo huellas aleatorias sin credenciales utilizables.
if [ ! -e worker/llaves.js ]; then
 node --input-type=module <<'NODE'
import {randomBytes} from "node:crypto"
import {writeFileSync} from "node:fs"
const llaves=Object.fromEntries(["tia","hermana"].map(id=>[randomBytes(32).toString("hex"),id]))
writeFileSync("worker/llaves.js","export const llaves="+JSON.stringify(llaves),{flag:"wx"})
NODE
fi
bash scripts/compilar.sh
node scripts/empaquetar.mjs
node scripts/probar.mjs
