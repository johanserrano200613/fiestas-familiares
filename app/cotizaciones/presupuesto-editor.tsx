"use client";
import {cop, MAX_PRECIO} from "../../lib/formato";
import type {EdicionCosto, ExtrasCosto, estimarPresupuesto} from "../../lib/presupuesto";

export function PresupuestoEditor({filas, extras, responsables, setExtra, cambiar, estimado}:{
  filas:{clave:number; nombre:string; costo:EdicionCosto}[];
  extras:ExtrasCosto;
  responsables:{id:number;nombre:string}[];
  setExtra:(valor:ExtrasCosto)=>void;
  cambiar:(clave:number, campo:keyof EdicionCosto, valor:string)=>void;
  estimado:ReturnType<typeof estimarPresupuesto>;
}) {
  return <details className="space-y-2 border-t border-contorno">
    <summary className="flex min-h-12 cursor-pointer items-center font-semibold">
      {!estimado.completo ? "Completar costos privados" : estimado.precioMinimo! > estimado.total || estimado.bajoCosto.length ? "Revisar margen privado" : "Ver costos y margen privados"}
    </summary>
    <p>Usa 0 si el costo no aplica. Si la tarifa ya incluye mano de obra, no la sumes de nuevo.</p>
    <p>Costo {estimado.completo ? cop(estimado.costo) : "por completar"} · {estimado.personas} puestos estimados</p>
    {estimado.utilidad!==null && <p>Ganancia prevista {cop(estimado.utilidad)} · Venta mínima al {estimado.margen}%: {cop(estimado.precioMinimo!)}</p>}
    {estimado.bajoCosto.length>0 && <p className="aviso">Bajo costo después del descuento: {estimado.bajoCosto.join(", ")}.</p>}
    {filas.map((f,i)=><details key={f.clave} className="rounded border border-contorno p-2">
      <summary className="cursor-pointer min-h-10">{f.nombre||"Línea "+(i+1)} · Editar costos</summary>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label>Costo unitario (COP)<input type="number" inputMode="numeric" min="0" max={MAX_PRECIO} value={f.costo.unidad} onChange={e=>cambiar(f.clave,"unidad",e.target.value)}/></label>
        <label>Responsable del aviso<select value={f.costo.responsable??""} onChange={e=>cambiar(f.clave,"responsable",e.target.value)}>
          <option value="">Sin responsable</option>
          {responsables.map(r=><option key={r.id} value={r.id}>{r.nombre}</option>)}
        </select></label>
        <label>Personas para este servicio<input type="number" inputMode="numeric" min="0" max="100" value={f.costo.personas} onChange={e=>cambiar(f.clave,"personas",e.target.value)}/></label>
        {f.costo.personas!=="0" && <>
          <label>Cómo se paga<select value={f.costo.frecuencia} onChange={e=>cambiar(f.clave,"frecuencia",e.target.value)}><option value="hora">Por hora</option><option value="jornada">Por jornada</option></select></label>
          <label>{f.costo.frecuencia==="hora"?"Horas":"Jornadas"} por persona<input type="number" inputMode="numeric" min="1" max="500" value={f.costo.bloques} onChange={e=>cambiar(f.clave,"bloques",e.target.value)}/></label>
          <label>Tarifa por persona y {f.costo.frecuencia} (COP)<input type="number" inputMode="numeric" min="0" max={MAX_PRECIO} value={f.costo.tarifa} onChange={e=>cambiar(f.clave,"tarifa",e.target.value)}/></label>
        </>}
      </div>
      {(() => {
        const grupo=estimado.grupos.find(g=>g.clave==="l"+i) ?? estimado.grupos.find(g=>g.nombre===f.nombre);
        return grupo?.sugerido!=null && <p>Sugerido por este servicio completo: {cop(grupo.sugerido)}</p>;
      })()}
    </details>)}
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {([["transporte","Transporte"],["equipo","Uso de equipos"],["otros","Otros costos"],["colchon","Colchón para imprevistos"]] as const).map(([k,nombre])=>
        <label key={k}>{nombre} (COP)<input type="number" inputMode="numeric" min="0" max={MAX_PRECIO} value={extras[k]} onChange={e=>setExtra({...extras,[k]:e.target.value})}/></label>)}
    </div>
  </details>;
}
