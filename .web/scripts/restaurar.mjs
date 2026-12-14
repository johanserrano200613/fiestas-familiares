// Node 24. Restaura en un archivo nuevo, nunca sobre la base en uso.
import {DatabaseSync} from "node:sqlite"
import {readFileSync,writeFileSync,unlinkSync} from "node:fs"
import {createHash} from "node:crypto"
import assert from "node:assert/strict"
import {bytes,llave,abrir} from "../fuente/cifrado.mjs"
const [origen,destino]=process.argv.slice(2)
const [cabecera,...filas]=readFileSync(origen,"utf8").trimEnd().split("\n")
assert(cabecera.startsWith("fiestas1 "))
const k=await llave(readFileSync(0,"utf8").replace(/\r?\n$/,""),bytes(cabecera.slice(9)))
const {sitio,e}=await abrir(k,0,filas[0])
assert(["hermana","tia"].includes(sitio))
assert.equal(filas.length,e.lista.length+1)
writeFileSync(destino,"",{flag:"wx",mode:0o600})
const db=new DatabaseSync(destino)
try{
 db.exec("BEGIN")
 for(const n of ["0000_cotizaciones","0001_entornos"])db.exec(readFileSync(new URL("../drizzle/"+n+".sql",import.meta.url),"utf8"))
 db.prepare("INSERT INTO negocios VALUES(?,?,?)").run(sitio,e.revision,JSON.stringify(e))
 for(let i=1;i<filas.length;i++){
  const r=await abrir(k,i,filas[i]),m=e.lista[i-1]
  assert.equal(r.codigo,m.codigo)
  function pdf(campo,hash){
   if(m.borrador)return null
   const b=bytes(r[campo])
   assert.equal(createHash("sha256").update(b).digest("hex"),hash)
   return b
  }
  db.prepare("INSERT INTO versiones VALUES(?,?,?,?,?,?,?,?)").run(r.codigo,sitio,r.verificador,r.datos,pdf("pdf",r.hash),r.hash,pdf("interno",r.hash_interno),r.hash_interno)
 }
 assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check,"ok")
 db.exec("COMMIT")
 db.close()
 console.log(sitio,e.lista.length,"versiones restauradas")
}catch(error){db.close();unlinkSync(destino);throw error}
