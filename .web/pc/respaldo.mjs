import {base64,llave,sellar} from "../fuente/cifrado.mjs"
import {existsSync,mkdtempSync,writeFileSync,appendFileSync,renameSync,rmSync,readdirSync} from "node:fs"
import {join} from "node:path"
import {fileURLToPath} from "node:url"
import {execFileSync} from "node:child_process"
import {tmpdir} from "node:os"
export const fecha=()=>new Date(Date.now()-18000000).toISOString().slice(0,10)
export async function respaldo(leer,dir,clave){
 const hoy=fecha(),fin=join(dir,"serranos-"+hoy+".fiestas")
 if(existsSync(fin))return
 if(clave.length<16)throw Error("Contraseña demasiado corta")
 const e=await leer(""),salt=crypto.getRandomValues(new Uint8Array(16)),k=await llave(clave,salt)
 const tmp=mkdtempSync(join(tmpdir(),"serranos-"))
 const archivo=fin+"."+crypto.randomUUID()+".tmp"
 try{
  writeFileSync(archivo,"fiestas1 "+base64(salt)+"\n"+await sellar(k,0,{sitio:"tia",e})+"\n",{mode:0o600,flag:"wx"})
  let i=0
  for(const m of e.lista){
   const r=await leer("/"+m.codigo+"?copia=1")
   if(!m.borrador)for(const c of ["pdf","interno"])r[c]=base64(new Uint8Array(await leer("/"+m.codigo+"?original="+c,true)))
   appendFileSync(archivo,await sellar(k,++i,r)+"\n")
  }
  // Verificar restaurando la copia entera antes de publicar el archivo.
  execFileSync(process.execPath,[fileURLToPath(new URL("../scripts/restaurar.mjs",import.meta.url)),archivo,join(tmp,"prueba.sqlite")],{input:clave,stdio:"pipe"})
  renameSync(archivo,fin)
  const corte=new Date(Date.parse(hoy)-29*86400000).toISOString().slice(0,10)
  for(const f of readdirSync(dir))if(/^serranos-\d{4}-\d\d-\d\d\.fiestas$/.test(f)&&f.slice(9,19)<corte)rmSync(join(dir,f))
 }finally{rmSync(tmp,{recursive:true,force:true});rmSync(archivo,{force:true})}
}
