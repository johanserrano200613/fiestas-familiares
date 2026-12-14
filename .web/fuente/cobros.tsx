import {saldo} from "./saldos"
import {cop} from "./lib/formato"
import {hoy} from "./api"

export function Cobrar({e,abrir}){
 const porCobrar=e.lista.filter(m=>m.aceptada&&!m.ejemplo&&saldo(e,m).porCobrar>0)
 .sort((a,b)=>(a.fechaEvento||"z").localeCompare(b.fechaEvento||"z"))
 return <>
 <p className="precio">{cop(porCobrar.reduce((s,m)=>s+saldo(e,m).porCobrar,0))} pendientes</p>
 {porCobrar.map(m=><button className="panel pila" key={m.codigo} onClick={()=>abrir("Cotización",m.codigo)}>
 <b>#{m.grupo} · {m.cliente}</b><span>Saldo {cop(saldo(e,m).porCobrar)}</span>
 <span>{m.fechaEvento?(m.fechaEvento.slice(0,10)<hoy()?"Fecha pasada · ":"Fecha · ")+m.fechaEvento.slice(0,10):"Fecha por acordar"}</span></button>)}
 {!porCobrar.length&&<p>No hay saldos por cobrar en cotizaciones aceptadas.</p>}</>
}
export function Movimientos({e,m,accion}){
 const {lista,anticipo,porCobrar,cobrado}=saldo(e,m)
 const reserva=e.reservas.find(r=>r.codigo===m.codigo)
 const mensaje="Hola, te recordamos el saldo de "+cop(porCobrar)+" de la cotización n.º "+m.grupo+" de "+m.marca+". Si ya pagaste, por favor compártenos el comprobante."
 return <details className="panel"><summary>Pagos · Saldo {cop(porCobrar)}</summary><div className="pila">
 <p>Recibido neto {cop(cobrado)}</p>
 {anticipo>0&&<p>Anticipo {cop(anticipo)} · {reserva.anticipo.metodo} · {reserva.anticipo.recibidoPor} · {new Date(reserva.confirmada).toLocaleDateString("es-CO",{timeZone:"America/Bogota"})}</p>}
 {lista.map(x=><p key={x.id}>{x.tipo==="cobro"?"Abono":"Devolución"} · {cop(x.monto)} · {x.fecha} · {x.metodo} · {x.persona}</p>)}
 <form className="pila" onSubmit={async ev=>{
  ev.preventDefault()
  const f=ev.currentTarget,d=Object.fromEntries(new FormData(f))
  if(confirm("¿Registrar "+(d.clase==="cobro"?"abono":"devolución")+" de "+cop(Number(d.monto))+"? Este registro se conserva.")){
   if(await accion({...d,tipo:"movimiento",codigo:m.codigo,monto:Number(d.monto)}))f.reset()
  }
 }}>
 <label>Movimiento<select name="clase">{porCobrar>0&&<option value="cobro">Abono</option>}{cobrado>0&&<option value="devolucion">Devolución</option>}</select></label>
 <label>Monto en pesos<input required type="number" min="1" inputMode="numeric" name="monto"/></label>
 <label>Fecha<input required type="date" name="fecha" defaultValue={hoy()} max={hoy()}/></label>
 <label>Método<select name="metodo"><option>Efectivo</option><option>Transferencia</option><option>Otro</option></select></label>
 <label>Quién recibe o devuelve<input required maxLength={80} name="persona"/></label>
 <button className="boton">Registrar movimiento</button></form>
 {porCobrar>0&&m.telefono&&<a className="secundario" href={"https://wa.me/"+m.telefono+"?text="+encodeURIComponent(mensaje)}>Recordar saldo por WhatsApp</a>}
 </div></details>
}
