import {useState,useEffect} from "react"
import {cop,fechaColombia} from "./lib/formato"
import {api,sitio} from "./api"

export function Cliente(){
 const [v,ver]=useState(null),[resultado,informar]=useState("")
 const [ocupado,bloquear]=useState(false)
 async function aceptar(){
  if(!confirm("¿Aceptas la cotización n.º "+v.grupo+" · versión "+v.version+" por "+cop(v.total)+"? Esto no reserva fecha ni registra pagos."))return
  bloquear(true)
  try{
   const {grupo,version,total}=v
   const r=await fetch(ruta,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({grupo,version,total,confirmo:true})})
   const datos=await r.json()
   if(!r.ok||!datos.ok)throw Error(datos.error||"Recarga el enlace y verifica su estado.")
   ver({...v,estado:"Aceptada",disponible:false})
  }catch(error){alert(error.message)}finally{bloquear(false)}
 }
 const ruta="/api"+location.pathname
 useEffect(()=>{fetch(ruta).then(r=>r.ok?r.json():false).then(ver).catch(()=>ver(false))},[])
 if(!v)return <main>{v===null?"Buscando cotización…":"Enlace inválido, vencido o retirado. Pide uno nuevo al negocio."}</main>
 async function comprobar(e){
  const archivo=e.target.files[0]
  if(!archivo)return
  if(archivo.size>25000000)return informar("Archivo demasiado grande.")
  const suma=await crypto.subtle.digest("SHA-256",await archivo.arrayBuffer())
  const valor=Array.from(new Uint8Array(suma),b=>b.toString(16).padStart(2,"0")).join("")
  informar(v.huellas.includes(valor)?"El archivo coincide con el PDF emitido.":"El archivo no coincide. Consulta al negocio antes de pagar.")
 }
 return <main><article className="panel pila">
  <strong>{v.nombre}</strong>
  <h1 className="titulo">Cotización N.º {v.grupo} · v{v.version}</h1>
  <p>{v.estado} · {new Date(v.creado).toLocaleDateString("es-CO",{timeZone:"America/Bogota"})}</p>
  <p className="precio">Total {cop(v.total)}</p><p>Válida hasta {fechaColombia(v.vigencia)}</p>
  {v.ejemplo&&<p className="aviso">Precios de ejemplo · Sin validez comercial</p>}
  {sitio==="c"&&<a href={ruta+"?pdf=1"} className="boton">Ver o descargar PDF</a>}
  {sitio==="c"&&v.disponible&&<><button disabled={ocupado} className="secundario" onClick={aceptar}>Aceptar cotización · {cop(v.total)}</button><p>La aceptación no reserva fecha ni registra pagos.</p></>}
  {sitio==="c"&&v.estado==="Aceptada"&&<p role="status">Aceptación registrada. Acuerda la reserva directamente con el negocio.</p>}
  {sitio==="c"&&!v.disponible&&!v.ejemplo&&v.estado!=="Aceptada"&&<p>Consulta al negocio por la versión vigente.</p>}
  {v.huellas&&<details><summary>Comprobar mi PDF</summary><p>El archivo se comprueba en tu dispositivo.</p><input type="file" accept="application/pdf" onChange={comprobar}/><p role="status">{resultado}</p></details>}
 </article></main>
}
export function Tareas(){
 const [v,ver]=useState(null),[error,avisar]=useState("")
 async function actualizar(d?){try{ver(await api("",d));avisar("")}catch(e){avisar(e.message)}}
 useEffect(()=>{actualizar();const t=setInterval(()=>{if(!document.hidden)actualizar()},30000);return ()=>clearInterval(t)},[])
 return <main className="pila"><h1 className="titulo">Mis tareas · {v?.nombre}</h1>
 {error&&<p className="error">{error}</p>}{v&&!v.tareas.length&&"No hay tareas."}
 {v?.tareas.map(t=><article key={t.tarea} className="panel pila"><strong>{fechaColombia(t.fecha)} · {t.lugar}</strong>
 {t.inicio&&<p>Montaje {fechaColombia(t.inicio)} · Fin {fechaColombia(t.fin)}</p>}
 {t.tareas.map((linea,i)=><p key={i}>{linea}</p>)}
 {t.respuesta==="Pendiente"?<><p>Responde antes de {new Date(t.limite).toLocaleString("es-CO",{timeZone:"America/Bogota"})}</p>
 {["Aceptada","Rechazada"].map((respuesta,i)=><button key={respuesta} className={i?"secundario":"boton"} onClick={()=>actualizar({tarea:t.tarea,respuesta})}>{i?"Rechazar":"Aceptar"}</button>)}</>:<p>{t.respuesta} · {t.confirmada?"Fecha confirmada":"Fecha pendiente"}</p>}</article>)}</main>
}
