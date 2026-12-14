import { Actualizar } from "./actualizar";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirRol } from "../../lib/auth";
import { db } from "../../lib/db";
import { conEquipo, flujoEventos } from "../../lib/negocio";
import type { PlanAvisos } from "../../lib/avisos-fiesta";
import { fechaColombia } from "../../lib/formato";

export default async function Agenda() {
  await exigirRol("TIA","ADMIN");
  if (!conEquipo()) notFound();
  const eventos = await db.reserva.findMany({orderBy:{dia:"asc"},include:{
    version:{select:{cotizacionId:true,fechaEvento:true}},equipos:true,tareas:{include:{usuario:{select:{nombre:true}}}}
  }});
  const operativos=flujoEventos() ? await db.eventoOperativo.findMany({orderBy:{actualizado:"desc"},take:150}) : [];
  const fichas=operativos.map(e=>({...e,plan:JSON.parse(e.plan) as PlanAvisos}))
    .sort((a,b)=>a.plan.fechaEvento.localeCompare(b.plan.fechaEvento));
  const antiguos=eventos.filter(e=>!operativos.some(n=>n.cotizacionId===e.version.cotizacionId));
  function cruce(e:typeof fichas[number]) {
    if(e.cancelado) return false;
    const p=e.plan;
    const ini=(x:PlanAvisos)=>Date.parse((x.montajeEvento??x.fechaEvento)+":00-05:00");
    const fin=(x:PlanAvisos)=> x.desmontajeEvento ? Date.parse(x.desmontajeEvento+":00-05:00")
      : Date.parse(x.fechaEvento+":00-05:00")+2*3600_000;
    return fichas.some(n=>n.cotizacionId!==e.cotizacionId && !n.cancelado && ini(p)<fin(n.plan) && ini(n.plan)<fin(p)
      && (p.equipos.some(eq=>n.plan.equipos.includes(eq)) ||
        Object.keys(p.responsables).some(id=>Object.hasOwn(n.plan.responsables,id))));
  }
  return <section className="space-y-4"><Actualizar/><h1 className="titulo">Agenda del equipo</h1>
    {!fichas.length && !antiguos.length && <p>Sin eventos todavía.</p>}
    {fichas.map(e=><Link className="panel block space-y-2" key={e.cotizacionId} href={"/cotizaciones/"+e.versionId}>
      <h2 className="subtitulo">{fechaColombia(e.plan.fechaEvento)} · #{e.cotizacionId}</h2>
      <p>{e.cancelado ? "Cancelada" : e.plan.anticipoPendiente ? "Aceptada · anticipo pendiente" : "Aceptada"}</p>
      <p>{e.plan.lugar} · {e.plan.fechaEvento.slice(11)}</p>
      {cruce(e) && <p className="aviso">Posible cruce de responsables o equipo. Revisa los horarios.</p>}
    </Link>)}
    {antiguos.map(e=><Link className="panel block space-y-2" key={e.versionId} href={"/cotizaciones/"+e.versionId}>
      <h2 className="subtitulo">{fechaColombia(e.version.fechaEvento ?? e.dia)} · #{e.version.cotizacionId}</h2>
      <p>{e.confirmada ? "Fecha confirmada" : "Por confirmar"}</p>
      {e.tareas.map(t=><p key={t.id}>{t.usuario.nombre} · {t.respuesta==="Pendiente" && e.limite<new Date() ? "⚠ Sin respuesta a tiempo" : t.respuesta}</p>)}
      <p>{e.equipos.map(x=>x.nombre).join(", ")}</p>
    </Link>)}
  </section>;
}
