import {cop,fechaColombia} from "./lib/formato"
import {pagado,instante} from "./operacion.mjs"

export function Turnos({e,r,enviar}){
 return <div className="pila">
 {r.inicio?<p>Montaje {fechaColombia(r.inicio)} · Fin {fechaColombia(r.fin)} · Traslado {r.traslado} min por lado</p>:<p>Disponibilidad protegida todo el día.</p>}
 {r.confirmada&&r.inicio&&<button type="button" className="secundario" onClick={()=>{
  const fecha=s=>new Date(s).toISOString().replace(/[-:]/g,"").split(".")[0]+"Z"
  const cuerpo=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Fiestas//Agenda//ES","BEGIN:VEVENT","UID:"+r.grupo+"-"+r.confirmada+"@"+location.hostname,"DTSTAMP:"+fecha(Date.now()),"DTSTART:"+fecha(instante(r.inicio)),"DTEND:"+fecha(instante(r.fin)),"SUMMARY:Montaje y evento "+r.grupo,"END:VEVENT","END:VCALENDAR",""].join("\r\n")
  const a=document.createElement("a")
  a.href=URL.createObjectURL(new Blob([cuerpo],{type:"text/calendar"}))
  a.download="evento-"+r.grupo+".ics";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }}>Añadir al calendario</button>}
 {r.personas.map(p=>{
  const persona=e.personal.find(v=>v.id===p.id)
  const texto="Hola, "+persona.nombre+". Tienes una tarea para el "+fechaColombia(r.inicio||r.fecha)+". Revisa tu buzón privado y acepta o rechaza el encargo."
  return <article key={p.id} className="panel pila">
   <strong>{persona.nombre} · {p.respuesta}</strong>
   {r.avisar&&<p>WhatsApp · {p.avisos?.at(-1)?.estado==="incierto"?"Verificar chat antes de reenviar":p.avisos?.at(-1)?.estado||(!persona.permiso?"Sin autorización":p.respuesta!=="Pendiente"?"Resuelta":r.limite<Date.now()?"Plazo vencido":"En espera del computador")}</p>}
   {p.respuesta==="Pendiente"&&(persona.celular?<a className="secundario" href={"https://wa.me/"+persona.celular+"?text="+encodeURIComponent(texto)}>Recordar por WhatsApp</a>:<p>Agrega su celular en Equipo para recordarle por WhatsApp.</p>)}
   {r.confirmada&&<details><summary>{p.acordado?"Por pagar "+cop(p.acordado-pagado(p)):"Registrar pago individual"}</summary>
    <p>Pagado {cop(pagado(p))}</p>
    {p.pagos?.map(x=><p key={x.id}>{x.reversa?"Reversión":"Pago"} · {cop(x.monto)} · {x.metodo} · {x.registra} · {new Date(x.fecha).toLocaleDateString("es-CO",{timeZone:"America/Bogota"})}</p>)}
    <form className="pila" onSubmit={async ev=>{
     ev.preventDefault()
     const f=ev.currentTarget,d=Object.fromEntries(new FormData(f))
     if(confirm("¿Registrar "+(d.reversa?"reversión":"pago")+" de "+cop(Number(d.monto))+" para "+persona.nombre+" sobre un total de "+cop(Number(d.acordado))+"?")){
      if(await enviar("pagoEquipo",{personaId:p.id,monto:Number(d.monto),acordado:Number(d.acordado),metodo:d.metodo,registra:d.registra,reversa:!!d.reversa}))f.reset()
     }
    }}>
    <label>Total acordado (COP)<input type="number" name="acordado" min="1" required defaultValue={p.acordado} readOnly={!!p.acordado}/></label>
    <label>Monto de este movimiento<input type="number" name="monto" min="1" required/></label>
    <label>Método<select name="metodo"><option>Efectivo</option><option>Transferencia</option><option>Otro</option></select></label>
    <label>Quién registra<input name="registra" required maxLength={80}/></label>
    {pagado(p)>0&&<label><input name="reversa" type="checkbox"/> Revertir pago</label>}
    <button className="boton">Registrar movimiento</button>
    </form>
   </details>}
  </article>
 })}
 </div>
}
