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
cp .web/pc/sesion-android.mjs "$destino/scripts/"
# Adaptar solo la copia de Android. El servidor Linux conserva su controlador.
node --input-type=module - "$destino" <<'NODE'
import {readFileSync,writeFileSync} from "node:fs"
const original=readFileSync("scripts/baileys-avisos.ts","utf8")
const linea="const auth=await useSqliteAuthState({dbPath:ruta});"
if(!original.includes(linea))throw Error("El conector cambió. Revisa la adaptación antes de continuar.")
writeFileSync(process.argv[2]+"/scripts/baileys-avisos.ts",original.replace(linea,'const auth=(await import("./sesion-android.mjs")).sesionAndroid(ruta,await import("baileys"));'))
NODE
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
import {sesionAndroid} from "./scripts/sesion-android.mjs"
import assert from "node:assert/strict"
import qr from "qrcode"
import {conectarBaileys} from "./scripts/baileys-avisos.ts"
import {mkdtempSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
for(const nombre of ["makeWASocket","jidDecode","initAuthCreds"])if(typeof b[nombre]!=="function")throw Error("Falta "+nombre)
if(typeof conectarBaileys!=="function"||typeof qr.toString!=="function")throw Error("Revisar módulos")
const dir=mkdtempSync(join(tmpdir(),"serranos-"))
try{
 const ruta=join(dir,"prueba.sqlite")
 const prueba=sesionAndroid(ruta,b)
 const numero=prueba.state.creds.registrationId
 await prueba.state.keys.set({session:{test:Buffer.from([1,2,3])}})
 await prueba.saveCreds()
 prueba.close()
 const reabierta=sesionAndroid(ruta,b)
 assert.equal(reabierta.state.creds.registrationId,numero)
 const fila=await reabierta.state.keys.get("session",["test"])
 assert.deepEqual(Array.from(fila.test),[1,2,3])
 await reabierta.state.keys.set({session:{test:null}})
 assert.equal((await reabierta.state.keys.get("session",["test"])).test,undefined)
 reabierta.close()
}finally{rmSync(dir,{recursive:true,force:true})}
console.log("SERRANOS OK - Sin vincular")
NODE
