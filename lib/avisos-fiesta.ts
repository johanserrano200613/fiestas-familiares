import type { Prisma } from "../generated/prisma/client";
import { flujoEventos } from "./negocio";
import { calcularTotales } from "./formato";

type Tx = Prisma.TransactionClient;
export type PlanAvisos = {
  fechaEvento: string;
  montajeEvento: string | null;
  desmontajeEvento: string | null;
  lugar: string;
  anticipoPendiente: boolean;
  responsables: Record<string, string[]>;
  equipos: string[];
};
type CamposAgenda = Pick<PlanAvisos, "fechaEvento" | "montajeEvento" | "desmontajeEvento" | "lugar" | "anticipoPendiente">;
export type MensajeOrden = {
  usuarioId: number;
  estado: "Nuevo encargo" | "Encargo actualizado" | "Encargo cancelado";
  fecha: string;
  lugar: string;
  servicio: string;
  horarios: string;
};
export type MensajePrivado = { detalle: string; enlace: string };

function horaValida(valor: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(valor)) return false;
  const fecha = new Date(valor + ":00Z");
  return Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0,16) === valor;
}

export function validarAgenda(fecha: string | null, lugar: string, montaje: string | null, desmontaje: string | null) {
  if (!fecha || !horaValida(fecha) || !lugar.trim()) return "Agrega la fecha, hora y lugar del evento.";
  if (Date.parse(fecha + ":00-05:00") <= Date.now()) return "La fecha del evento debe estar en el futuro.";
  if ((montaje && (!horaValida(montaje) || montaje > fecha)) ||
      (desmontaje && (!horaValida(desmontaje) || desmontaje <= fecha))) {
    return "El montaje debe ser antes del evento y el desmontaje después. Revisa la fecha si termina al otro día.";
  }
  return "";
}

export function hoyColombia() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bogota" }).format(new Date());
}

function limpio(texto: string, max: number) {
  const seguro = texto.replace(/[\p{Cc}\p{Cf}]+/gu, " ").replace(/\s+/g," ").trim();
  return seguro.length > max ? seguro.slice(0,max - 1) + "…" : seguro;
}

function horaTexto(valor: string | null) {
  return valor ? valor.replace("T", " ") : "por definir";
}

async function poner(tx:Tx, clave:string, cotizacionId:number, versionId:number, tipo:string, contenido:unknown) {
  await tx.avisoFiesta.upsert({
    where:{clave}, update:{},
    create:{clave,cotizacionId,versionId,tipo,contenido:JSON.stringify(contenido)},
  });
}

async function agenda(tx:Tx, cotizacionId:number, versionId:number, revision:number, plan:CamposAgenda, cancelado=false) {
  await tx.avisoFiesta.updateMany({
    where:{cotizacionId,tipo:"calendario",estado:{in:["pendiente","fallido"]}},
    data:{estado:"omitido",detalle:"Hay una actualización de agenda posterior."}
  });
  await poner(tx, `agenda:${cotizacionId}:${revision}`,cotizacionId,versionId,"calendario",{
    fechaEvento:plan.fechaEvento,montajeEvento:plan.montajeEvento,
    desmontajeEvento:plan.desmontajeEvento,lugar:plan.lugar,
    anticipoPendiente:plan.anticipoPendiente,cancelado,
  });
}

function huboCambio(a: PlanAvisos, b: PlanAvisos) {
  return a.fechaEvento !== b.fechaEvento || a.lugar !== b.lugar ||
    a.montajeEvento !== b.montajeEvento || a.desmontajeEvento !== b.desmontajeEvento;
}

function prefijoAviso(plan: PlanAvisos) {
  const estado = plan.anticipoPendiente ? "Anticipo pendiente" : "Sin anticipo pendiente";
  return `Montaje: ${horaTexto(plan.montajeEvento)}. Desmontaje: ${horaTexto(plan.desmontajeEvento)}. ${estado}.`;
}

async function ordenes(tx:Tx, cotizacionId:number, versionId:number, revision:number, plan:PlanAvisos, previo:PlanAvisos|null, cancelar=false) {
  const ids = new Set([...Object.keys(plan.responsables),...Object.keys(previo?.responsables ?? {})]);
  for (const id of ids) {
    const antes = previo?.responsables[id];
    const despues = cancelar ? undefined : plan.responsables[id];
    if (!antes && !despues) continue;
    if (antes && despues && previo && !huboCambio(previo, plan) && JSON.stringify(antes) === JSON.stringify(despues)) continue;
    const cambio = Boolean(antes);
    const vigente = despues ? plan : previo ?? plan;
    const estado = !despues ? "Encargo cancelado" : cambio ? "Encargo actualizado" : "Nuevo encargo";
    const payload: MensajeOrden = {
      usuarioId:Number(id), estado, fecha:horaTexto(vigente.fechaEvento),
      lugar:limpio(vigente.lugar,200), horarios:prefijoAviso(vigente),
      servicio:limpio((despues ?? antes ?? []).join("; "),450),
    };
    const clave=`orden:${cotizacionId}:${revision}:${id}`;
    await tx.avisoFiesta.updateMany({
      where:{cotizacionId,tipo:"orden",estado:{in:["pendiente","fallido"]},clave:{endsWith:":"+id,not:clave}},
      data:{estado:"omitido",detalle:"Encargo reemplazado por un aviso más reciente."},
    });
    await poner(tx,clave,cotizacionId,versionId,"orden",payload);
  }
}

