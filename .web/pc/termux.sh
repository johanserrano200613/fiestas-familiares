#!/usr/bin/env bash
# Preparar el asistente fuera del repositorio. No iniciar sesión ni enviar mensajes.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
destino="$HOME/.serranos-android"
echo "1/3 Comprobando Node y SQLite"
node --experimental-transform-types --input-type=module <<'NODE'
import {DatabaseSync} from "node:sqlite"
import assert from "node:assert/strict"
const db=new DatabaseSync(":memory:")
assert.equal(db.prepare("SELECT 1 AS n").get().n,1)
db.close()
console.log(process.version,process.platform,process.arch,"SQLite OK")
NODE
mkdir -p "$destino"/{scripts,.web/{pc,fuente,scripts,drizzle}}
cp scripts/baileys-avisos.ts "$destino/scripts/"
cp .web/pc/{servicio,respaldo}.mjs "$destino/.web/pc/"
cp .web/fuente/cifrado.mjs "$destino/.web/fuente/"
cp .web/scripts/restaurar.mjs "$destino/.web/scripts/"
cp .web/drizzle/*.sql "$destino/.web/drizzle/"
cd "$destino"
echo "2/3 Instalando dependencias del asistente"
printf '%s\n' '{"private":true,"type":"module","dependencies":{"baileys":"7.2.2","qrcode":"1.5.4"}}' > package.json
npm install --no-audit --no-fund --ignore-scripts
echo "3/3 Comprobando Baileys sin abrir WhatsApp"
node --experimental-transform-types --input-type=module <<'NODE'
import * as b from "baileys"
import qr from "qrcode"
import {conectarBaileys} from "./scripts/baileys-avisos.ts"
import {mkdtempSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
for(const nombre of ["makeWASocket","jidDecode","useSqliteAuthState"])if(typeof b[nombre]!=="function")throw Error("Falta "+nombre)
if(typeof conectarBaileys!=="function"||typeof qr.toString!=="function")throw Error("Revisar módulos")
const dir=mkdtempSync(join(tmpdir(),"serranos-"))
try{
 const prueba=await b.useSqliteAuthState({dbPath:join(dir,"prueba.sqlite")})
 await prueba.saveCreds()
 await prueba.close()
}finally{rmSync(dir,{recursive:true,force:true})}
console.log("SERRANOS OK - Sin vincular")
NODE
