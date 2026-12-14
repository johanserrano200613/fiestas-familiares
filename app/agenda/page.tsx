import { Actualizar } from "./actualizar";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirRol } from "../../lib/auth";
import { db } from "../../lib/db";
import { conEquipo } from "../../lib/negocio";
import { fechaColombia } from "../../lib/formato";

export default async function Agenda() {
  await exigirRol("TIA","ADMIN");
  if (!conEquipo()) notFound();
  const eventos = await db.reserva.findMany({orderBy:{dia:"asc"},include:{
    version:{select:{cotizacionId:true,fechaEvento:true}},equipos:true,tareas:{include:{usuario:{select:{nombre:true}}}}
  }});
  return <section className="space-y-4"><Actualizar/><h1 className="titulo">Agenda del equipo</h1>
    {!eventos.length && <p>Sin solicitudes todavía.</p>}
    {eventos.map(e=><Link className="panel block space-y-2" key={e.versionId} href={"/cotizaciones/"+e.versionId}>
      <h2 className="subtitulo">{fechaColombia(e.version.fechaEvento ?? e.dia)} · #{e.version.cotizacionId}</h2>
      <p>{e.confirmada ? "Fecha confirmada" : "Por confirmar"}</p>
      {e.tareas.map(t=><p key={t.id}>{t.usuario.nombre} · {t.respuesta==="Pendiente" && e.limite<new Date() ? "⚠ Sin respuesta a tiempo" : t.respuesta}</p>)}
      <p>{e.equipos.map(x=>x.nombre).join(", ")}</p>
    </Link>)}
  </section>;
}
