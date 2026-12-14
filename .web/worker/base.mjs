import {conversar,diario,informar,alerta} from "./asistente.mjs"
import {calendario,proximo} from "./enlaces.mjs"
import {colision,instante,pagado} from "../fuente/operacion.mjs"
import {saldo} from "../fuente/saldos.ts"
import {catalogoHappy} from "./semilla.js"
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY"}
const json=(obj,status=200)=>Response.json(obj,{status,headers})
const entero=(n,max=999999999)=>Number.isInteger(n)&&n>=0&&n<=max
const texto=(s,max)=>typeof s==="string"&&s.trim()&&s.length<=max
const momento=()=>Date.now()
const dia=86400000
const limite=new Map()
function permitido(request,escribir){
 const ahora=Math.floor(momento()/60000)
 const id=(request.headers.get("CF-Connecting-IP")||"local")+escribir
 if(limite.size>10000)limite.clear()
 const actual=limite.get(id)
 if(!actual||actual.ahora!==ahora){limite.set(id,{ahora,n:1});return true}
 return ++actual.n<=(escribir?30:120)
}
function validar(d){
 if(!d||typeof d.equipo!=="boolean"||!Array.isArray(d.lineas)||!d.lineas.length||d.lineas.length>50)return
 if(!entero(d.anticipo)||!entero(d.descuento)||typeof d.vigencia!=="string"||!/^\d{4}-\d\d-\d\d$/.test(d.vigencia)||!Number.isFinite(Date.parse(d.vigencia))||new Date(d.vigencia).toISOString().slice(0,10)!==d.vigencia)return
 const lineas=[]
 let total=-d.descuento
 for(const l of d.lineas){
  if(!l||!texto(l.descripcion,100)||!texto(l.unidad,30)||!texto(l.incluye,800)||!entero(l.cantidad,10000)||!l.cantidad||!entero(l.precioCobrado))return
  const {descripcion,unidad,incluye,cantidad,precioCobrado}=l
  lineas.push({descripcion,unidad,incluye,cantidad,precioCobrado})
  total+=cantidad*precioCobrado
 }
 if(total<d.anticipo)return
 return {equipo:d.equipo,vigencia:d.vigencia,anticipo:d.anticipo,descuento:d.descuento,lineas}
}
import {llaves} from "./llaves.js"
import {inicial} from "./semilla.js"
import {generarPDF} from "./pdf.ts"
import {evaluar} from "../fuente/lib/costos.ts"

const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("")
const azar=()=>hex(crypto.getRandomValues(new Uint8Array(16)))
const hash=async bytes=>hex(await crypto.subtle.digest("SHA-256",typeof bytes==="string"?new TextEncoder().encode(bytes):bytes))
const exigir=(cond,mensaje="Revisa los datos.")=>{if(!cond)throw Object.assign(new Error(mensaje),{name:"Validacion"})}
const recurso=ruta=>globalThis.recursosWeb[ruta][1]
async function leer(db,id){
 const dato=await db.prepare("SELECT revision,estado FROM negocios WHERE id=?").bind(id).first()
 if(!dato){
  await db.prepare("INSERT OR IGNORE INTO negocios VALUES (?,0,?)").bind(id,JSON.stringify(inicial(id==="tia"))).run()
  return leer(db,id)
 }
 const e={...JSON.parse(dato.estado),revision:dato.revision}
 if(id==="hermana"){
  catalogoHappy(e)
  // Respetar cualquier descripción personalizada del catálogo.
  for(const s of e.catalogo){
   if(s.incluye!==s.nombre)continue
   const detalles=["Centro de mesa con globo encapsulado y mensaje personalizado.","Encapsulado con mensaje personalizado y tres globos con helio.","Centro de mesa con base para números.","Centro de mesa con globo metálico personalizado.","Globo burbuja personalizado con globos en su interior."]
   if(s.id>=101&&s.id<=105)s.incluye=detalles[s.id-101]
   if(s.id>=106&&s.id<=110)s.incluye="Ramo de "+s.nombre.toLowerCase()+"."
   if(s.id===111)s.incluye="Decoración personalizada para el espacio de fotografías."
  }
 }
 return e
}
// La escritura y el documento inmutable se guardan juntos, solo con la revisión vigente.
async function guardar(db,id,e,archivo){
 const rev=e.revision++
 const estado=JSON.stringify(e)
 exigir(new TextEncoder().encode(estado).length<1700000,"Capacidad del negocio agotada. Contacta con administración.")
 // Conservar la última revisión diaria durante 30 días sin duplicar PDF inmutables.
 const fecha=new Date(Date.now()-5*3600000)
 const prefijo="historial:"+id+":"
 const clave=prefijo+fecha.toISOString().slice(0,10)
 const corte=prefijo+new Date(fecha.getTime()-29*dia).toISOString().slice(0,10)
 const operaciones=[
  db.prepare("INSERT OR REPLACE INTO negocios SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM negocios WHERE id=? AND revision=?)").bind(clave,e.revision,estado,id,rev),
  db.prepare("DELETE FROM negocios WHERE id LIKE ? AND id<?").bind(prefijo+"%",corte)
 ]
 if(archivo)operaciones.push(db.prepare("INSERT INTO versiones SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM negocios WHERE id=? AND revision=?)").bind(...archivo,id,rev))
 operaciones.push(db.prepare("UPDATE negocios SET revision=revision+1,estado=? WHERE id=? AND revision=?").bind(estado,id,rev))
 const resultados=await db.batch(operaciones)
 exigir(resultados.at(-1).meta.changes===1,"La información cambió en otro dispositivo. Recarga para continuar.")
 return json(e)
}

