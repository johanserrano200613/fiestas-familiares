import { db } from "../../lib/db";
import { duracionProvisional, intervaloOperativo, type CruceOperativo } from "../../lib/avisos-fiesta";
import { datosCoordinacion } from "../../lib/coordinacion-fichas";
import { cop } from "../../lib/formato";
import { DecisionForm } from "./decision-form";
import { cancelarEvento, reintentarAviso } from "./avisos-acciones";

const estados:Record<string,string> = {
  pendiente:"En cola", procesando:"En proceso", simulado:"Simulado (no enviado)",
  aplicado:"Actualizado", aceptado_por_meta:"Aceptado por WhatsApp (entrega no comprobada)",
  enviado_por_baileys:"Enviado por WhatsApp (entrega no comprobada)",
  incierto:"Resultado incierto; no se reenviará", fallido:"No se pudo enviar", omitido:"Reemplazado"
};

export async function EstadoAvisos({cotizacionId,versionId}:{cotizacionId:number;versionId:number}) {
  const d=await datosCoordinacion(versionId,cotizacionId);
  if(!d) return null;
  const {evento,plan,estado,personal,decisiones,cancelacion,devolucion,cobrado}=d;
  const formato = new Intl.DateTimeFormat("es-CO",{timeZone:"America/Bogota",dateStyle:"medium",timeStyle:"short"});
  const franja=intervaloOperativo(plan);
  const duracion=duracionProvisional(plan);
  const cruces=JSON.parse(evento.crucesJson) as CruceOperativo[];
  const autorCruce=evento.resueltoPorId ? await db.usuario.findUnique({where:{id:evento.resueltoPorId},select:{nombre:true}}) : null;
  const avisos=await db.avisoFiesta.findMany({
    where:{cotizacionId,versionId,estado:{not:"omitido"}},
    select:{clave:true,tipo:true,estado:true,detalle:true},orderBy:{creado:"desc"},take:30
  });
  const equipo=await db.usuario.findMany({
    where:{id:{in:Object.keys(plan.responsables).map(Number)}},select:{id:true,nombre:true}
  });
  return <section className="panel space-y-2">
    <h2 className="subtitulo">Agenda y avisos</h2>
    <p className="font-semibold text-lg" role="status">{estado}</p>
    {!evento.cancelado && duracion!==null && <p className="aviso"><strong>Franja provisional.</strong> Falta confirmar el fin del desmontaje. Se reservan {duracion} min desde el inicio del evento, más los traslados. Completa el desmontaje en una revisión de la cotización.</p>}
    <p>Franja reservada: {formato.format(franja.inicio)} a {formato.format(franja.fin)} · incluye traslado.</p>
    {evento.requiereRevision && !evento.cancelado && <>
      <ul>{cruces.map((c,i)=><li key={i}>Fiesta #{c.cotizacionId} · {c.tipo}: {c.recurso} · {c.desde.replace("T"," ")} a {c.hasta.replace("T"," ")}</li>)}</ul>
      <DecisionForm cotizacionId={cotizacionId} versionId={versionId} operacion="cruce" boton="Autorizar este cruce">
        <label>Motivo escrito<input name="motivo" required maxLength={240}/></label>
      </DecisionForm>
    </>}
    {evento.resueltoEn && <p>Cruce autorizado por {autorCruce?.nombre??"Coordinación"} el {formato.format(evento.resueltoEn)}. {evento.motivoResolucion}</p>}
    {!evento.cancelado && personal.length>0 && <ul>{personal.map(p=><li key={p.servicio}>{p.servicio}: faltan {p.faltan}{p.rechazo?" (respuesta rechazada)":""}.</li>)}</ul>}
    {!evento.cancelado && equipo.length>0 && <details className="space-y-2">
      <summary>Registrar respuesta por teléfono o WhatsApp</summary>
      <DecisionForm cotizacionId={cotizacionId} versionId={versionId} operacion="respuesta" boton="Guardar respuesta">
        <label>Responsable<select name="responsable">{equipo.map(p=><option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
        <label>Respuesta<select name="respuesta"><option>Aceptada</option><option>Rechazada</option></select></label>
        <label>Cómo respondió<select name="canal"><option>Llamada</option><option>WhatsApp</option></select></label>
      </DecisionForm>
    </details>}
    {estado==="Devolución por decidir" && <details className="space-y-2" open>
      <summary>Registrar decisión sobre {cop(cobrado)} recibidos</summary>
      <DecisionForm cotizacionId={cotizacionId} versionId={versionId} operacion="devolucion" boton="Guardar decisión">
        <p>El cotizador no devuelve dinero. Para una devolución parcial, el resto queda retenido según el motivo registrado.</p>
        <label>Decisión<select name="resolucion"><option value="devuelto">Ya devolví total o parte</option><option value="retener">No se devuelve</option></select></label>
        <label>Monto ya devuelto (si aplica)<input name="monto" type="number" min={1} max={cobrado}/></label>
        <label><input type="checkbox" name="confirmar" value="si"/> Confirmo que, si hubo devolución, ya se hizo fuera de esta aplicación.</label>
        <label>Motivo o referencia<input name="motivo" required maxLength={240}/></label>
      </DecisionForm>
    </details>}
    {devolucion && <p>{devolucion.respuesta} · {cop(devolucion.monto??0)} · {devolucion.autor} · {formato.format(devolucion.registradaEn)}. {devolucion.motivo}</p>}
    {cancelacion && <p>Canceló {cancelacion.autor} · {formato.format(cancelacion.registradaEn)}. {cancelacion.motivo}</p>}
    {decisiones.some(e=>e.tipo==="cruce") && <details><summary>Historial de autorizaciones de cruce</summary>
      <ul>{decisiones.filter(e=>e.tipo==="cruce").map(e=><li key={e.id}>{e.autor} · {formato.format(e.registradaEn)} · {e.motivo}</li>)}</ul>
    </details>}
    {decisiones.some(e=>e.tipo==="respuesta") && <details>
      <summary>Historial de respuestas</summary>
      <ul>{decisiones.filter(e=>e.tipo==="respuesta").map(e=><li key={e.id}>
        {e.responsable} · {e.respuesta} por {e.canal}. Registró {e.autor} · {formato.format(e.registradaEn)}.
        {e.versionId!==versionId && " Versión anterior."}
      </li>)}</ul>
    </details>}
    <ul className="space-y-1">
      {avisos.map(a=>{
        const id=Number(a.clave.split(":").at(-1));
        const destino=a.tipo==="calendario"?"Google Calendar":a.tipo==="privado"?"Resumen privado":equipo.find(u=>u.id===id)?.nombre??"Responsable";
        return <li key={a.clave}>{destino}: {estados[a.estado]??a.estado}{a.detalle ? " · "+a.detalle : ""}
          {a.tipo==="orden" && a.estado==="incierto" && <p>Revisa el chat de la línea de avisos antes de enviar por tu cuenta.</p>}
          {a.tipo==="orden" && a.estado==="fallido" && <p>Reintenta desde aquí o avisa por tu WhatsApp, no ambas cosas.</p>}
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
        <label>Motivo (opcional)<input name="motivo" maxLength={240}/></label>
        <label><input type="checkbox" name="confirmar" value="si" required /> Confirmo la cancelación</label>
        <button className="secundario">Cancelar evento</button>
      </form>
    </details>}
  </section>;
}
