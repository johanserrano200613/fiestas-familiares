import { Actualizar } from "./actualizar";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirRol } from "../../lib/auth";
import { db } from "../../lib/db";
import { conEquipo } from "../../lib/negocio";
import { datosCoordinacion } from "../../lib/coordinacion-fichas";
import { fechaColombia, cop } from "../../lib/formato";

export default async function Agenda() {
  await exigirRol("TIA","ADMIN");
  if(!conEquipo()) notFound();
  const [anteriores,activos]=await Promise.all([
    db.reserva.findMany({orderBy:{dia:"desc"},take:75,include:{
      version:{select:{cotizacionId:true,fechaEvento:true}},tareas:{include:{usuario:{select:{nombre:true}}}}
    }}),
    db.eventoOperativo.findMany({orderBy:{actualizado:"desc"},take:75,select:{cotizacionId:true,versionId:true}}),
  ]);
  const fichas = (await Promise.all(activos.map(x=>datosCoordinacion(x.versionId,x.cotizacionId))))
    .filter(d=>d!==null).sort((a,b)=>a.plan.fechaEvento.localeCompare(b.plan.fechaEvento));
  return <section className="space-y-4"><Actualizar/><h1 className="titulo">Agenda del equipo</h1>
    {!fichas.length && !anteriores.length && <p>Sin eventos todavía.</p>}
    {fichas.map(d=><Link className="panel block space-y-2" key={d.evento.cotizacionId} href={"/cotizaciones/"+d.evento.versionId}>
      <h2 className="subtitulo">{fechaColombia(d.plan.fechaEvento)} · Fiesta #{d.evento.cotizacionId}</h2>
      <p className="font-semibold">{d.estado}</p>
      <p>{d.plan.lugar}</p>
    </Link>)}
    {anteriores.length>0 && <details className="panel space-y-3">
      <summary className="font-semibold">Historial de reservas anteriores (solo lectura)</summary>
      {anteriores.map(e=><article className="border-t border-contorno py-2" key={e.versionId}>
        <Link className="enlace" href={"/cotizaciones/"+e.versionId}>Fiesta #{e.version.cotizacionId} · {fechaColombia(e.dia)}</Link>
        <p>Horario operativo por completar · {e.confirmada?"Reserva confirmada":"Solicitud histórica"}</p>
        {!!e.recibido && <p>Anticipo registrado: {cop(e.recibido)}</p>}
        {e.tareas.map(t=><p key={t.id}>{t.usuario.nombre}: {t.respuesta}</p>)}
      </article>)}
    </details>}
  </section>;
}
