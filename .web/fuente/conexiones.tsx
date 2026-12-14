import {useState} from "react"
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,"0")).join("")
export function Conexiones({e,accion}){
 const [salida,mostrar]=useState({})
 async function configurar(servicio,quitar=false){
  if(e[servicio]&&!confirm("El acceso anterior dejará de funcionar. ¿Continuar?"))return
  const secreto=hex(crypto.getRandomValues(new Uint8Array(32)))
  const clave=quitar?null:hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(secreto)))
  if(await accion({tipo:"conexion",servicio,clave}))mostrar(s=>({...s,[servicio]:quitar?"":servicio==="agenda"?location.origin+"/api/agenda/"+secreto+".ics":secreto}))
 }
 async function vincular(quitar=false){
  if(e.duena&&!confirm("¿Desconectar el WhatsApp actual de coordinación?"))return
  const codigo="vincular "+hex(crypto.getRandomValues(new Uint8Array(8)))
  const huella=quitar?null:hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(codigo)))
  if(await accion({tipo:"asistente",huella}))mostrar(s=>({...s,vinculo:quitar?"":codigo}))
 }
 return <section className="panel pila">
 <h2 className="subtitulo">Conexiones</h2>
 <details><summary>Asistente de WhatsApp · {e.duena?"Vinculado · "+e.duena.slice(-4):"Por vincular"}</summary>
 <div className="pila">
 <p>Primero conecta el computador y la línea secundaria. Desde el celular de coordinación envía el código al número secundario. Permite ver saldos, registrar pagos y repartir tareas al aceptar una cotización.</p>
 <p>Resumen diario desde las 8 a. m. de Colombia. Escribe HOY, COBRAR, PAGAR o AYUDA.</p>
 <button disabled={!e.puente} className="secundario" onClick={()=>vincular()}>Generar código de un solo uso</button>
 {salida.vinculo&&!e.duena&&<label>Válido 10 minutos. No lo compartas. Tras enviarlo, recarga para verificar.<input readOnly value={salida.vinculo}/></label>}
 {(e.duena||e.vinculo)&&<button className="enlace" onClick={()=>vincular(true)}>Desactivar asistente</button>}
 </div></details>
 {["agenda","puente"].map(k=><details key={k}><summary>{k==="agenda"?"Google Calendar":"Computador · WhatsApp y copias"} · {e[k]?"Clave creada":"Sin configurar"}</summary>
 <div className="pila">
 {k==="agenda"?<p>En Google Calendar desde un computador, abre Otros calendarios → + → Desde URL. Pega el enlace privado. Solo muestra fechas confirmadas y números de evento. Google decide cuándo actualizar.</p>:<><p>La clave permite leer copias privadas y procesar avisos. Úsala solo en tu computador. Crear la clave no inicia el programa.</p><a className="enlace" target="_blank" rel="noreferrer" href="https://github.com/johanserrano200613/fiestas-familiares/tree/coordinacion-y-respaldos/.web/pc">Guía de instalación</a></>}
 <button className="secundario" onClick={()=>configurar(k)}>{e[k]?"Reemplazar":"Crear"} {k==="agenda"?"enlace de calendario":"clave del computador"}</button>
 {salida[k]&&<><label>Guárdala ahora. Solo se muestra una vez<textarea readOnly value={salida[k]}/></label><button className="boton" onClick={()=>navigator.clipboard.writeText(salida[k]).catch(()=>alert("Copia el contenido del cuadro manualmente."))}>Copiar</button></>}
 {e[k]&&<button className="enlace" onClick={()=>configurar(k,true)}>Revocar acceso</button>}
 </div></details>)}</section>
}
