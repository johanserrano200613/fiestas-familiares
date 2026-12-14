// Android: usar el SQLite integrado en Node 24 sin compilar extensiones nativas.
import {DatabaseSync} from "node:sqlite"
import {chmodSync} from "node:fs"

export function sesionAndroid(ruta,{BufferJSON,initAuthCreds,proto}){
 const db=new DatabaseSync(ruta)
 try{
  chmodSync(ruta,0o600)
  db.exec("PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS sesion_android(tipo TEXT, id TEXT, dato TEXT NOT NULL, PRIMARY KEY(tipo,id))")
  const buscar=db.prepare("SELECT dato FROM sesion_android WHERE tipo=? AND id=?")
  const guardar=db.prepare("INSERT OR REPLACE INTO sesion_android VALUES(?,?,?)")
  const borrar=db.prepare("DELETE FROM sesion_android WHERE tipo=? AND id=?")
  function leer(tipo,id){
   const fila=buscar.get(tipo,id)
   if(!fila)return undefined
   const valor=JSON.parse(fila.dato,BufferJSON.reviver)
   return tipo==="app-state-sync-key"?proto.Message.AppStateSyncKeyData.fromObject(valor):valor
  }
  function escribir(tipo,id,valor){
   if(valor==null)borrar.run(tipo,id)
   else guardar.run(tipo,id,JSON.stringify(valor,BufferJSON.replacer))
  }
  const creds=leer("cuenta","actual")??initAuthCreds()
  const keys={
   async get(tipo,ids){
    const salida=Object.create(null)
    for(const id of ids){
     const valor=leer(tipo,id)
     if(valor!==undefined)salida[id]=valor
    }
    return salida
   },
   async set(datos){
    db.exec("BEGIN IMMEDIATE")
    try{
     for(const [tipo,grupo] of Object.entries(datos))
      for(const [id,valor] of Object.entries(grupo))escribir(tipo,id,valor)
     db.exec("COMMIT")
    }catch(error){db.exec("ROLLBACK");throw error}
   },
   async clear(){db.exec("DELETE FROM sesion_android WHERE tipo <> 'cuenta'")}
  }
  return {state:{creds,keys},async saveCreds(){escribir("cuenta","actual",creds)},close(){db.close()}}
 }catch(error){db.close();throw error}
}
