import {parsePhoneNumberFromString} from "libphonenumber-js/max"
import {api,enviar,equipo} from "../../api"
export async function guardarCotizacion(origen,revision,anterior,datos){
 const operacion=datos.get("operacion")
 const valor=String(datos.get("telefono")||"").trim().replace(/^57(?=3\d{9}$)/,"+57")
 const cel=parsePhoneNumberFromString(valor,{defaultCountry:"CO",extract:false})
 if((valor||operacion==="whatsapp")&&(!cel?.isValid()||!/^\+573\d{9}$/.test(cel.number)))return "Ingresa el celular colombiano del destinatario, por ejemplo 300 123 4567."
 try {
  const estado=await api("",{...Object.fromEntries(datos),tipo:"emitir",revision,origen,operacion,telefono:cel?.number.slice(1)||"",descuento:Number(datos.get("descuento")),anticipo:Number(datos.get("anticipo")),
   lineas:JSON.parse(datos.get("lineas")).map(l=>({...l,cantidad:Number(l.cantidad),precioCobrado:Number(l.precioCobrado)}))})
  const m=estado.lista[0]
  sessionStorage.removeItem("serranos:cotizacion:"+(equipo?2:1)+":"+(origen||"nueva")+":local")
  window.dispatchEvent(new CustomEvent("resumen",{detail:estado}))
  if(operacion==="whatsapp")enviar(m)
  return ""
 } catch(error){return error.message}
}
