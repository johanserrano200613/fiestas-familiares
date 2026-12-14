import {mkdirSync,readFileSync,writeFileSync,existsSync} from "node:fs"
import {homedir} from "node:os"
import {join} from "node:path"
import {setTimeout as pausa} from "node:timers/promises"
import {respaldo} from "./respaldo.mjs"
import {createInterface} from "node:readline/promises"
import {Writable} from "node:stream"
process.umask(0o077)
const dir=join(homedir(),".serranos-pc"),archivo=join(dir,"config.json"),copias=join(dir,"copias")
mkdirSync(copias,{recursive:true,mode:0o700})
const origen="https://cotizador-serrano-happyday.resetogaming779.chatgpt.site"
const modo=process.argv[2]
if(modo==="configurar"){
 const rl=createInterface({input:process.stdin,output:new Writable({write(_,enc,cb){cb()}}),terminal:true})
 async function pedir(texto){console.log(texto+" (entrada oculta)");return await rl.question("")}
 try{
  const token=(await pedir("Pega la clave del computador")).trim()
  if(!/^[a-f0-9]{64}$/.test(token))throw Error("Clave inválida")
  const numero=(await pedir("Número secundario 573XXXXXXXXX o Enter para solo copias")).trim()
  if(numero&&!/^573\d{9}$/.test(numero))throw Error("Número inválido")
  const clave=await pedir("Contraseña exclusiva para copias, mínimo 16 caracteres")
  if(clave.length<16||clave!==await pedir("Repite la contraseña"))throw Error("Revisa la contraseña")
  writeFileSync(archivo,JSON.stringify({token,numero,clave}),{mode:0o600})
  console.log("Configuración guardada en tu perfil privado. Conserva otra copia de la contraseña.")
 }finally{rl.close()}
 process.exit(0)
}
if(!existsSync(archivo))throw Error("Ejecuta configurar primero")
const {token,numero,clave}=JSON.parse(readFileSync(archivo,"utf8"))
process.env.FIESTAS_BAILEYS_NUMERO=numero
process.env.FIESTAS_BAILEYS_SESION=join(dir,"sesion","auth.sqlite")
async function api(path,d,bin=false){
 const u=new URL("/api/"+path,origen)
 if(!d)u.searchParams.set("respaldo","1")
 const r=await fetch(u,{method:d?"POST":"GET",headers:{Authorization:"Bearer "+token,Origin:origen,"Content-Type":"application/json"},body:d?JSON.stringify(d):undefined,redirect:"error",signal:AbortSignal.timeout(60000)})
 if(!d&&r.status===429){await pausa(65000);return api(path,d,bin)}
 if(!r.ok){console.error("Servidor HTTP",r.status);throw Error("Respuesta web "+r.status)}
 return bin?r.arrayBuffer():r.json()
}
const puente=d=>api("puente",d)
const copiar=()=>respaldo((ruta,bin)=>api("tia"+ruta,null,bin),copias,clave)
async function conectar(qr){
 const {conectarBaileys}=await import("../../scripts/baileys-avisos.ts")
 return conectarBaileys(qr,modo==="codigo"&&!!qr)
}
if(modo==="vincular"||modo==="codigo"){
 if(!numero)throw Error("Configura un número secundario primero")
 const QR=(await import("qrcode")).default
 let conexion
 try{conexion=await conectar(modo==="codigo"?codigo=>{
  if(!process.stdout.isTTY)throw Error("El código solo se muestra en la terminal.")
  console.log("Código privado para WhatsApp Business (no compartir):",codigo)
 }:q=>QR.toString(q,{type:"terminal",small:true}).then(console.log))}
 catch(e){if(!e.message.includes("Reabrir sesión"))throw e;conexion=await conectar()}
 await conexion.cerrar()
 console.log("Número verificado. No se enviaron mensajes.")
}else if(modo==="copia"){
 await copiar();console.log("Copia diaria verificada en "+copias)
}else if(modo==="iniciar"){
 if(!numero)console.log("Solo copias. Falta configurar el número Business.")
 else{
  try{
   const e=await api("tia")
   console.log(e.duena?"Coordinación vinculada. Prueba HOY.":e.vinculo?.hasta>Date.now()?"Código pendiente. Envía el mensaje completo desde el WhatsApp personal.":"Genera un código nuevo en la web.")
  }catch{console.error("No se pudo verificar la conexión con la web.")}
 }
 let conectado,ocupado=false
 async function respaldoDiario(){
  if(ocupado)return
  ocupado=true
  try{await copiar();console.log("Copia del día disponible")}catch{console.error("Fallo de copia. Revisa la conexión, la clave y el disco.")}finally{ocupado=false}
 }
 void respaldoDiario()
 setInterval(respaldoDiario,900000)
 if(numero)for(;;){
  try{
   if(!conectado?.activa()){
    await conectado?.cerrar().catch(()=>{})
    const sesion=await conectar()
    conectado=sesion
    console.log("WhatsApp conectado. Escuchando mensajes privados.")
    sesion.escuchar(async(numero,id,texto)=>{
     const limpio=texto.trim().replace(/[\u200B-\u200F\uFEFF]/g,"")
     const mensaje=/^[a-f0-9]{16}$/i.test(limpio)?"vincular "+limpio:limpio
     const resultado=await puente({tipo:"mensaje",numero,id,texto:mensaje})
     if(!resultado.respuesta){console.log("Sin respuesta de la web. Comprueba si el código venció, el número está autorizado o el mensaje se repitió.");return}
     console.log("La web respondió. Enviando por WhatsApp…")
     await sesion.enviar(numero,resultado.respuesta)
     console.log("Respuesta enviada.")
    })
   }
   if((await puente({tipo:"consultar"})).pendiente){
    const aviso=await puente({tipo:"tomar"})
    if(aviso.lote){
     await conectado.enviar(aviso.numero,aviso.texto)
     await puente({tipo:"resultado",lote:aviso.lote,estado:"enviado"})
    }
   }
  }catch{
   console.error("Revisa conexión y estado de envío en la web. No se repite un envío incierto.")
   await conectado?.cerrar().catch(()=>{});conectado=null
  }
  await pausa(30000)
 }
}else throw Error("Usa configurar, codigo, vincular, copia o iniciar")
