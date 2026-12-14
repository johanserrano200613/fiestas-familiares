export const sitio=location.pathname.split("/")[1]
export const equipo=sitio==="tia"
const clave="entrada:"+sitio
const fragmento=location.hash.slice(1)
if(fragmento&&["hermana","tia","tareas"].includes(sitio)){
  sessionStorage.setItem(clave,fragmento)
  history.replaceState(null,"",location.pathname)
}
export function salir(){
 for(const k of Object.keys(sessionStorage))if(k===clave||k.startsWith("serranos:cotizacion:"+(equipo?2:1)+":")||k==="envio:"+sitio)sessionStorage.removeItem(k)
 location.replace("/")
}
export async function api(ruta="",datos?,archivo=false){
 const respuesta=await fetch("/api/"+sitio+ruta,{
   method:datos?"POST":"GET",headers:{"Authorization":"Bearer "+(sessionStorage.getItem(clave)||""),"Content-Type":"application/json"},
   body:datos?JSON.stringify(datos):undefined,cache:"no-store"})
 if(!respuesta.ok)throw Error((await respuesta.json().catch(()=>null))?.error||"Acceso no disponible. Abre tu enlace privado.")
 return archivo?respuesta.blob():respuesta.json()
}
export function chat(d){
 const mensaje="¡Hola! Te comparto la cotización N.º "+d.grupo+" de "+d.marca+". Puedes ver o descargar el PDF aquí:\n"+location.origin+"/c/"+d.codigo
 return "https://wa.me/"+d.telefono+"?text="+encodeURIComponent(mensaje)
}
export function enviar(d){
 if(!d.enviada)sessionStorage.setItem("envio:"+sitio,d.codigo)
 location.assign(chat(d))
}
export const hoy=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Bogota"}).format(new Date())
