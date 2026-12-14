import { redirect } from "next/navigation";
import { exigirRol } from "../lib/auth";
import { conEquipo } from "../lib/negocio";
import { db } from "../lib/db";
import { fechaColombia } from "../lib/formato";
import { Actualizar } from "./agenda/actualizar";
import type {PlanAvisos} from "../lib/avisos-fiesta";

export default async function Inicio() {
  const usuario = await exigirRol();
  if (usuario.rol !== "RESPONSABLE") redirect("/cotizaciones/nueva");
  if(!conEquipo()) return <section><h1 className="titulo">Mis tareas</h1><p>No hay tareas para esta instalación.</p></section>;
  const [historicas, nuevas] = await Promise.all([
    db.tarea.findMany({where:{usuarioId:usuario.id},orderBy:{id:"desc"},include:{
      reserva:{select:{confirmada:true,version:{select:{fechaEvento:true,lugar:true}}}}
    },take:40}),
    db.eventoOperativo.findMany({where:{cancelado:null,requiereRevision:false},orderBy:{actualizado:"desc"},take:150})
  ]);
  const encargos=nuevas.flatMap(e=>{
    const p=JSON.parse(e.plan) as PlanAvisos;
    const lineas=p.responsables[String(usuario.id)];
    return lineas ? [{e,p,lineas}] : [];
  });
  return <section className="space-y-4"><h1 className="titulo">Mis tareas</h1><Actualizar/>
    {!encargos.length && !historicas.length && <p className="panel">Todavía no tienes tareas asignadas.</p>}
    {encargos.map(({e,p,lineas})=><article key={e.cotizacionId} className="panel space-y-2">
      <h2 className="subtitulo">{fechaColombia(p.fechaEvento)} · {p.lugar}</h2>
      {p.montajeEvento && <p>Montaje: {fechaColombia(p.montajeEvento)}</p>}
      {p.desmontajeEvento && <p>Desmontaje: {fechaColombia(p.desmontajeEvento)}</p>}
      <ul>{lineas.map((l,i)=><li key={i}>{l}</li>)}</ul>
      <p>Las respuestas se registran por medio de coordinación.</p>
    </article>)}
    {historicas.length>0 && <details className="panel"><summary>Historial de tareas anteriores</summary>
      {historicas.map(t=><article key={t.id} className="space-y-1 border-t border-contorno py-2">
        <h2>{t.reserva.version.fechaEvento ? fechaColombia(t.reserva.version.fechaEvento) : "Horario por completar"} · {t.reserva.version.lugar}</h2>
        <p className="whitespace-pre-line">{t.detalle}</p><p>{t.respuesta} · Solo lectura</p>
      </article>)}
    </details>}
  </section>;
}
