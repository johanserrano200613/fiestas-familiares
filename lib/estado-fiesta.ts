import { leerPresupuesto } from "./presupuesto";

export function estadoFiesta({cancelada, debeDevolucion, cruce, anticipo, faltantes}:{
  cancelada:boolean;debeDevolucion:boolean;cruce:boolean;anticipo:boolean;faltantes:number;
}) {
  if(cancelada) return debeDevolucion ? "Devolución por decidir" : "Cancelada";
  if(cruce) return "Cruce por resolver";
  if(anticipo) return "Falta anticipo";
  if(faltantes>0) return "Falta personal";
  return "Lista";
}

type Turno = {servicioClave:string;personaClave:string};
type Linea = {orden:number;servicioId:number|null;responsableId:number|null};
type Respuesta = {responsableId:number|null;respuesta:string|null};

export function personalPendiente(raw:string|null,turnos:Turno[],lineas:Linea[],respuestas:Respuesta[]) {
  const presupuesto=leerPresupuesto(raw);
  const actuales = new Map<number,string|null>();
  for(const r of respuestas) if(r.responsableId!==null && !actuales.has(r.responsableId)) actuales.set(r.responsableId,r.respuesta);
  return (presupuesto?.grupos??[]).flatMap(g=>{
    if(!g.personas) return [];
    const asignados=new Set(turnos.filter(t=>t.servicioClave===g.clave).map(t=>t.personaClave)).size;
    const rechazo=lineas.some(l=>(l.servicioId===null?"l"+l.orden:"s"+l.servicioId)===g.clave && l.responsableId!==null && actuales.get(l.responsableId)==="Rechazada");
    const faltan=Math.max(rechazo?1:0,g.personas-asignados);
    return faltan>0 ? [{servicio:g.nombre,faltan,rechazo}] : [];
  });
}