export async function leerPlanAceptacion(tx:Tx, id:number) {
  const v = await tx.version.findUnique({where:{id},include:{
    lineas:{orderBy:{orden:"asc"},include:{servicio:{select:{personas:true,equipo:true}}}},
  }});
  if (!v) return { error:"No encontramos la cotización." } as const;
  const error = validarAgenda(v.fechaEvento,v.lugar,v.montajeEvento,v.desmontajeEvento);
  if (error) return {error} as const;
  const responsables: Record<string,string[]> = {};
  for (const l of v.lineas) {
    if (!l.responsableId) {
      if (l.servicio && l.servicio.personas !== 0) return { error:"Hay servicios sin responsable. Revisa la cotización." } as const;
      continue;
    }
    (responsables[String(l.responsableId)] ??= []).push(
      `${l.cantidad} × ${limpio(l.descripcion,100)}${l.incluye ? " · " + limpio(l.incluye,150) : ""}`
    );
  }
  const ids = Object.keys(responsables).map(Number);
  const activos = await tx.usuario.count({where:{id:{in:ids},activo:true,rol:"RESPONSABLE"}});
  if (activos !== ids.length) return {error:"Hay responsables inactivos. Revisa la cotización."} as const;
  const plan: PlanAvisos = {
    fechaEvento:v.fechaEvento!, montajeEvento:v.montajeEvento, desmontajeEvento:v.desmontajeEvento,
    lugar:v.lugar, anticipoPendiente:v.anticipo>0, responsables,
    equipos:[...new Set(v.lineas.flatMap(l=>l.servicio?.equipo ? [l.servicio.equipo] : []))],
  };
  return { plan } as const;
}

export async function revisarCambioFinanciero(tx:Tx,cotizacionId:number,id:number) {
  const actual=await tx.cotizacion.findUnique({
    where:{id:cotizacionId},
    select:{cierreFinanciero:true,versionAceptada:{select:{reserva:{select:{recibido:true}}}},
      movimientos:{where:{tipo:"cobro"},select:{monto:true,reversaDeId:true}}}
  });
  if (!actual || actual.cierreFinanciero) return {error:"La fiesta ya está cerrada. Revisa los movimientos antes de cambiar la cotización."} as const;
  const cobrado=(actual.versionAceptada?.reserva?.recibido ?? 0) +
    actual.movimientos.reduce((s,m)=>s+(m.reversaDeId===null ? m.monto : -m.monto),0);
  const v=await tx.version.findUniqueOrThrow({where:{id},select:{anticipo:true,descuento:true,lineas:{select:{cantidad:true,precioCobrado:true}}}});
  const total=calcularTotales(v.lineas,v.descuento,v.anticipo).total;
  if (total < cobrado) return {error:"La nueva cotización no puede quedar por debajo de lo ya cobrado. Registra primero la devolución."} as const;
  return {anticipoPendiente:cobrado<v.anticipo} as const;
}

export async function programarAceptacion(tx:Tx,cotizacionId:number,versionId:number,plan:PlanAvisos) {
  const existente = await tx.eventoOperativo.findUnique({where:{cotizacionId}});
  if (existente?.versionId === versionId && !existente.cancelado) return;
  const revision = (existente?.revision ?? 0) + 1;
  const previo = existente && !existente.cancelado ? JSON.parse(existente.plan) as PlanAvisos : null;
  const data={versionId,cancelado:null,actualizado:new Date(),revision,plan:JSON.stringify(plan)};
  await tx.eventoOperativo.upsert({where:{cotizacionId},create:{cotizacionId,...data},update:data});
  await agenda(tx,cotizacionId,versionId,revision,plan);
  await ordenes(tx,cotizacionId,versionId,revision,plan,previo);
}

// Llamar dentro de la transacción que registra/corrige el cobro.
export async function programarActualizacionAgenda(tx:Tx,versionId:number,{anticipoPendiente}:{anticipoPendiente:boolean;revision?:string}) {
  if (!flujoEventos()) return;
  const evento = await tx.eventoOperativo.findFirst({where:{versionId,cancelado:null}});
  if (!evento) return;
  const plan = JSON.parse(evento.plan) as PlanAvisos;
  if (plan.anticipoPendiente === anticipoPendiente) return;
  const revision = evento.revision+1;
  plan.anticipoPendiente = anticipoPendiente;
  await tx.eventoOperativo.update({where:{cotizacionId:evento.cotizacionId},data:{plan:JSON.stringify(plan),revision,actualizado:new Date()}});
  await agenda(tx,evento.cotizacionId,versionId,revision,plan);
}

export async function cancelarEventoOperativo(tx:Tx,cotizacionId:number,versionId:number) {
  const evento = await tx.eventoOperativo.findUnique({where:{cotizacionId}});
  if (!evento || evento.versionId !== versionId || evento.cancelado) return;
  const plan = JSON.parse(evento.plan) as PlanAvisos;
  const revision = evento.revision+1;
  await tx.eventoOperativo.update({where:{cotizacionId},data:{cancelado:new Date(),revision,actualizado:new Date()}});
  await agenda(tx,cotizacionId, versionId,revision,plan,true);
  await ordenes(tx,cotizacionId,versionId,revision,plan,plan,true);
}

export async function programarResumenPrivado(tx:Tx,cotizacionId:number,versionId:number,dia:string,detalle:string,enlace:string) {
  if (!flujoEventos() || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return;
  await poner(tx,`privado:${cotizacionId}:${dia}`,cotizacionId,versionId,"privado",{detalle:limpio(detalle,700),enlace});
}
