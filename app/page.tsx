import { redirect } from "next/navigation";
import { exigirRol } from "../lib/auth";
import { conEquipo } from "../lib/negocio";
import { db } from "../lib/db";
import { fechaColombia } from "../lib/formato";
import { responder } from "./agenda/acciones";
import { Actualizar } from "./agenda/actualizar";

export default async function Inicio() {
  const usuario = await exigirRol();
  if (usuario.rol !== "RESPONSABLE") redirect("/cotizaciones/nueva");
  const tareas = conEquipo() ? await db.tarea.findMany({
    where:{usuarioId:usuario.id}, orderBy:{id:"desc"},
    include:{reserva:{select:{confirmada:true,version:{select:{fechaEvento:true,lugar:true}}}}}
  }) : [];
  return <section className="space-y-4"><h1 className="titulo">Mis tareas</h1>
    {conEquipo() && <Actualizar/>}
    {!tareas.length && <p className="panel">Todavía no tienes tareas asignadas.</p>}
    {tareas.map(t=><article key={t.id} className="panel space-y-3">
      <h2 className="subtitulo">{fechaColombia(t.reserva.version.fechaEvento!)} · {t.reserva.version.lugar}</h2>
      <p className="whitespace-pre-line">{t.detalle}</p>
      {t.respuesta==="Pendiente" ? <form className="flex flex-wrap gap-3" action={responder.bind(null,t.id)}>
        <button className="boton" name="respuesta" value="Aceptada">Aceptar</button>
        <button className="secundario" name="respuesta" value="Rechazada">Rechazar</button>
      </form> : <p>{t.respuesta} · {t.reserva.confirmada ? "Fecha confirmada":"Fecha pendiente"}</p>}
    </article>)}
  </section>;
}
