import {instante} from "../fuente/operacion.mjs"
const utc=ms=>new Date(ms).toISOString().slice(0,19).replace(/[-:]/g,"")+"Z"

// Solo bloques confirmados. No publicar nombres, contactos, lugares, claves ni montos.
export function calendario(e){
 const lineas=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Fiestas//Agenda//ES","CALSCALE:GREGORIAN","X-WR-CALNAME:Serrano - Reservas"]
 for(const r of e.reservas){
  if(!r.confirmada||e.lista.find(m=>m.codigo===r.codigo)?.ejemplo)continue
  lineas.push("BEGIN:VEVENT","UID:"+r.grupo+"-"+r.confirmada+"@fiestas","DTSTAMP:"+utc(r.confirmada),"SUMMARY:Evento "+r.grupo)
  if(r.inicio&&r.fin)lineas.push("DTSTART:"+utc(instante(r.inicio)),"DTEND:"+utc(instante(r.fin)))
  else lineas.push("DTSTART;VALUE=DATE:"+r.fecha.slice(0,10).replaceAll("-",""))
  lineas.push("END:VEVENT")
 }
 return [...lineas,"END:VCALENDAR",""].join("\r\n")
}

// Avisos de asignación y un recordatorio. Nunca enviar enlaces de administración.
export function proximo(e,ahora){
 for(const r of e.reservas){
  if(r.confirmada||!r.avisar||r.limite<=ahora||r.personas.some(x=>x.respuesta==="Rechazada"))continue
  for(const p of r.personas){
   const contacto=e.personal.find(x=>x.id===p.id)
   if(!contacto?.permiso||!contacto.celular||p.respuesta!=="Pendiente")continue
   const aviso=p.avisos?.at(-1)
   if(aviso&&(aviso.estado!=="enviado"||p.avisos.length>=2||ahora-aviso.fecha<3600000||r.limite-ahora>7200000))continue
   const fecha=(r.inicio||r.fecha).replace("T"," ")
   return {p,numero:contacto.celular,texto:"Serrano’s · "+(aviso?"Recordatorio":"Nueva tarea")+" para el "+fecha+" (Colombia).\n"+p.tareas.join("\n").slice(0,1200)+"\nResponde ACEPTO "+p.tarea.slice(0,8)+" o RECHAZO "+p.tarea.slice(0,8)+". Para dejar de recibir avisos escribe BAJA."}
  }
 }
}