function sinCruces(e,r){
 const choque=e.reservas.find(x=>x.codigo!==r.codigo&&!x.personas.some(p=>p.respuesta==="Rechazada")&&colision(x,r))
 exigir(!choque,"Cruce de personal o equipo con la cotización n.º "+choque?.grupo+". Revisa la agenda.")
}
function validarHorario(r){
 const fechaValida=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)&&Number.isFinite(instante(v))&&new Date(instante(v)-18000000).toISOString().slice(0,16)===v
 exigir(entero(r.traslado,1440),"Revisa el traslado.")
 if(!r.inicio&&!r.fin&&!r.traslado)return
 exigir(fechaValida(r.inicio)&&fechaValida(r.fin)&&r.inicio<=r.fecha&&r.fin>r.fecha,"Indica montaje antes del evento y final después del evento.")
}
async function emitir(db,id,e,d,origin){
 const equipo=id==="tia"
 const v=validar({...d,equipo})
 exigir(v&&texto(d.cliente,100)&&(!d.telefono||/^573\d{9}$/.test(d.telefono)),"Revisa cliente, celular, vigencia, importes y servicios.")
 exigir(!d.fechaEvento||(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(d.fechaEvento)&&Number.isFinite(Date.parse(d.fechaEvento))))
 const prev=e.lista.find(l=>l.codigo===d.origen)
 exigir(!d.origen||prev,"Versión no disponible.")
 const grupo=prev?.grupo??e.siguiente++
 const version=prev?Math.max(...e.lista.filter(x=>x.grupo===grupo).map(x=>x.version))+1:1
 const codigo=azar(),qr=azar(),creado=Date.now()
 let ejemplo=false
 const lineas=v.lineas.map((l,i)=>{
  const f=d.lineas[i]
  const s=e.catalogo.find(x=>x.id===f.servicioId)
  exigir(f.servicioId===null||s?.activo,"Un servicio ya no está activo.")
  const base=s?(s.precioBase??Number(f.precioBase)):null
  exigir(!s||(f.precioBase!==""&&entero(base)&&base===Number(f.precioBase)),"Revisa el precio base del catálogo.")
  if(s?.ejemplo)ejemplo=true
  const minimo=s?.minimo??null,maximo=s?.maximo??null
  return {...l,servicioId:s?.id??null,precioBase:base,minimo,maximo,fueraDeRango:(minimo!==null&&l.precioCobrado<minimo)||(maximo!==null&&l.precioCobrado>maximo)}
 })
 const total=lineas.reduce((a,l)=>a+l.cantidad*l.precioCobrado,0)-v.descuento
 const analisis=evaluar(lineas,e.catalogo,total)
 const borrador=d.operacion==="guardar"
 exigir(!equipo||borrador||!ejemplo,"Actualiza los precios de ejemplo del catálogo antes de emitir.")
 exigir(borrador||total>analisis.costo,"El precio no cubre los costos con utilidad. Ajusta el precio o guarda un borrador.")
 const datos={...v,lineas,cliente:d.cliente,telefono:d.telefono||"",fechaEvento:d.fechaEvento||null,lugar:String(d.lugar||"").slice(0,200),analisis}
 const meta={serviciosUsados:[...new Set(lineas.map(l=>l.servicioId).filter(Boolean))],codigo,grupo,version,cliente:d.cliente,telefono:datos.telefono,total,fechaEvento:datos.fechaEvento,vigencia:v.vigencia,creado,borrador,ejemplo,anticipo:d.anticipo,marca:e.marca.nombre}
 if(prev?.borrador)prev.archivado=true
 e.lista.unshift(meta)
 let pdf=null,interno=null
 if(!borrador){
  const marca={...e.marca}
  if(ejemplo)marca.actividad="PRECIOS DE EJEMPLO · Sin validez comercial"
  const base={...datos,marca,recurso,cotizacionId:grupo,numero:version,emitida:new Date(creado)}
  const cert={enlace:origin+"/verificar/"+qr,codigoCorto:qr.slice(0,12).toUpperCase()}
  pdf=Uint8Array.from(await generarPDF({...base,cliente:"",telefono:"",fechaEvento:null,lugar:""},cert)).buffer
  interno=Uint8Array.from(await generarPDF({...base,telefono:datos.telefono?"+"+datos.telefono:""},cert)).buffer
  exigir(pdf.byteLength+interno.byteLength<1800000,"Reduce el tamaño de las imágenes del negocio.")
 }
 return guardar(db,id,e,[codigo,id,qr,JSON.stringify(datos),pdf,pdf?await hash(pdf):null,interno,interno?await hash(interno):null])
}
// La aceptación se conserva incluso si hace falta corregir la asignación.
async function repartir(db,e,m){
 if(!e.duena||!e.puente||m.ejemplo||e.reservas.some(r=>r.codigo===m.codigo))return
 try{
  const row=await db.prepare("SELECT datos FROM versiones WHERE codigo=? AND negocio=?").bind(m.codigo,"tia").first()
  const asignados=JSON.parse(row.datos).lineas.map(l=>{
   const s=e.catalogo.find(x=>x.id===l.servicioId&&x.activo)
   exigir(s&&!s.ejemplo&&s.personas!==null,"Revisa el catálogo o asigna manualmente la línea libre.")
   const ids=s.personas===0?[]:s.responsables
   exigir(ids?.length===s.personas&&ids.every(id=>e.personal.some(p=>p.id===id&&p.permiso&&p.celular)),"Revisa responsables, celulares y permisos.")
   return ids
  })
  await accion(db,"tia",e,{tipo:"solicitar",revision:e.revision,codigo:m.codigo,asignados,avisar:true},"",true)
 }catch(err){
  if(err.name!=="Validacion")throw err
  m.revisionEquipo=err.message
 }
}
async function accion(db,id,e,d,origin,interna=false){
 exigir(d.revision===e.revision,"Cambios en otro dispositivo. Recarga la página.")
 const tipo=d.tipo, tia=id==="tia"
 if(tipo==="emitir")return emitir(db,id,e,d,origin)
 const m=e.lista.find(x=>x.codigo===d.codigo&&!x.archivado)
 const reserva=e.reservas.find(x=>x.codigo===d.codigo)
 const nuevo=()=>Date.now()
 if(tipo==="asistente"&&tia){
  exigir(e.puente||!d.huella,"Configura la clave del computador primero.")
  exigir(!d.huella||/^[a-f0-9]{64}$/.test(d.huella))
  e.duena=null;e.pendienteChat=null;e.alertasChat=[];e.vinculo=d.huella?{huella:d.huella,hasta:Date.now()+600000}:null
 }else if(tipo==="conexion"&&tia){
  exigir(["agenda","puente"].includes(d.servicio)&&(!d.clave||/^[a-f0-9]{64}$/.test(d.clave)))
  e[d.servicio]=d.clave||null
  if(d.servicio==="puente"){e.duena=null;e.vinculo=null;e.pendienteChat=null;e.alertasChat=[]}
 }else if(tipo==="renovar"){exigir(/^[a-f0-9]{64}$/.test(d.huella));e.acceso=d.huella}
 else if(tipo==="marca"){
  const a=d.marca
  exigir(texto(a.nombre,70)&&a.condiciones.length<=600&&a.contacto.length<=120&&a.actividad.length<=90)
  exigir(a.margen===null||entero(a.margen,99))
  for(const campo of ["logo","sello","firma"])exigir(!a[campo]||(/^data:image\/(png|jpeg);base64,/.test(a[campo])&&a[campo].length<190000),"Revisa el tamaño y formato de las imágenes.")
  e.marca=a
 }else if(tipo==="personal"&&tia){
  exigir(texto(d.nombre,60)&&!e.personal.some(p=>p.nombre.toLowerCase()===d.nombre.toLowerCase()),"Nombre vacío o repetido.")
  exigir(!d.celular||d.celular!==e.duena,"Usa otro número para el trabajador.")
  exigir(!d.celular||/^573\d{9}$/.test(d.celular),"Revisa el WhatsApp colombiano.")
  e.personal.push({id:nuevo(),nombre:d.nombre,celular:d.celular||"",clave:azar()})
 }else if(tipo==="celular"&&tia){
  const p=e.personal.find(p=>p.id===d.id)
  exigir(p&&(!d.celular||/^573\d{9}$/.test(d.celular)),"Revisa el celular.")
  exigir(!d.celular||d.celular!==e.duena,"Usa otro número para el trabajador.")
  p.celular=d.celular||""
  p.permiso=!!p.celular&&d.permiso===true
  exigir(!p.permiso||!e.personal.some(q=>q!==p&&q.permiso&&q.celular===p.celular),"El número ya está asignado a otra persona.")
 }else if(tipo==="rotar"&&tia){
  e.personal.find(p=>p.id===d.id).clave=azar()
 }else if(tipo==="servicio"){
  const s=d.servicio
  exigir(texto(s.nombre,100)&&texto(s.categoria,60)&&texto(s.unidad,30)&&texto(s.incluye,800))
  for(const campo of ["precioBase","minimo","maximo","personas","tarifa","horas","costoUnidad"])exigir(s[campo]===null||entero(s[campo]))
  exigir(s.minimo===null||s.maximo===null||s.minimo<=s.maximo,"Revisa el rango de precios.")
  exigir(s.personas<=100&&s.horas<=720,"Revisa el personal y las horas.")
  s.id=s.id||nuevo()
  s.ejemplo=!!s.ejemplo
  e.catalogo=[...e.catalogo.filter(x=>x.id!==s.id),s].sort((a,b)=>a.nombre.localeCompare(b.nombre))
 }else{
  exigir(m,"Cotización no encontrada.")
  if(tipo==="plantilla"){
   const {datos}=await db.prepare("SELECT datos FROM versiones WHERE codigo=? AND negocio=?").bind(m.codigo,id).first()
   const lineas=JSON.parse(datos).lineas.filter(l=>l.servicioId).map(({cantidad,servicioId})=>({cantidad,servicioId}))
   exigir(lineas.length&&texto(d.nombre,70),"Necesitas un nombre y un servicio del catálogo.")
   e.plantillas.push({nombre:d.nombre,id:nuevo(),lineas})
  }else{
   exigir(!m.borrador)
   if(tipo==="movimiento"){
    exigir(m.aceptada&&!m.ejemplo,"Se necesita una cotización aceptada sin precios de ejemplo.")
    const {porCobrar,cobrado}=saldo(e,m)
    const hoy=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota"}).format(new Date())
    exigir(["cobro","devolucion"].includes(d.clase)&&entero(d.monto)&&d.monto>0&&d.monto<=(d.clase==="cobro"?porCobrar:cobrado),"El importe supera el saldo disponible o es inválido.")
    exigir(/^\d{4}-\d{2}-\d{2}$/.test(d.fecha)&&Number.isFinite(Date.parse(d.fecha))&&new Date(d.fecha).toISOString().slice(0,10)===d.fecha&&d.fecha<=hoy,"Revisa la fecha del movimiento.")
    exigir(texto(d.persona,80)&&["Efectivo","Transferencia","Otro"].includes(d.metodo),"Indica quién registra el pago y el método.")
    m.movimientos??=[]
    m.movimientos.push({id:azar(),tipo:d.clase,monto:d.monto,fecha:d.fecha,metodo:d.metodo,persona:d.persona.trim(),registrado:nuevo()})
   }else if(tipo==="enviada")m.enviada=m.enviada||nuevo()
   else if(tipo==="revocar")m.revocado=true
   else if(tipo==="aceptar"){
    exigir(m.enviada,"Primero confirma el envío al cliente.")
    const anterior=e.lista.find(x=>x.grupo===m.grupo&&x.aceptada)
    if(anterior&&anterior!==m){
     exigir(d.reemplaza===anterior.codigo,"Confirma el reemplazo de la versión anterior.")
     exigir(!e.reservas.some(x=>x.codigo===anterior.codigo),"Retira las tareas pendientes antes de cambiar la versión. Las reservas confirmadas quedan protegidas.")
     exigir(saldo(e,anterior).cobrado===0,"La versión anterior tiene pagos. Revisa su saldo antes de reemplazarla.")
     anterior.aceptada=null
    }
    if(!m.aceptada){
     m.aceptada=nuevo()
     e.historial.push({grupo:m.grupo,version:m.version,fecha:m.aceptada,por:id})
    }
   }else if(tia&&m.aceptada){
    if(tipo==="solicitar"&&!reserva){
     exigir(m.fechaEvento&&Date.parse(m.fechaEvento+"-05:00")>nuevo(),"Crea una versión con fecha futura.")
     const row=await db.prepare("SELECT datos FROM versiones WHERE codigo=? AND negocio=?").bind(m.codigo,id).first()
     const datos=JSON.parse(row.datos)
     const equipos=new Set(),grupos=new Map(),asignados=new Map()
     datos.lineas.forEach((l,i)=>{
      const s=e.catalogo.find(x=>x.id===l.servicioId)
      if(s?.equipo)equipos.add(s.equipo.trim().toLowerCase())
      const ids=d.asignados[i]
      exigir(Array.isArray(ids)&&ids.length===(s?.personas??1)&&new Set(ids).size===ids.length,"Verifica cuántas personas necesita cada servicio.")
      if(s){
       const grupo=ids.slice().sort().join()
       exigir(!grupos.has(s.id)||grupos.get(s.id)===grupo,"Usa el mismo personal en servicios repetidos.")
       grupos.set(s.id,grupo)
      }
      for(const persona of ids){
       exigir(e.personal.some(p=>p.id===persona),"Selecciona responsables para cada tarea.")
       const tareas=asignados.get(persona)||[]
       tareas.push(l.cantidad+" × "+l.descripcion+" · "+l.incluye)
       asignados.set(persona,tareas)
      }
     })
     const r={avisar:!!e.puente&&d.avisar===true&&!m.ejemplo,inicio:d.inicio||"",fin:d.fin||"",traslado:d.traslado??0,codigo:m.codigo,grupo:m.grupo,fecha:m.fechaEvento,lugar:datos.lugar,limite:Math.min(nuevo()+dia,Date.parse(m.fechaEvento+"-05:00")),equipos:[...equipos],personas:[...asignados].map(([id,tareas])=>({id,tareas,respuesta:"Pendiente",tarea:azar()}))}
     validarHorario(r)
     if(r.inicio)r.limite=Math.min(r.limite,instante(r.inicio))
     sinCruces(e,r)
     delete m.revisionEquipo
     e.reservas.push(r)
    }else if(tipo==="pagoEquipo"&&reserva?.confirmada){
     const p=reserva.personas.find(p=>p.id===d.personaId)
     exigir(p&&entero(d.monto)&&d.monto>0&&texto(d.registra,80)&&["Efectivo","Transferencia","Otro"].includes(d.metodo),"Revisa el pago y quién lo entrega.")
     exigir(entero(d.acordado)&&d.acordado>0&&(!p.acordado||p.acordado===d.acordado),"Revisa el valor acordado.")
     const neto=pagado(p)+(d.reversa?-d.monto:d.monto)
     exigir(neto>=0&&neto<=d.acordado,"El movimiento supera el pago o lo acordado.")
     p.acordado=d.acordado
     p.pagos??=[]
     p.pagos.push({id:azar(),fecha:nuevo(),monto:d.monto,metodo:d.metodo,registra:d.registra.trim(),reversa:!!d.reversa})
    }else if(tipo==="retirar"&&reserva&&!reserva.confirmada)e.reservas=e.reservas.filter(x=>x!==reserva)
    else if(tipo==="confirmar"&&reserva&&!reserva.confirmada){
     exigir(Date.parse(reserva.fecha+"-05:00")>nuevo()&&reserva.personas.every(p=>p.respuesta==="Aceptada"),"Faltan respuestas del equipo o la fecha ya pasó.")
     sinCruces(e,reserva)
     const previo=saldo(e,m).cobrado
     exigir(d.excepcion?texto(d.autoriza,80)&&!d.monto:entero(d.monto)&&previo+d.monto>=Math.max(1,m.anticipo)&&previo+d.monto<=m.total&&["Efectivo","Transferencia","Otro"].includes(d.metodo),"Revisa monto, método o autorización de excepción.")
     reserva.confirmada=nuevo()
     reserva.anticipo=d.excepcion?{excepcion:d.autoriza}:{monto:d.monto,metodo:d.metodo,recibidoPor:texto(d.persona,80)?d.persona.trim():id}
    }else exigir(false)
   }else exigir(false)
  }
 }
 if(!interna)return guardar(db,id,e)
}
function archivoPDF(bytes,huella,interno=false){
 // D1 devuelve los BLOB como listas de octetos. SQLite local entrega Uint8Array.
 if(typeof bytes==="string"){
   const datos=new Uint8Array(bytes.length/2)
   for(let i=0;i<datos.length;i++)datos[i]=parseInt(bytes.slice(i*2,i*2+2),16)
   bytes=datos
   if(datos[0]===91)bytes=Uint8Array.from(JSON.parse(new TextDecoder().decode(datos)))
   if(datos[0]===74)bytes=Uint8Array.from(atob(new TextDecoder().decode(datos)),c=>c.charCodeAt(0))
 }
 if(Array.isArray(bytes))bytes=Uint8Array.from(bytes)
 return hash(bytes).then(h=>h!==huella?json({},503):new Response(bytes,{headers:{...headers,"Content-Type":"application/pdf","Content-Disposition":(interno?"attachment":"inline")+'; filename="cotizacion.pdf"'}}))
}
function buzon(e,p){
 return {nombre:p.nombre,tareas:e.reservas.flatMap(r=>r.personas.filter(x=>x.id===p.id).map(x=>({id:x.id,tarea:x.tarea,tareas:x.tareas,respuesta:x.respuesta,inicio:r.inicio,fin:r.fin,fecha:r.fecha,lugar:r.lugar,limite:r.limite,confirmada:r.confirmada})))}
}
async function manejar(request,env){
 const {pathname,origin,searchParams}=new URL(request.url)
 const db=env.DB,post=request.method==="POST"
 if(post&&(request.headers.get("origin")!==origin||request.headers.get("content-type")!=="application/json"))return json({},403)
 if(!["HEAD","GET","POST"].includes(request.method))return json({},405)
 if(pathname.startsWith("/api/")){
  if(!permitido(request,post))return json({error:"Espera un minuto e intenta de nuevo."},429)
  if(Number(request.headers.get("content-length"))>1000000)return json({},413)
  const agenda=pathname.match(/^\/api\/agenda\/([a-f0-9]{64})\.ics$/)
  if(agenda&&!post){
   const e=await leer(db,"tia")
   if(e.agenda!==await hash(agenda[1]))return json({},404)
   return new Response(request.method==="HEAD"?null:calendario(e),{headers:{...headers,"Content-Type":"text/calendar; charset=utf-8"}})
  }
  const pub=pathname.match(/^\/api\/(c|verificar)\/([0-9a-f]{32})$/)
  if(pub){
   if(post&&(pub[1]!=="c"||searchParams.has("pdf")))return json({},405)
   const codigo=pub[2], ver=pub[1]==="verificar"
   const row=await db.prepare("SELECT negocio,codigo,hash,hash_interno FROM versiones WHERE "+(ver?"verificador":"codigo")+"=?").bind(codigo).first()
   if(!row){
    if(post)return json({},404)
    if(ver)return json({},404)
    const viejo=await db.prepare("SELECT datos FROM documentos WHERE codigo=? AND creado>=?").bind(codigo,momento()-30*dia).first()
    if(!viejo)return json({},404)
    const d=JSON.parse(viejo.datos)
    if(searchParams.has("pdf")){
     const marca=inicial(d.equipo).marca
     marca.actividad="Documento de prueba · Sin validez comercial"
     const bytes=Uint8Array.from(await generarPDF({...d,marca,recurso,telefono:"",lugar:"",fechaEvento:null,cliente:"Cliente de prueba",emitida:new Date(d.emitida),cotizacionId:d.numero,numero:1})).buffer
     return archivoPDF(bytes,await hash(bytes))
    }
    return json({nombre:d.equipo?"Serrano’s":"Happy Day",grupo:d.numero,version:1,creado:d.emitida,vigencia:d.vigencia,ejemplo:true,total:d.lineas.reduce((n,l)=>n+l.precioCobrado*l.cantidad,0)-d.descuento})
   }
   const e=await leer(db,row.negocio)
   const m=e.lista.find(x=>x.codigo===row.codigo)
   if(!m||m.borrador||(!ver&&m.revocado))return json({},404)
   if(searchParams.has("pdf")){
    if(ver)return json({},404)
    const archivo=await db.prepare("SELECT hex(pdf) AS pdf FROM versiones WHERE codigo=?").bind(codigo).first()
    return archivoPDF(archivo.pdf,row.hash)
   }
   const {grupo,version,total,creado,vigencia,ejemplo}=m
   const hoy=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota"}).format(new Date())
   const estado=m.revocado?"Enlace retirado":m.aceptada?"Aceptada":vigencia<hoy?"Vencida":m.enviada?"Enviada":"Emitida"
   const disponible=!ver&&!ejemplo&&!m.archivado&&!m.aceptada&&vigencia>=hoy&&
    !e.lista.some(x=>x.grupo===grupo&&(x.aceptada||(!x.borrador&&x.version>version)))
   if(post){
    const d=await request.json()
    exigir(d.confirmo===true&&d.grupo===grupo&&d.version===version&&d.total===total,"Revisa los datos antes de aceptar.")
    if(m.aceptada)return json({ok:true})
    exigir(disponible,"Esta versión ya no admite aceptación. Consulta al negocio.")
    m.aceptada=Date.now()
    m.enviada ||= m.aceptada
    e.historial.push({grupo,version,fecha:m.aceptada,por:"Cliente mediante enlace"})
    if(row.negocio==="tia"){
     await repartir(db,e,m)
     informar(e,"El cliente aceptó #"+m.grupo+" v"+m.version+". "+(m.revisionEquipo||"Tareas asignadas. La fecha está pendiente."))
    }
    // Nunca exponer la respuesta privada de guardar en el enlace del cliente.
    await guardar(db,row.negocio,e)
    return json({ok:true})
   }
   return json({disponible,nombre:m.marca,grupo,version,total,creado,vigencia,ejemplo,estado,huellas:[row.hash,row.hash_interno]})
  }
  const token=request.headers.get("authorization")?.replace(/^Bearer /,"")||""
  if(pathname==="/api/tareas"&&/^[a-f0-9]{32}$/.test(token)){
   const e=await leer(db,"tia"),p=e.personal.find(x=>x.clave===token)
   if(!p)return json({},403)
   if(post){
    const d=await request.json()
    const tarea=e.reservas.flatMap(r=>r.personas).find(x=>x.tarea===d.tarea&&x.id===p.id&&x.respuesta==="Pendiente")
    exigir(tarea&&["Aceptada","Rechazada"].includes(d.respuesta),"Esta tarea ya cambió.")
    tarea.respuesta=d.respuesta
    tarea.respondida=Date.now()
    const reserva=e.reservas.find(r=>r.personas.includes(tarea))
    if(tarea.respuesta==="Rechazada")informar(e,"#"+reserva.grupo+" · "+p.nombre+" rechazó su tarea.")
    else if(reserva.personas.every(x=>x.respuesta==="Aceptada"))informar(e,"#"+reserva.grupo+" · Equipo listo. Revisa el anticipo.")
    await guardar(db,"tia",e)
   }
   return json(buzon(e,p))
  }
  if(pathname==="/api/puente"&&post){
   const e=await leer(db,"tia")
   if(!e.puente||e.puente!==await hash(token))return json({},403)
   const d=await request.json()
   if(d.tipo==="mensaje"){
    exigir(/^573\d{9}$/.test(d.numero)&&texto(d.id,160)&&texto(d.texto,500))
    const antes=JSON.stringify(e)
    const respuesta=await conversar(e,d,{ahora:Date.now(),hash,azar,repartir:m=>repartir(db,e,m),
     ejecutar:a=>accion(db,"tia",e,{...a,revision:e.revision},origin,true)})
    if(antes!==JSON.stringify(e))await guardar(db,"tia",e)
    return json({respuesta:respuesta.slice(0,3900)})
   }
   if(d.tipo==="consultar")return json({pendiente:!!(alerta(e,Date.now())||diario(e,Date.now())||proximo(e,Date.now()))})
   if(d.tipo==="tomar"){
    const urgente=alerta(e,Date.now())
    if(urgente){
     urgente.lote=azar()
     urgente.estado="incierto"
     await guardar(db,"tia",e)
     return json({lote:urgente.lote,numero:e.duena,texto:urgente.texto})
    }
    const avisoDia=diario(e,Date.now())
    if(avisoDia){
     e.ultimoResumen=avisoDia.fecha
     e.resumenDia={lote:azar(),estado:"incierto",fecha:Date.now()}
     await guardar(db,"tia",e)
     return json({lote:e.resumenDia.lote,numero:avisoDia.numero,texto:avisoDia.texto})
    }
    const paso=proximo(e,Date.now())
    if(!paso)return json({pendiente:false})
    // Reservar antes de entregar el mensaje. Un fallo ambiguo exige revisión manual.
    const lote=azar()
    paso.p.avisos??=[]
    paso.p.avisos.push({lote,estado:"incierto",fecha:Date.now()})
    await guardar(db,"tia",e)
    return json({lote,numero:paso.numero,texto:paso.texto})
   }
   if(d.tipo==="resultado"){
    exigir(typeof d.lote==="string"&&/^[a-f0-9]{32}$/.test(d.lote))
    const aviso=e.resumenDia?.lote===d.lote?e.resumenDia:e.alertasChat?.find(x=>x.lote===d.lote)??e.reservas.flatMap(r=>r.personas.flatMap(p=>p.avisos||[])).find(a=>a.lote===d.lote)
    exigir(aviso&&aviso.estado==="incierto"&&["enviado","fallido"].includes(d.estado))
    aviso.estado=d.estado
    await guardar(db,"tia",e)
    return json({ok:true})
   }
   return json({},400)
  }
  const id=pathname.split("/")[2]
  if(!["hermana","tia"].includes(id))return json({},403)
  const huella=await hash(token)
  const e=await leer(db,id)
  const copiaPc=id==="tia"&&e.puente===huella&&!post&&searchParams.get("respaldo")==="1"
  if(!copiaPc&&(e.acceso?e.acceso!==huella:llaves[huella]!==id))return json({error:"Abre el enlace privado de tu negocio."},403)
  const codigo=pathname.split("/")[3]
  if(codigo==="historial"&&!post){
   const fecha=searchParams.get("fecha")
   exigir(/^\d{4}-\d{2}-\d{2}$/.test(fecha))
   const row=await db.prepare("SELECT estado FROM negocios WHERE id=?").bind("historial:"+id+":"+fecha).first()
   if(!row)return json({error:"No se guardaron cambios ese día."},404)
   const anterior=JSON.parse(row.estado)
   // Al recuperar un día anterior conservar los accesos vigentes.
   anterior.acceso=e.acceso
   anterior.agenda=e.agenda
   anterior.puente=e.puente
   for(const p of anterior.personal)p.clave=e.personal.find(x=>x.id===p.id)?.clave||azar()
   return json(anterior)
  }
  if(codigo&&!post){
   const m=e.lista.find(x=>x.codigo===codigo)
   if(!m)return json({},404)
   if(searchParams.has("copia")){
    const registro=await db.prepare("SELECT verificador,datos,hash,hash_interno FROM versiones WHERE negocio=? AND codigo=?").bind(id,codigo).first()
    return registro?json({...registro,codigo}):json({},404)
   }
   if(searchParams.get("original")==="pdf"&&!m.borrador){
    const r=await db.prepare("SELECT hex(pdf) AS pdf,hash FROM versiones WHERE negocio=? AND codigo=?").bind(id,codigo).first()
    return archivoPDF(r.pdf,r.hash)
   }
   if((searchParams.has("pdf")||searchParams.get("original")==="interno")&&!m.borrador){
    const r=await db.prepare("SELECT hex(interno) AS interno,hash_interno FROM versiones WHERE negocio=? AND codigo=?").bind(id,codigo).first()
    return archivoPDF(r.interno,r.hash_interno,true)
   }
   const r=await db.prepare("SELECT datos FROM versiones WHERE negocio=? AND codigo=?").bind(id,codigo).first()
   return json(JSON.parse(r.datos))
  }
  return post?accion(db,id,e,await request.json(),origin):json(e)
 }
 if(post)return json({},405)
 const archivos=globalThis.recursosWeb
 const ruta=/^\/(?:hermana|tia|tareas|c\/[^/]+|verificar\/[^/]+)?\/?$/.test(pathname)?"/index.html":pathname
 if(!Object.hasOwn(archivos,ruta))return json({},404)
 const [tipo,datos]=archivos[ruta]
 const bytes=Uint8Array.from(atob(datos),c=>c.charCodeAt(0))
 return new Response(request.method==="HEAD"?null:bytes,{headers:{...headers,"Content-Type":tipo,"Content-Security-Policy":"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}})
}
export default {async fetch(request,env){
 try{return await manejar(request,env)}catch(error){
  if(error.name==="Validacion")return json({error:error.message},400)
  console.error("Error interno",error.name,String(error.message).slice(0,110))
  return json({error:"No se pudo completar la operación. Recarga y revisa Guardadas."},500)
 }
}}
