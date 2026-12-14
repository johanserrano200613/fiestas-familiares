import {saldo} from "../fuente/saldos.ts"
import {pagado} from "../fuente/operacion.mjs"

const dia=ms=>new Date(ms-18000000).toISOString().slice(0,10)
const pesos=n=>"$"+n.toLocaleString("es-CO")
const nombre=(e,p)=>e.personal.find(x=>x.id===p.id)?.nombre||"Responsable"
const limpiar=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[¿?¡!]/g,"").trim().replace(/\s+/g," ")
const reales=e=>e.lista.filter(m=>!m.borrador&&!m.archivado&&!m.ejemplo)
const titulo=m=>"#"+m.grupo+" v"+m.version+" · "+m.cliente.replace(/[\r\n]/g," ")+" · "+(m.fechaEvento?.replace("T"," ")||"sin fecha")
const ayuda="Escribe HOY, MAÑANA, AGENDA, COBRAR, PAGAR o COTIZACIONES. Ejemplos:\nCliente confirmó #12\nMe pagaron 200 mil #12 efectivo\nLe pagué a Ana 80.000 #12 transferencia de 120.000\nConfirmar fecha #12\nNO cancela la operación pendiente."
export function resumen(e,modo,ahora){
 const fecha=dia(ahora+(modo==="manana"?86400000:0)),filas=[]
 for(const m of reales(e).filter(x=>x.aceptada).sort((a,b)=>(a.fechaEvento||"z").localeCompare(b.fechaEvento||"z"))){
  const r=e.reservas.find(x=>x.codigo===m.codigo),avisos=[]
  const cuando=m.fechaEvento?.slice(0,10),pendiente=saldo(e,m).porCobrar
  if(modo==="manana"&&cuando!==fecha)continue
  if(modo==="agenda"&&cuando<fecha)continue
  if(!["cobrar","pagar"].includes(modo)){
   if(!r)avisos.push(m.revisionEquipo||"Falta asignar equipo")
   else if(!r.confirmada){
    const faltan=r.personas.filter(p=>p.respuesta!=="Aceptada")
    avisos.push(faltan.length?faltan.map(p=>nombre(e,p)+" · "+(p.respuesta==="Rechazada"?"rechazó":r.limite<ahora?"plazo vencido":p.avisos?.at(-1)?.estado==="incierto"?"revisar chat":"sin responder")).join(", "):"Equipo listo. Falta confirmar fecha")
   }else if(cuando===fecha||modo==="agenda")avisos.push("Fecha confirmada")
  }
  if(pendiente&&(modo==="cobrar"||modo==="hoy"&&(!cuando||cuando<=fecha)))avisos.push("Falta cobrar "+pesos(pendiente))
  if(r?.confirmada&&(modo==="pagar"||modo==="hoy"&&cuando<=fecha))for(const p of r.personas){
   if(!p.acordado)avisos.push("¿Ya le pagaste a "+nombre(e,p)+"? Sin valor registrado")
   else if(p.acordado>pagado(p))avisos.push("Falta pagar a "+nombre(e,p)+" "+pesos(p.acordado-pagado(p)))
  }
  if(avisos.length)filas.push(titulo(m)+"\n"+avisos.join(" · "))
 }
 return fecha+"\n"+(filas.join("\n\n")||"Sin pendientes para esta consulta.")
}
export function informar(e,mensaje){
 if(!e.duena)return
 e.alertasChat=[...(e.alertasChat||[]).slice(-39),{texto:mensaje,fecha:Date.now()}]
}
export function alerta(e,ahora){
 return e.duena&&e.alertasChat?.find(x=>!x.lote&&ahora-x.fecha<86400000)
}
export function diario(e,ahora){
 const hora=new Date(ahora-18000000).getUTCHours()
 if(!e.duena||hora<8||hora>=20||e.ultimoResumen===dia(ahora))return
 return {numero:e.duena,texto:"Buenos días. "+resumen(e,"hoy",ahora).slice(0,3800),fecha:dia(ahora)}
}
const precio=v=>{
 if(!v)return 0
 const n=/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?: mil)?$/.test(v)?Number(v.replaceAll(".","").replace(" mil",""))*(v.endsWith(" mil")?1000:1):0
 return Number.isSafeInteger(n)&&n<=999999999?n:0
}
export async function conversar(e,d,{ahora,azar,hash,ejecutar,repartir}){
 const texto=limpiar(d.texto),telefono=d.numero
 if(!e.duena&&!e.personal.some(p=>p.celular===telefono)&&e.vinculo?.hasta>ahora&&await hash(texto)===e.vinculo.huella){
  e.duena=telefono
  delete e.vinculo
  return "Número de coordinación vinculado. "+ayuda
 }
 if(!e.duena||telefono!==e.duena){
  const personas=e.personal.filter(p=>p.permiso&&p.celular===telefono)
  if(texto==="baja"&&personas.length){for(const p of personas)p.permiso=false;return "Avisos desactivados."}
  const respuesta=/^(acepto|rechazo) ([a-f0-9]{8})$/.exec(texto)
  if(!respuesta||personas.length!==1)return ""
  const tareas=e.reservas.filter(r=>!r.confirmada&&r.avisar&&Date.parse(r.fecha+"-05:00")>ahora).flatMap(r=>r.personas).filter(p=>p.id===personas[0].id&&p.tarea.startsWith(respuesta[2])&&p.respuesta==="Pendiente"&&p.avisos?.length)
  if(tareas.length!==1)return "Esa tarea ya cambió o no está disponible."
  const p=tareas[0]
  p.respuesta=respuesta[1]==="acepto"?"Aceptada":"Rechazada";p.respondida=ahora
  const r=e.reservas.find(x=>x.personas.includes(p))
  if(p.respuesta==="Rechazada")informar(e,"#"+r.grupo+" · "+nombre(e,p)+" rechazó su tarea. Hay que reasignarla.")
  else if(r.personas.every(x=>x.respuesta==="Aceptada"))informar(e,"#"+r.grupo+" · Todo el equipo aceptó. Revisa el anticipo y escribe Confirmar fecha #"+r.grupo+".")
  return "Respuesta registrada. "+p.respuesta
 }
 const id=await hash(telefono+"|"+d.id)
 if(e.procesados?.includes(id))return ""
 const marcar=()=>{e.procesados=[...(e.procesados||[]).slice(-99),id]}
 if(texto==="no"||texto==="cancelar"){delete e.pendienteChat;marcar();return "Operación cancelada."}
 if(/^si(?: |$)/.test(texto)){
  const q=e.pendienteChat
  if(!q||q.hasta<ahora||texto!=="si "+q.pin)return "No hay una operación vigente con ese código. Repite la solicitud."
  const m=e.lista.find(x=>x.codigo===q.codigo)
  if(!m||q.fecha!==dia(ahora)||q.firma!==await hash(JSON.stringify([m,e.reservas.find(r=>r.codigo===m.codigo)])))return "Hubo cambios. Vuelve a consultar antes de confirmar."
  const a=q.accion
  if(a.tipo==="presencial"){
   if(m.revocado||m.vigencia<dia(ahora)||reales(e).some(x=>x.grupo===m.grupo&&(x.version>m.version||x.aceptada)))return "Revisa la versión vigente. No hice cambios."
   m.aceptada=ahora
   e.historial.push({grupo:m.grupo,version:m.version,fecha:ahora,por:"Coordinación por WhatsApp · presencial"})
   await repartir(m)
  }else await ejecutar({...a,codigo:m.codigo})
  delete e.pendienteChat;marcar()
  return "Registrado. "+q.resumen+(a.tipo==="presencial"?"\n"+(m.revisionEquipo||"Tareas asignadas. Falta confirmar la fecha."):"")
 }
 if(/^(hoy|agenda|manana|cobrar|pagar|que tengo hoy|que tengo manana|quien me debe|a quien le debo)$/.test(texto))
  return resumen(e,texto.replace("que tengo ","").replace("quien me debe","cobrar").replace("a quien le debo","pagar"),ahora)
 const lista=reales(e),grupo=texto.match(/#(\d+)\b/)?.[1]
 const opciones=lista.filter(x=>!lista.some(y=>y.grupo===x.grupo&&y.version>x.version))
 const elegir=()=>"Indica el número con # y repite el mensaje.\n"+opciones.slice(0,12).map(titulo).join("\n")
 if(texto==="cotizaciones")return elegir()
 if(!/^(cliente confirmo|confirmar fecha|me pagaron|le pague a)\b/.test(texto))return ayuda
 if(!grupo||texto.split("#").length!==2)return elegir()
 const frase=texto.replace("#"+grupo,"").trim().replace(/\s+/g," ")
 const m=frase==="cliente confirmo"?opciones.find(x=>x.grupo===+grupo):lista.find(x=>x.aceptada&&x.grupo===+grupo)
 if(!m)return "No encontré esa cotización vigente o todavía falta aceptarla. "+elegir()
 const r=e.reservas.find(x=>x.codigo===m.codigo)
 let accion,detalle
 if(frase==="cliente confirmo"){
  if(m.aceptada)return "Ya está aceptada. "+(m.revisionEquipo||"Consulta HOY.")
  if(m.revocado||m.vigencia<dia(ahora))return "Versión vencida o retirada."
  accion={tipo:"presencial"};detalle="Aceptar en persona por "+pesos(m.total)+" y asignar tareas"
 }else if(frase==="confirmar fecha"){
  if(!r||r.confirmada||r.personas.some(p=>p.respuesta!=="Aceptada")||saldo(e,m).cobrado<Math.max(1,m.anticipo))return "Revisa HOY. Se requiere reserva pendiente, equipo de acuerdo y anticipo registrado."
  accion={tipo:"confirmar",monto:0,metodo:"Otro",persona:"Coordinación WhatsApp"};detalle="Confirmar la fecha sin cobrar de nuevo"
 }else{
  const v=/^(me pagaron|le pague a (.+?)) \$?([\d.]+(?: mil)?) (efectivo|transferencia|otro)(?: de \$?([\d.]+(?: mil)?))?$/.exec(frase)
  if(!v||!precio(v[3]))return "Incluye monto exacto y método (efectivo, transferencia u otro).\n"+ayuda
  const monto=precio(v[3]),metodo=v[4][0].toUpperCase()+v[4].slice(1)
  if(!v[2]){
   if(v[5]||monto>saldo(e,m).porCobrar)return "Revisa el saldo de "+pesos(saldo(e,m).porCobrar)
   accion={tipo:"movimiento",clase:"cobro",fecha:dia(ahora),monto,metodo,persona:"Coordinación WhatsApp"}
   detalle="Registrar abono recibido de "+pesos(monto)+" · "+metodo
  }else{
   const personas=r?.personas.filter(p=>limpiar(nombre(e,p))===v[2])||[]
   if(!r?.confirmada||personas.length!==1)return "Revisa la fecha confirmada y el nombre exacto de la persona asignada."
   const p=personas[0],acordado=v[5]?precio(v[5]):p.acordado
   if(!acordado||p.acordado&&p.acordado!==acordado||pagado(p)+monto>acordado)return "Indica el total acordado y revisa el saldo. Ejemplo: le pagué a Ana 80 mil #12 efectivo de 120 mil."
   accion={tipo:"pagoEquipo",personaId:p.id,monto,metodo,acordado,registra:"Coordinación WhatsApp"}
   detalle="Registrar pago a "+nombre(e,p)+" de "+pesos(monto)+" sobre "+pesos(acordado)+" · "+metodo
  }
 }
 const pin=String(1000+parseInt(azar().slice(0,6),16)%9000)
 const resumen=titulo(m)+"\n"+detalle
 e.pendienteChat={codigo:m.codigo,fecha:dia(ahora),firma:await hash(JSON.stringify([m,r])),hasta:ahora+300000,pin,accion,resumen}
 marcar()
 return resumen+"\nResponde SÍ "+pin+" en 5 minutos o NO. Esto no transfiere dinero."
}
