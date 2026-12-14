import { db } from "../../lib/db";
import type { PlanAvisos } from "../../lib/avisos-fiesta";
import { cancelarEvento, reintentarAviso } from "./avisos-acciones";

const estados:Record<string,string> = {
  pendiente:"En cola", procesando:"En proceso", simulado:"Simulado (no enviado)",
  aplicado:"Actualizado", aceptado_por_meta:"Aceptado por WhatsApp (entrega no comprobada)",
  incierto:"Resultado incierto; no se reenviará", fallido:"No se pudo enviar", omitido:"Reemplazado"
};

export async function EstadoAvisos({cotizacionId,versionId}:{cotizacionId:number;versionId:number}) {
  const evento=await db.eventoOperativo.findUnique({where:{cotizacionId}});
  if(!evento || evento.versionId!==versionId) return null;
  const plan=JSON.parse(evento.plan) as PlanAvisos;
  const avisos=await db.avisoFiesta.findMany({
    where:{cotizacionId,versionId,estado:{not:"omitido"}},
    select:{clave:true,tipo:true,estado:true,detalle:true},orderBy:{creado:"desc"},take:30
  });
  const equipo=await db.usuario.findMany({
    where:{id:{in:Object.keys(plan.responsables).map(Number)}},select:{id:true,nombre:true}
  });
  return <section className="panel space-y-2">
    <h2 className="subtitulo">Agenda y avisos</h2>
    <p>{evento.cancelado ? "Cancelada" : plan.anticipoPendiente ? "Aceptada · anticipo pendiente" : "Aceptada"}</p>
    <ul className="space-y-1">
      {avisos.map(a=>{
        const id=Number(a.clave.split(":").at(-1));
        const destino=a.tipo==="calendario"?"Google Calendar":a.tipo==="privado"?"Resumen privado":equipo.find(u=>u.id===id)?.nombre??"Responsable";
        return <li key={a.clave}>{destino}: {estados[a.estado]??a.estado}{a.detalle ? " · "+a.detalle : ""}
          {a.estado==="fallido" && (a.clave===`agenda:${cotizacionId}:${evento.revision}` ||
           a.tipo==="orden") &&
           <form action={reintentarAviso.bind(null,cotizacionId,versionId)}>
             <button className="secundario" name="clave" value={a.clave}>Reintentar este aviso</button>
           </form>}
        </li>;
      })}
    </ul>
    {!evento.cancelado && <details className="space-y-2"><summary>Cancelar este evento</summary>
      <form action={cancelarEvento.bind(null,cotizacionId,versionId)} className="space-y-2">
        <p>Se quita de Calendar y se avisa a los responsables. No modifica los cobros ni pagos.</p>
        <label><input type="checkbox" name="confirmar" value="si" required /> Confirmo la cancelación</label>
        <button className="secundario">Cancelar evento</button>
      </form>
    </details>}
  </section>;
}
