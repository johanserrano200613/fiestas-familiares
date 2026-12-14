import Link from "next/link";
import { db } from "../../lib/db";
import { fechaColombia } from "../../lib/formato";
import type {Presupuesto} from "../../lib/presupuesto";
import {FormularioFinanzas} from "./formulario";

export async function PersonalFiesta({versionId,cotizacionId,plan,montaje,desmontaje,inicio,cerrada}:{
  versionId:number;cotizacionId:number;plan:Presupuesto|null;montaje:string|null;desmontaje:string|null;inicio:string|null;cerrada:boolean;
}) {
  const turnos=await db.turnoFiesta.findMany({where:{cotizacionId,activo:true},orderBy:[{inicio:"asc"},{id:"asc"}]});
  const canceladas = turnos.length ? (await db.eventoOperativo.findMany({where:{cancelado:{not:null}},select:{cotizacionId:true}})).map(x=>x.cotizacionId) : [];
  const cruces = turnos.length ? await db.turnoFiesta.findMany({where:{activo:true,cotizacionId:{notIn:[cotizacionId,...canceladas]},OR:turnos.map(t=>({
    personaClave:t.personaClave,inicio:{lt:t.fin},fin:{gt:t.inicio},
  }))},include:{cotizacion:{select:{versionAceptadaId:true}}}}) : [];
  const disponibles = plan?.grupos.filter(g=>g.personas!==0)??[];
  return <details className="space-y-2">
    <summary className="min-h-12 cursor-pointer font-semibold">Personal de la fiesta</summary>
    <p>{new Set(turnos.map(t=>t.personaClave)).size} personas distintas asignadas.</p>
    {disponibles.map(g=>{
      const asignados=new Set(turnos.filter(t=>t.servicioClave===g.clave).map(t=>t.personaClave)).size;
      return <p key={g.clave}>{g.nombre} · {g.personas??"Por definir"} necesarios · {asignados} asignados
        {g.personas!==null && " · "+Math.max(0,g.personas-asignados)+" faltan"}</p>;
    })}
    {cruces.map(t=><p key={t.id} className="aviso">{t.persona} tiene un cruce con la {t.cotizacion.versionAceptadaId
      ? <Link className="enlace" href={"/cotizaciones/"+t.cotizacion.versionAceptadaId}>fiesta #{t.cotizacionId}</Link> : "fiesta #"+t.cotizacionId}.</p>)}
    {turnos.map(t=><div key={t.id} className="border-t border-contorno pt-2">
      <p>{t.persona} · {t.servicio} · {fechaColombia(t.inicio)} a {fechaColombia(t.fin)}</p>
      {!cerrada && <FormularioFinanzas id={versionId} operacion="quitarTurno" boton="Quitar asignación"><input type="hidden" name="turno" value={t.id}/></FormularioFinanzas>}
    </div>)}
    {!cerrada && disponibles.length>0 && <FormularioFinanzas id={versionId} operacion="turno" boton="Asignar persona">
      <label>Nombre completo (igual en las otras fiestas)<input name="persona" required maxLength={100}/></label>
      <label>Servicio<select name="servicio" required>{disponibles.map(g=><option key={g.clave} value={g.clave}>{g.nombre}</option>)}</select></label>
      <label>Llegada<input name="inicio" type="datetime-local" defaultValue={montaje ?? inicio ?? ""} required/></label>
      <label>Salida<input name="fin" type="datetime-local" defaultValue={desmontaje ?? ""} required/></label>
    </FormularioFinanzas>}
    <p>Asignar aquí no manda un segundo WhatsApp. El aviso original va al responsable del servicio.</p>
  </details>;
}
