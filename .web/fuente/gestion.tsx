import {Turnos} from "./equipo"
import {useState} from "react"
import {equipo} from "./api"
import {cop,fechaColombia} from "./lib/formato"
const datos=f=>Object.fromEntries(new FormData(f))
export function Catalogo({e,accion}){
 const [s,editar]=useState(null)
 if(!s)return <div className="pila"><button className="boton" onClick={()=>editar({activo:true})}>Agregar servicio</button>
 {e.catalogo.map(x=><button key={x.id} className="panel fila" onClick={()=>editar(x)}><span>{x.nombre} {x.ejemplo?"· Ejemplo":""} {!x.activo?"· Inactivo":""}</span><strong>{x.precioBase===null?"Sin precio":(x.desde?"Desde ":"")+cop(x.precioBase)} ›</strong></button>)}</div>
 return <form className="panel pila" onSubmit={async ev=>{
  ev.preventDefault()
  const f=ev.currentTarget,d=datos(f)
  const servicio={...s,...d,desde:!!d.desde,id:s.id,activo:!!d.activo,ejemplo:!!d.ejemplo,responsables:new FormData(f).getAll("responsable").map(Number)}
  for(const k of ["precioBase","minimo","maximo","costoUnidad","personas","horas","tarifa"])servicio[k]=d[k]?Number(d[k]):null
  if(await accion({tipo:"servicio",servicio}))editar(null)
 }}>
 <button type="button" className="secundario" onClick={()=>editar(null)}>Volver</button>
 {Object.entries({nombre:"Servicio",categoria:"Categoría",unidad:"Unidad"}).map(([k,n])=><label key={k}>{n}<input name={k} defaultValue={s[k]} required maxLength={k==="unidad"?30:k==="nombre"?100:60}/></label>)}
 <label>Qué incluye<textarea name="incluye" required maxLength={800} defaultValue={s.incluye}/></label>
 <label><input type="checkbox" name="desde" defaultChecked={s.desde}/> Precio desde · pedir valor al cotizar</label>
 {Object.entries({precioBase:"Precio base",minimo:"Mínimo",maximo:"Máximo"}).map(([k,n])=><label key={k}>{n} (COP)<input name={k} type="number" min="0" defaultValue={s[k]??""}/></label>)}
 <details><summary>Costos y trabajo</summary>
 <p>Deja vacío lo que aún no sabes. Usa cero personas si no requiere montaje.</p>
 {Object.entries({costoUnidad:"Costo por unidad (COP)",personas:"Personas por montaje",horas:"Horas por persona",tarifa:"Valor por hora (COP)"}).map(([k,n])=><label key={k}>{n}<input name={k} type="number" min="0" defaultValue={s[k]??""}/></label>)}</details>
 {equipo&&<><label>Equipo exclusivo<input name="equipo" defaultValue={s.equipo||""}/></label><strong>Responsables habituales</strong>
 {e.personal.map(p=><label key={p.id}><input name="responsable" type="checkbox" value={p.id} defaultChecked={s.responsables?.includes(p.id)}/> {p.nombre}</label>)}</>}
 <label><input type="checkbox" name="activo" defaultChecked={s.activo}/> Disponible</label>
 <label><input type="checkbox" name="ejemplo" defaultChecked={s.ejemplo}/> Precio de ejemplo</label>
 <button className="boton">Guardar servicio</button></form>
}
export function Marca({e,accion}){
 const [error,avisar]=useState("")
 return <form className="panel pila" onSubmit={async ev=>{
  ev.preventDefault();const d=datos(ev.currentTarget),marca={...d,margen:d.margen?Number(d.margen):null}
  for(const k of ["logo","sello","firma"]){
   const f=d[k]
   marca[k]=d["quitar"+k]?null:e.marca[k]
   if(!f.size)continue
   if(f.size>500000||!["image/jpeg","image/png"].includes(f.type))return avisar("Usa PNG o JPEG de hasta 500 KB.")
   try{
    const img=await createImageBitmap(f)
    const escala=Math.min(1,400/Math.max(img.width,img.height))
    const c=document.createElement("canvas");c.width=Math.ceil(img.width*escala);c.height=Math.ceil(img.height*escala)
    const ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height)
    marca[k]=c.toDataURL("image/jpeg",0.82)
   }catch{return avisar("Imagen no válida.")}
  }
  if(await accion({tipo:"marca",marca}))avisar("Configuración guardada.")
 }}>
 {Object.entries({nombre:"Nombre del negocio",actividad:"Actividad",contacto:"Contacto",margen:"Margen deseado (%)"}).map(([k,n])=><label key={k}>{n}<input type={k==="margen"?"number":"text"} maxLength={70} name={k} defaultValue={e.marca[k]??""}/></label>)}
 <label>Condiciones<textarea name="condiciones" maxLength={600} defaultValue={e.marca.condiciones}/></label>
 {["logo","sello","firma"].map(k=><div key={k}><label>Imagen de {k}<input type="file" name={k} accept="image/jpeg,image/png"/></label>
 {e.marca[k]&&<label><input type="checkbox" name={"quitar"+k}/> Quitar {k}</label>}</div>)}
 <p>El sello y la firma quedarán visibles en el PDF que compartas.</p><button className="boton">Guardar configuración</button><p role="status">{error}</p></form>
}
function celular(f){
 const numero=String(datos(f).celular||"").replace(/[ +()-]/g,"")
 return numero.length===10?"57"+numero:numero
}
export function Personal({e,accion}){
 const [aviso,decir]=useState("")
 return <section className="pila"><form className="panel pila" onSubmit={async ev=>{ev.preventDefault();const f=ev.currentTarget;if(await accion({tipo:"personal",nombre:datos(f).nombre.trim(),celular:celular(f)}))f.reset()}}>
 <label>Responsable<input name="nombre" required maxLength={60}/></label><label>WhatsApp (opcional)<input name="celular" type="tel" placeholder="300 123 4567"/></label><button className="boton">Agregar responsable</button></form>
 <p>Cada persona necesita su enlace privado una sola vez. Las tareas aparecen en su buzón.</p>
 <p role="status">{aviso}</p>
 {e.personal.map(p=><article key={p.id} className="panel pila"><strong>{p.nombre}</strong>
 <form onSubmit={ev=>{ev.preventDefault();accion({tipo:"celular",id:p.id,celular:celular(ev.currentTarget),permiso:!!datos(ev.currentTarget).permiso})}}>
 <label>WhatsApp<input name="celular" type="tel" defaultValue={p.celular}/></label>
 <label><input type="checkbox" name="permiso" defaultChecked={p.permiso}/> Esta persona autorizó avisos automáticos a este número</label>
 <button className="enlace">Guardar celular</button></form>
 <button className="boton" onClick={async()=>{const url=location.origin+"/tareas#"+p.clave;try{await navigator.clipboard.writeText(url);decir("Enlace copiado para "+p.nombre)}catch{prompt("Copia este enlace privado",url)}}}>Copiar enlace privado</button>
 <button className="secundario" onClick={()=>confirm("¿Invalidar el enlace anterior?")&&accion({tipo:"rotar",id:p.id})}>Renovar enlace</button></article>)}</section>
}
export function Coordinacion({e,m,d,accion}){
 const r=e.reservas.find(x=>x.codigo===m.codigo)
 const enviar=(tipo,otros={})=>accion({tipo,codigo:m.codigo,...otros})
 if(!m.fechaEvento)return <p className="aviso">Crea una versión con fecha para reservar.</p>
 if(!r)return <form className="pila" onSubmit={ev=>{
  ev.preventDefault();const f=new FormData(ev.currentTarget)
  enviar("solicitar",{avisar:f.has("avisar"),inicio:f.get("inicio"),fin:f.get("fin"),traslado:Number(f.get("traslado")),asignados:d.lineas.map((l,i)=>f.getAll("p"+i).map(Number))})
 }}>
 <details><summary>Horario de trabajo</summary>
 <p>Sin horario, el personal y los equipos quedan ocupados todo el día.</p>
 <label>Inicio del montaje<input type="datetime-local" name="inicio" max={m.fechaEvento}/></label>
 <label>Fin del desmontaje<input type="datetime-local" name="fin" min={m.fechaEvento}/></label>
 <label>Traslado por trayecto (minutos)<input type="number" name="traslado" min="0" max="1440" defaultValue="0"/></label></details>
 <details><summary>Revisar personal</summary>
 {d.lineas.map((l,i)=>{
  const s=e.catalogo.find(x=>x.id===l.servicioId)
  return <div key={i}><b>{l.descripcion} · {s?.personas??1} personas</b>
  {Array.from({length:s?.personas??1},(_,j)=><select aria-label={l.descripcion+" "+(j+1)} key={j} name={"p"+i} defaultValue={s?.responsables?.[j]||""}><option value="">Seleccionar</option>{e.personal.map(p=><option key={p.id} value={p.id}>{p.nombre}</option>)}</select>)}</div>
 })}</details>
 {e.puente&&<label><input name="avisar" type="checkbox"/> Avisar también por WhatsApp a quienes lo autorizaron y recordar si no responden</label>}
 <button className="boton">Confirmar cotización</button><p>Envía las tareas al buzón del equipo. La fecha sigue pendiente.</p></form>
 return <div className="pila"><strong>{fechaColombia(r.fecha)} · {r.confirmada?"Confirmada":"Pendiente"}</strong>
 <Turnos e={e} r={r} enviar={enviar}/>
 {r.confirmada?<p>{r.anticipo.excepcion?"Autorizó "+r.anticipo.excepcion:"Recibido "+cop(r.anticipo.monto)}</p>:<>
 {r.personas.every(p=>p.respuesta==="Aceptada")&&<form className="pila" onSubmit={ev=>{
  ev.preventDefault();const f=datos(ev.currentTarget);enviar("confirmar",{monto:Number(f.monto),persona:f.persona,metodo:f.metodo,excepcion:!!f.excepcion,autoriza:f.autoriza})
 }}>
 <label>Anticipo adicional (0 si ya está en Pagos)<input type="number" name="monto" min="0" defaultValue="0"/></label>
 <label>Quién confirma<input name="persona" maxLength={80} required/></label>
 <select name="metodo" aria-label="Método"><option>Efectivo</option><option>Transferencia</option><option>Otro</option></select>
 <details><summary>Excepción sin anticipo</summary><label><input type="checkbox" name="excepcion"/> Autorizo sin anticipo</label><label>Quién autoriza<input name="autoriza"/></label></details>
 <button className="boton">Confirmar fecha</button></form>}
 <button className="secundario" onClick={()=>confirm("¿Retirar las tareas y sus respuestas?")&&enviar("retirar")}>Retirar solicitudes</button></>}</div>
}

export function Acceso({accion}){
 const [url,cambiar]=useState("")
 function crear(){
  const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,"0")).join("")
  cambiar(location.origin+location.pathname+"#"+token)
 }
 async function renovar(){
  const token=url.split("#")[1]
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))
  const huella=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,"0")).join("")
  if(confirm("¿Ya guardaste el nuevo enlace? El anterior dejará de funcionar.")&&await accion({tipo:"renovar",huella})){
   sessionStorage.setItem("entrada:"+(equipo?"tia":"hermana"),token)
   cambiar("");alert("El nuevo enlace ya está activo.")
  }
 }
 return <details className="panel"><summary>Acceso privado</summary><div className="pila">
 <p>Si alguien más recibió tu enlace, reemplázalo. Guarda el nuevo antes de activarlo.</p>
 <button className="secundario" onClick={crear}>Preparar enlace nuevo</button>
 {url&&<><textarea aria-label="Nuevo enlace" readOnly value={url}/><button className="secundario" onClick={()=>navigator.clipboard.writeText(url)}>Copiar nuevo enlace</button><button className="boton" onClick={renovar}>Activar e invalidar el anterior</button></>}
 </div></details>
}
