import { ventaObjetivo } from "./costos";

export type EdicionCosto = { unidad: string; personas: string; bloques: string; tarifa: string; frecuencia: "hora" | "jornada"; responsable?: string };
export const edicionVacia: EdicionCosto = { unidad:"", personas:"", bloques:"", tarifa:"", frecuencia:"hora" };
export type ExtrasCosto = { transporte: string; equipo: string; otros: string; colchon: string };
export const extrasVacios: ExtrasCosto = {transporte:"0", equipo:"0", otros:"0", colchon:"0"};
type Calculable = { clave:string; nombre:string; cantidad:number; precio:number; costo:EdicionCosto };
export function estimarPresupuesto(filas:Calculable[], extras:ExtrasCosto, descuento:number, margen:number) {
  const n = (s:string) => /^\d+$/.test(s) && Number.isSafeInteger(Number(s)) ? Number(s) : null;
  const grupos = new Map<string,{clave:string;nombre:string;venta:number;costo:number|null;personas:number|null;montaje:number|null}>();
  for (const f of filas) {
    const unitario = n(f.costo.unidad);
    const personas = n(f.costo.personas);
    const b = n(f.costo.bloques), t = n(f.costo.tarifa);
    const montaje = personas===0 ? 0 : personas===null || !b || t===null ? null : personas*b*t;
    const costo = unitario===null || montaje===null ? null : unitario*f.cantidad;
    const anterior = grupos.get(f.clave);
    if (!anterior) grupos.set(f.clave,{clave:f.clave,nombre:f.nombre,venta:f.precio*f.cantidad,costo,personas,montaje});
    else {
      anterior.venta += f.precio*f.cantidad;
      // El mismo servicio puede ocupar varias líneas, pero se monta una vez.
      anterior.costo = anterior.costo===null || costo===null ? null : anterior.costo+costo;
      if (anterior.personas!==personas || anterior.montaje!==montaje) anterior.costo=null;
    }
  }
  const subtotal=[...grupos.values()].reduce((s,g)=>s+g.venta,0);
  const total=subtotal-descuento;
  const gruposFinales=[...grupos.values()].map(g=>{
    const costo=g.costo===null || g.montaje===null ? null : g.costo+g.montaje;
    return {...g,costo,neto:subtotal>0 ? g.venta*total/subtotal : 0,sugerido:costo===null?null:ventaObjetivo(costo,margen)};
  });
  const adicionales=Object.values(extras).map(n);
  const completo = gruposFinales.every(g=>g.costo!==null) && adicionales.every(v=>v!==null);
  const costo=gruposFinales.reduce((s,g)=>s+(g.costo??0),0)+adicionales.reduce<number>((s,v)=>s+(v??0),0);
  const personas=gruposFinales.reduce((s,g)=>s+(g.personas??0),0);
  return {grupos:gruposFinales,total,completo,costo,personas,margen,
    precioMinimo:completo?ventaObjetivo(costo,margen):null,
    utilidad:completo?total-costo:null,
    bajoCosto:gruposFinales.filter(g=>g.costo!==null && g.neto<g.costo).map(g=>g.nombre)};
}
export type Presupuesto = ReturnType<typeof estimarPresupuesto> & { ediciones: EdicionCosto[]; extras: ExtrasCosto };
export function leerPresupuesto(valor:string|null|undefined): Presupuesto|null {
  if(!valor)return null;
  try {
    const parsed=JSON.parse(valor) as Presupuesto;
    return Array.isArray(parsed.grupos) && Array.isArray(parsed.ediciones) && parsed.extras ? parsed : null;
  } catch { return null; }
}
export function costoDesdeCatalogo(s:{costoUnidad?:number|null;personas?:number|null;horas?:number|null;tarifa?:number|null;responsableId?:number|null}|undefined): EdicionCosto {
  return s ? {unidad:String(s.costoUnidad??""),personas:String(s.personas??""),bloques:String(s.horas??""),tarifa:String(s.tarifa??""),frecuencia:"hora",responsable:s.responsableId==null?undefined:String(s.responsableId)} : {...edicionVacia};
}

export function etiquetaPresupuesto(p: ReturnType<typeof estimarPresupuesto>) {
  if (!p.completo) return "Costos incompletos";
  if (p.bajoCosto.length || p.total <= p.costo || (p.precioMinimo !== null && p.total < p.precioMinimo)) return "Bajo margen";
  return null;
}
