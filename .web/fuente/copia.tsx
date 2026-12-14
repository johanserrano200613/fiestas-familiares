import {useState} from "react"
import {api,sitio,hoy} from "./api"
import {base64,llave,sellar} from "./cifrado.mjs"

export function Copia(){
 const [estado,informar]=useState(""),[ocupado,bloquear]=useState(false)
 async function leer(ruta,archivo=false){
  try{return await api(ruta,undefined,archivo)}
  catch(err){
   if(err.message!=="Espera un minuto e intenta de nuevo.")throw err
   informar("Pausa de un minuto para continuar la descarga. Mantén abierta esta página.")
   await new Promise(r=>setTimeout(r,61000))
   return api(ruta,undefined,archivo)
  }
 }
 async function descargar(ev){
  ev.preventDefault()
  const form=ev.currentTarget,datos=new FormData(form)
  if(datos.get("clave")!==datos.get("repetida"))return informar("Las contraseñas no coinciden.")
  bloquear(true)
  try{
   informar("Preparando copia…")
   const fecha=datos.get("fecha")
   const e=fecha?await leer("/historial?fecha="+fecha):await api(),salt=crypto.getRandomValues(new Uint8Array(16))
   const k=await llave(datos.get("clave"),salt)
   const partes=["fiestas1 "+base64(salt)+"\n",await sellar(k,0,{sitio,e})+"\n"]
   let n=0
   for(const m of e.lista){
    informar("Guardando versión "+(++n)+" de "+e.lista.length)
    const r=await leer("/"+m.codigo+"?copia=1")
    if(!m.borrador){
     for(const campo of ["pdf","interno"]){
      const archivo=await leer("/"+m.codigo+"?original="+campo,true)
      r[campo]=base64(new Uint8Array(await archivo.arrayBuffer()))
     }
    }
    partes.push(await sellar(k,n,r)+"\n")
   }
   if(!fecha&&(await leer("")).revision!==e.revision)throw Error("Hubo cambios durante la copia. Vuelve a intentarlo.")
   const a=document.createElement("a")
   a.href=URL.createObjectURL(new Blob(partes,{type:"application/octet-stream"}))
   a.download=sitio+"-"+(fecha||hoy())+".fiestas"
   a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),60000)
   form.reset()
   informar("Copia preparada. Comprueba la descarga y guarda la contraseña por separado.")
  }catch(err){informar(err.message)}finally{bloquear(false)}
 }
 return <details className="panel"><summary>Copia de seguridad</summary>
 <form className="pila" onSubmit={descargar}>
 <p>Incluye los datos guardados del negocio y los PDF. Usa una contraseña exclusiva. Sin ella no podrás restaurar la copia.</p>
 <p>Se conserva el último cambio de cada día durante 30 días en este servidor. Descarga una copia externa para protegerte si falla el alojamiento.</p>
 <label>Fecha anterior (vacía para la versión actual)<input name="fecha" type="date" max={hoy()}/></label>
 <label>Contraseña de la copia (12 caracteres o más)<input name="clave" type="password" autoComplete="new-password" required minLength={12}/></label>
 <label>Repetir contraseña<input name="repetida" type="password" autoComplete="new-password" required minLength={12}/></label>
 <button disabled={ocupado} className="boton">Descargar copia cifrada</button><p role="status">{estado}</p>
 </form></details>
}
