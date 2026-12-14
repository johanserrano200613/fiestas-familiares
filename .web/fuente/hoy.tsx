import {hoy} from "./api"
import {cop,fechaColombia} from "./lib/formato"
import {saldo} from "./saldos"
import {pagado} from "./operacion.mjs"

export function Hoy({e,abrir}){
 const fecha=hoy()
 const trabajos=e.lista.filter(m=>m.aceptada&&!m.ejemplo).sort((a,b)=>(a.fechaEvento||"z").localeCompare(b.fechaEvento||"z"))
 const filas=trabajos.map(m=>{
  const r=e.reservas.find(x=>x.codigo===m.codigo)
  const avisos=[]
  if(m.fechaEvento?.startsWith(fecha))avisos.push("Evento de hoy")
  if(!m.fechaEvento)avisos.push("Sin fecha")
  else if(!r)avisos.push("Falta coordinar")
  else if(!r.confirmada){
   if(r.personas.some(p=>p.respuesta==="Rechazada"))avisos.push("Reasignar personal")
   else if(r.personas.every(p=>p.respuesta==="Aceptada"))avisos.push("Falta confirmar la fecha")
   else avisos.push(r.limite<Date.now()?"Plazo vencido":"Esperando al equipo")
  }
  const pendiente=saldo(e,m).porCobrar
  if(pendiente&&(!m.fechaEvento||m.fechaEvento.slice(0,10)<=fecha))avisos.push("Cobrar "+cop(pendiente))
  if(r?.confirmada&&r.fecha.slice(0,10)<=fecha){
   const pagar=r.personas.reduce((s,p)=>s+(p.acordado||0)-pagado(p),0)
   if(pagar)avisos.push("Pagar al equipo "+cop(pagar))
   if(r.personas.some(p=>!p.acordado))avisos.push("Revisar pagos al equipo")
  }
  return {m,avisos}
 }).filter(f=>f.avisos.length)
 return <>{!filas.length&&<p>Sin pendientes en eventos aceptados.</p>}
 {filas.map(({m,avisos})=><button key={m.codigo} className="panel pila" onClick={()=>abrir("Cotización",m.codigo)}>
 <strong>#{m.grupo} · {m.cliente}</strong>{m.fechaEvento&&<span>{fechaColombia(m.fechaEvento)}</span>}
 <span>{avisos.join(" · ")}</span></button>)}</>
}
