import { db } from "./db";
import { resumirFiesta } from "./finanzas";
import { calcularTotales } from "./formato";
import { estadoFiesta, personalPendiente } from "./estado-fiesta";
import { type PlanAvisos } from "./avisos-fiesta";

export async function datosCoordinacion(versionId:number,cotizacionId:number) {
  const [evento,v,decisiones]=await Promise.all([
    db.eventoOperativo.findUnique({where:{cotizacionId}}),
    db.version.findUnique({where:{id:versionId},include:{lineas:true,reserva:true,cotizacion:{include:{
      turnos:{where:{activo:true}},cargos:true,movimientos:true,
    }}}}),
    db.decisionFiesta.findMany({where:{cotizacionId},orderBy:{id:"desc"}}),
  ]);
  if(!evento || evento.versionId!==versionId || !v) return null;
  const plan=JSON.parse(evento.plan) as PlanAvisos;
  const movimientos=v.cotizacion.movimientos;
  const resumen=resumirFiesta(calcularTotales(v.lineas,v.descuento,v.anticipo).total,v.costoEstimado,v.cotizacion.cargos,movimientos,v.reserva?.recibido??0);
  const devolucion=decisiones.find(d=>d.tipo==="devolucion" && d.versionId===v.id);
  const cancelacion=decisiones.find(d=>d.tipo==="cancelacion" && d.versionId===v.id);
  const personal=personalPendiente(v.presupuestoInterno,v.cotizacion.turnos,v.lineas,
    decisiones.filter(d=>d.tipo==="respuesta" && d.versionId===v.id));
  const estado=estadoFiesta({cancelada:!!evento.cancelado,debeDevolucion:resumen.cobrado>0&&!devolucion,
    cruce:evento.requiereRevision,anticipo:plan.anticipoPendiente,faltantes:personal.length});
  return {evento,v,plan,decisiones,devolucion,cancelacion,personal,estado,cobrado:resumen.cobrado};
}
