import {Conexiones} from "./conexiones"
import {Hoy} from "./hoy"
import {Copia} from "./copia"
import {Cobrar,Movimientos} from "./cobros"
import {comercial,duplicar} from "./comercial.mjs"
import {createRoot} from "react-dom/client"
import {useState,useEffect,useRef} from "react"
import {FormularioCotizacion} from "./app/cotizaciones/formulario"
import {cop,fechaColombia} from "./lib/formato"
import {sitio,equipo,api,enviar,salir,hoy} from "./api"
import {Cliente,Tareas} from "./publico"
import {Catalogo,Personal,Coordinacion,Marca,Acceso} from "./gestion"

const estado=m=>m.borrador?"Borrador":m.aceptada?"Aceptada":m.enviada?"Enviada":"Emitida"
const fecha=t=>new Date(t).toLocaleString("es-CO",{timeZone:"America/Bogota"})
const pendiente="envio:"+sitio
function Detalle({e,m,accion,editar}){
 const [d,cargar]=useState(null),[aviso,avisar]=useState("")
 const [pregunta,preguntar]=useState(sessionStorage.getItem(pendiente)===m.codigo)
 useEffect(()=>{
  api("/"+m.codigo).then(cargar).catch(err=>avisar(err.message))
  function volver(){if(!document.hidden&&sessionStorage.getItem(pendiente)===m.codigo)preguntar(true)}
  document.addEventListener("visibilitychange",volver);window.addEventListener("pageshow",volver)
  return ()=>{document.removeEventListener("visibilitychange",volver);window.removeEventListener("pageshow",volver)}
 },[m.codigo])
 const hacer=(tipo,extra={})=>accion({tipo,codigo:m.codigo,...extra})
 const anterior=e.lista.find(x=>x.grupo===m.grupo&&x.aceptada)
 const ultima=e.lista.find(x=>x.grupo===m.grupo&&!x.archivado)
 async function descargar(){
  try{
   const archivo=await api("/"+m.codigo+"?pdf",null,true)
   const url=URL.createObjectURL(archivo),a=document.createElement("a")
   a.href=url;a.download="cotizacion-"+m.grupo+"-v"+m.version+".pdf";a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
  }catch(err){avisar(err.message)}
 }
 return <article className="panel pila">
 <p className="codigo">N.º {m.grupo} · v{m.version} · {estado(m)}</p>
 <h2 className="subtitulo">{m.cliente}</h2><p className="precio">Total {cop(m.total)}</p>
 {m.ejemplo&&<p className="aviso">Contiene precios de ejemplo.</p>}
 {!m.borrador&&!m.revocado&&m.telefono&&<button className="boton" onClick={()=>{preguntar(true);enviar(m)}}>Enviar por WhatsApp</button>}
 {m.revocado&&<p>Enlace retirado. Crea una nueva versión para compartir.</p>}
 {!m.enviada&&pregunta&&<div className="pila"><b>¿Ya la enviaste?</b><div className="fila"><button className="boton" onClick={async()=>{if(await hacer("enviada"))sessionStorage.removeItem(pendiente)}}>Sí</button><button className="secundario" onClick={()=>{sessionStorage.removeItem(pendiente);preguntar(false)}}>No</button></div></div>}
 {m.enviada&&!m.aceptada&&<button className="secundario" onClick={()=>{if(!anterior||confirm("¿Reemplazar la versión aceptada "+anterior.version+" por la "+m.version+"?"))hacer("aceptar",{reemplaza:anterior?.codigo})}}>Marcar como aceptada</button>}
 {m.aceptada&&!m.ejemplo&&<Movimientos e={e} m={m} accion={accion}/>}
 {d&&equipo&&m.aceptada&&<Coordinacion e={e} m={m} d={d} accion={accion}/>}
 {m.borrador&&d&&<button className="boton" onClick={()=>editar({...d,id:m.codigo})}>Continuar borrador</button>}
 <details><summary>Más opciones</summary><div className="pila">
 {!m.borrador&&<>
 <button className="secundario" onClick={descargar}>Descargar PDF privado</button>
 <p>Incluye datos personales. Para compartir usa el enlace del cliente.</p>
 {!m.revocado&&<>
 <a className="secundario" href={"/c/"+m.codigo} target="_blank" rel="noreferrer">Ver enlace del cliente</a>
 <button className="secundario" onClick={async()=>{try{await navigator.clipboard.writeText(location.origin+"/c/"+m.codigo);avisar("Enlace copiado.")}catch{prompt("Copia el enlace",location.origin+"/c/"+m.codigo)}}}>Copiar enlace</button>
 {!m.enviada&&<button className="secundario" onClick={()=>hacer("enviada")}>Marcar como enviada</button>}
 <button className="secundario" onClick={()=>confirm("¿Retirar definitivamente el enlace público de esta versión?")&&hacer("revocar")}>Retirar enlace</button></>}
 {d&&ultima.codigo===m.codigo&&<button className="secundario" onClick={()=>editar({...d,id:m.codigo})}>Crear nueva versión</button>}
 </>}
 {d&&<><button className="secundario" onClick={()=>{
  if(confirm("¿Crear otra cotización con cantidades y precios actuales? Revisa líneas libres o inactivas. Se limpian cliente, evento, descuento y anticipo."))editar({lineas:duplicar(e,d)})
 }}>Duplicar cotización</button><button className="secundario" onClick={()=>{const nombre=prompt("Nombre de la plantilla (solo servicios del catálogo)");if(nombre)hacer("plantilla",{nombre}).then(ok=>ok&&avisar("Plantilla guardada."))}}>Guardar plantilla</button>
 {d.lineas.map((l,i)=><p key={i}>{l.cantidad} × {l.descripcion} · {cop(l.precioCobrado)} {l.fueraDeRango?"⚠":""}</p>)}
 <p>Descuento {cop(d.descuento)} · Anticipo previsto {cop(d.anticipo)}</p>
 <p>{d.analisis.faltan?"Costos incompletos":"Ganancia estimada "+cop(d.analisis.utilidad)}</p></>}
 {e.historial.filter(x=>x.grupo===m.grupo).map(h=><p key={h.fecha}>Aceptación v{h.version} · {h.por} · {fecha(h.fecha)}</p>)}
 </div></details><p role="status">{aviso}</p></article>
}
function Negocio(){
 const [e,actualizar]=useState(null),[error,avisar]=useState(""),[pantalla,ir]=useState("Nueva cotización")
 const [dia,filtrarDia]=useState("")
 const [version,editar]=useState(null),[codigo,elegir]=useState(""),[busca,buscar]=useState("")
 const menu=useRef(null),ocupado=useRef(false)
 function abrir(nombre,c="",v=null){
  if(menu.current)menu.current.open=false
  avisar("");editar(v);elegir(c);ir(nombre);scrollTo(0,0)
 }
 function aceptar(nuevo){actualizar(antes=>!antes||nuevo.revision>=antes.revision?nuevo:antes)}
 async function accion(d){
  if(ocupado.current)return false
  ocupado.current=true
  try{aceptar(await api("",{...d,revision:e.revision}));avisar("");return true}
  catch(err){avisar(err.message);scrollTo(0,0);return false}
  finally{ocupado.current=false}
 }
 useEffect(()=>{
  api().then(x=>{aceptar(x);const id=sessionStorage.getItem(pendiente);if(x.lista.some(m=>m.codigo===id))abrir("Cotización",id)}).catch(err=>avisar(err.message))
  const resumen=ev=>{aceptar(ev.detail);abrir("Cotización",ev.detail.lista[0].codigo)}
  window.addEventListener("resumen",resumen)
  return ()=>window.removeEventListener("resumen",resumen)
 },[])
 useEffect(()=>{
  if(!["Hoy","Agenda","Cotización","Guardadas","Cobrar","Seguimiento"].includes(pantalla))return
  api().then(aceptar).catch(err=>avisar(err.message))
  const id=setInterval(()=>{if(!document.hidden)api().then(aceptar).catch(err=>avisar(err.message))},30000)
  return ()=>clearInterval(id)
 },[pantalla])
 if(!e)return <main><p className="panel">{error||"Abriendo tu negocio…"}</p></main>
 const m=e.lista.find(x=>x.codigo===codigo)
 const {pendientes,servicios}=comercial(e)
 const alerta=r=>!r.confirmada&&(r.personas.every(p=>p.respuesta==="Aceptada")||r.personas.some(p=>p.respuesta==="Rechazada"||p.respuesta==="Pendiente"&&r.limite<Date.now()))
 const avisos=e.reservas.filter(alerta).length
 const vigencia=new Date(Date.parse(hoy())+7*86400000).toISOString().slice(0,10)
 return <><header><img src={e.marca.logo||(equipo?"/serranos/logo.png":"/happy-day/logo.png")} width="52" height="52" alt=""/><strong>{e.marca.nombre}</strong>
 <details ref={menu} className="menu"><summary className="secundario">☰ Menú</summary><nav className="panel">
 {["Nueva cotización","Guardadas","Cobrar","Seguimiento","Catálogo",...(equipo?["Hoy","Agenda","Equipo"]:[]),"Mi negocio"].map(x=><button key={x} onClick={()=>abrir(x)}>{x}</button>)}
 <button onClick={salir}>Cerrar sesión</button></nav></details></header>
 <main className="pila"><h1 className="titulo">{pantalla}</h1>
 {error&&<p className="error" role="alert">{error}</p>}
 {pantalla==="Nueva cotización"&&<>
 {avisos>0&&<button className="aviso" onClick={()=>abrir("Agenda")}>Agenda · {avisos} por atender</button>}
 {e.catalogo.some(x=>x.ejemplo&&x.activo)&&<p className="demo">Precios de ejemplo · Actualízalos en Catálogo.</p>}
 <FormularioCotizacion key={version?.id||"nueva"} version={version} revisionNegocio={e.revision} usuarioId={equipo?2:1} servicios={servicios} plantillas={e.plantillas} margen={e.marca.margen} vigenciaInicial={vigencia}/></>}
 {pantalla==="Catálogo"&&<Catalogo e={e} accion={accion}/>}
 {pantalla==="Equipo"&&<Personal e={e} accion={accion}/>}
 {pantalla==="Mi negocio"&&<>{equipo&&<Conexiones e={e} accion={accion}/>}<Copia/><Marca e={e} accion={accion}/><Acceso accion={accion}/></>}
 {pantalla==="Cobrar"&&<Cobrar e={e} abrir={abrir}/>}
 {pantalla==="Seguimiento"&&<>
 <p>Enviadas sin respuesta · {pendientes.length}</p>
 {pendientes.map(x=><button className="panel pila" key={x.codigo} onClick={()=>abrir("Cotización",x.codigo)}>
 <strong>#{x.grupo} · {x.cliente} · {cop(x.total)}</strong>
 <span>Enviada el {fecha(x.enviada)}</span>
 <span>{x.vigencia<hoy()?"Vencida · Crear nueva versión":"Válida hasta "+fechaColombia(x.vigencia)}</span></button>)}</>}
 {pantalla==="Guardadas"&&<><button className="secundario" onClick={()=>abrir("Seguimiento")}>Por responder ({pendientes.length})</button><input type="search" placeholder="Buscar cliente o número" value={busca} onChange={ev=>buscar(ev.target.value)}/>
 {!e.lista.length&&<p>Sin cotizaciones todavía.</p>}
 {e.lista.filter(x=>!x.archivado&&(x.cliente+" "+x.grupo).toLowerCase().includes(busca.toLowerCase())).map(x=><button className="panel pila" key={x.codigo} onClick={()=>abrir("Cotización",x.codigo)}>
 <strong>#{x.grupo} · v{x.version} · {x.cliente}</strong><span>{estado(x)} · {cop(x.total)}</span><span>{x.fechaEvento?fechaColombia(x.fechaEvento):fecha(x.creado)}</span></button>)}</>}
 {equipo&&pantalla==="Hoy"&&<Hoy e={e} abrir={abrir}/>}
 {pantalla==="Agenda"&&<>
 <label>Filtrar por fecha<input type="date" value={dia} onChange={ev=>filtrarDia(ev.target.value)}/></label>
 {dia&&<button className="secundario" onClick={()=>filtrarDia("")}>Todas las fechas</button>}
 {dia&&!e.reservas.some(r=>r.fecha.startsWith(dia))&&<p>No hay reservas ese día.</p>}
 {!e.reservas.length&&<p>Aún no hay reservas.</p>}
 {e.reservas.filter(r=>r.fecha.startsWith(dia)).sort((a,b)=>a.fecha.localeCompare(b.fecha)).map(r=><button className="panel pila" key={r.codigo} onClick={()=>abrir("Cotización",r.codigo)}><strong>#{r.grupo} · {fechaColombia(r.fecha)}</strong>
 <span>{r.confirmada?"Fecha confirmada":alerta(r)?"⚠ Revisar":"Pendiente"}</span>
 {r.personas.map(p=><span key={p.id}>{e.personal.find(x=>x.id===p.id)?.nombre} · {p.respuesta==="Pendiente"&&r.limite<Date.now()?"Plazo vencido":p.respuesta}</span>)}<span>{r.equipos.join(", ")}</span></button>)}</>}
 {m&&<Detalle key={m.codigo} e={e} m={m} accion={accion} editar={v=>abrir("Nueva cotización","",v)}/>}
 {pantalla!=="Nueva cotización"&&<button className="secundario" onClick={()=>abrir("Nueva cotización")}>Nueva cotización</button>}
 </main></>
}
createRoot(document.querySelector("#app")).render(
 ["c","verificar"].includes(sitio)?<Cliente/>:sitio==="tareas"?<Tareas/>:["hermana","tia"].includes(sitio)?<Negocio/>:
 <main><section className="panel pila"><h1 className="titulo">Cotizaciones</h1><p>Abre el enlace que recibiste para consultar tu cotización o entrar a tu negocio.</p></section></main>)
