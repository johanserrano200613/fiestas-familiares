import { createHash } from "node:crypto";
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
  trasladoAntesMin?: number;
  trasladoDespuesMin?: number;
  duracionProvisionalMin?: number;
};
type CamposAgenda = Pick<PlanAvisos, "fechaEvento" | "montajeEvento" | "desmontajeEvento" | "lugar" | "anticipoPendiente" | "trasladoAntesMin" | "trasladoDespuesMin" | "duracionProvisionalMin">;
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

async function agenda(tx:Tx, cotizacionId:number, versionId:number, revision:number, plan:CamposAgenda, cancelado=false, tentativa=false) {
  await tx.avisoFiesta.updateMany({
    where:{cotizacionId,tipo:"calendario",estado:{in:["pendiente","fallido"]}},
    data:{estado:"omitido",detalle:"Hay una actualización de agenda posterior."}
  });
  await poner(tx, `agenda:${cotizacionId}:${revision}`,cotizacionId,versionId,"calendario",{
    fechaEvento:plan.fechaEvento,montajeEvento:plan.montajeEvento,
    desmontajeEvento:plan.desmontajeEvento,lugar:plan.lugar,
    anticipoPendiente:plan.anticipoPendiente,cancelado,tentativa,
    trasladoAntesMin:plan.trasladoAntesMin??0,trasladoDespuesMin:plan.trasladoDespuesMin??0,
    duracionProvisionalMin:duracionProvisional(plan) ?? undefined,
  });
}

function huboCambio(a: PlanAvisos, b: PlanAvisos) {
  return a.fechaEvento !== b.fechaEvento || a.lugar !== b.lugar ||
    a.montajeEvento !== b.montajeEvento || a.desmontajeEvento !== b.desmontajeEvento ||
    duracionProvisional(a) !== duracionProvisional(b) ||
    (a.trasladoAntesMin??0) !== (b.trasladoAntesMin??0) || (a.trasladoDespuesMin??0) !== (b.trasladoDespuesMin??0);
}

function prefijoAviso(plan: PlanAvisos) {
  const estado = plan.anticipoPendiente ? "Anticipo pendiente" : "Sin anticipo pendiente";
  const antes=plan.trasladoAntesMin??0, despues=plan.trasladoDespuesMin??0;
  const transportes=antes||despues ? ` Traslados: ${antes} min antes, ${despues} min después.` : "";
  const fin=plan.desmontajeEvento ? horaTexto(plan.desmontajeEvento) : "por confirmar (franja provisional)";
  return `Montaje: ${horaTexto(plan.montajeEvento)}. Desmontaje: ${fin}.${transportes} ${estado}.`;
}

async function ordenes(tx:Tx, cotizacionId:number, versionId:number, revision:number, plan:PlanAvisos, previo:PlanAvisos|null, cancelar=false) {
  const ids = new Set([...Object.keys(plan.responsables),...Object.keys(previo?.responsables ?? {})]);
  for (const id of ids) {
    const antes = previo?.responsables[id];
    const despues = cancelar ? undefined : plan.responsables[id];
    if (!antes && !despues) continue;
    const ultimo = await tx.avisoFiesta.findFirst({
      where:{cotizacionId,tipo:"orden",clave:{endsWith:":"+id}},
      orderBy:{creado:"desc"},select:{estado:true}
    });
    const pudoLlegar = await tx.avisoFiesta.count({
      where:{cotizacionId,tipo:"orden",clave:{endsWith:":"+id},
        estado:{in:["procesando","incierto","aceptado_por_meta","enviado_por_baileys","simulado"]}}
    })>0;
    if (!despues && !pudoLlegar) {
      await tx.avisoFiesta.updateMany({where:{cotizacionId,tipo:"orden",clave:{endsWith:":"+id},
        estado:{in:["pendiente","fallido"]}},data:{estado:"omitido",detalle:"Encargo retirado antes de enviarse."}});
      continue;
    }
    if (antes && despues && previo && !huboCambio(previo, plan) && JSON.stringify(antes) === JSON.stringify(despues)
         && ultimo && ultimo.estado!=="omitido") continue;
    const cambio = Boolean(antes) && pudoLlegar;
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
    trasladoAntesMin:v.trasladoAntesMin, trasladoDespuesMin:v.trasladoDespuesMin,
    ...(v.desmontajeEvento ? {} : {duracionProvisionalMin:duracionValida(Number(process.env.FIESTAS_DURACION_PROVISIONAL_MIN))}),
    equipos:[...new Set(v.lineas.flatMap(l=>l.servicio?.equipo ? [l.servicio.equipo] : []))],
  };
  return { plan } as const;
}

export async function revisarCambioFinanciero(tx:Tx,cotizacionId:number,id:number) {
  const evento=await tx.eventoOperativo.findUnique({where:{cotizacionId},select:{cancelado:true}});
  if(evento?.cancelado) return {error:"Esta fiesta está cancelada. Para una reserva distinta, crea una cotización nueva."} as const;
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

export type CruceOperativo = {cotizacionId:number; tipo:"responsable"|"personal"|"equipo"; recurso:string; desde:string; hasta:string};
type Franja = {inicio:Date;fin:Date};
type Reclamo = Franja & {tipo:CruceOperativo["tipo"];clave:string;recurso:string;alias?:string};
type Turno = {cotizacionId:number; personaClave:string; persona:string; inicio:string; fin:string};

function minutoCO(valor:string) { return new Date(valor+":00-05:00"); }
function horaLocal(fecha:Date) { return new Date(fecha.getTime()-5*3600_000).toISOString().slice(0,16); }
function deltas(plan:CamposAgenda) {
  const valida=(v?:number)=>Number.isInteger(v) && v!>=0 && v!<=720 ? v! *60_000 : 0;
  return {antes:valida(plan.trasladoAntesMin),despues:valida(plan.trasladoDespuesMin)};
}
function duracionValida(v?:number) {
  return Number.isInteger(v) && v!>=180 && v!<=1440 ? v! : 360;
}

export function duracionProvisional(plan:Pick<CamposAgenda,"desmontajeEvento"|"duracionProvisionalMin">) {
  return plan.desmontajeEvento ? null : duracionValida(plan.duracionProvisionalMin);
}

export function intervaloOperativo(plan:CamposAgenda):Franja {
  const {antes,despues}=deltas(plan);
  const inicio=minutoCO(plan.montajeEvento??plan.fechaEvento).getTime();
  const fin=plan.desmontajeEvento ? minutoCO(plan.desmontajeEvento).getTime() : minutoCO(plan.fechaEvento).getTime()+duracionProvisional(plan)!*60_000;
  return {inicio:new Date(inicio-antes), fin:new Date(fin+despues)};
}
function solapa(a:Franja,b:Franja) { return a.inicio<b.fin && b.inicio<a.fin; }
function normalizarRecurso(nombre:string) {
  return nombre.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/\s+/g," ").trim();
}

export async function detectarCrucesOperativos(tx:Tx,cotizacionId:number,plan:PlanAvisos,priorizarReserva=false):Promise<CruceOperativo[]> {
  const franja=intervaloOperativo(plan);
  const propios=await tx.turnoFiesta.findMany({where:{cotizacionId,activo:true},
    select:{cotizacionId:true,personaClave:true,persona:true,inicio:true,fin:true}});
  // Cada turno tiene su propio intervalo: no sobre-reservar a quien solo hace montaje.
  const inicio=new Date(Math.min(franja.inicio.getTime(),...propios.map(x=>minutoCO(x.inicio).getTime())));
  const fin=new Date(Math.max(franja.fin.getTime(),...propios.map(x=>minutoCO(x.fin).getTime())));
  if (!Number.isFinite(inicio.getTime()) || !Number.isFinite(fin.getTime())) return [];
  const inicioLocal=horaLocal(inicio), finLocal=horaLocal(fin);
  const diasFin=finLocal.slice(0,10);
  const [turnos,nuevos,historicos]=await Promise.all([
    tx.turnoFiesta.findMany({where:{activo:true,cotizacionId:{not:cotizacionId},inicio:{lt:finLocal},fin:{gt:inicioLocal},
      cotizacion:{versionAceptadaId:{not:null}}},
      select:{cotizacionId:true,personaClave:true,persona:true,inicio:true,fin:true}}),
    tx.eventoOperativo.findMany({where:{cancelado:null,cotizacionId:{not:cotizacionId},
      OR:[{inicioOperativo:null},{finOperativo:null},{inicioOperativo:{lt:fin},finOperativo:{gt:inicio}},
        // Planes antiguos sin duración guardada: su fin indexado pudo calcularse con 2 h.
        {inicioOperativo:{lt:fin},AND:[
          {plan:{contains:'"desmontajeEvento":null'}},{NOT:{plan:{contains:'"duracionProvisionalMin":'}}},
        ]}]}}),
    tx.reserva.findMany({where:{confirmada:{not:null},dia:{gte:horaLocal(new Date(inicio.getTime()-86400_000)).slice(0,10),lte:diasFin},
      version:{cotizacionId:{not:cotizacionId}}},
      include:{version:{select:{cotizacionId:true,fechaEvento:true,montajeEvento:true,desmontajeEvento:true,lugar:true,trasladoAntesMin:true,trasladoDespuesMin:true}},
        tareas:{select:{usuarioId:true}},equipos:{select:{nombre:true}}}})
  ]);
  const extra=await tx.eventoOperativo.findMany({where:{cotizacionId:{in:[
    ...turnos.map(x=>x.cotizacionId),...historicos.map(x=>x.version.cotizacionId),...nuevos.map(x=>x.cotizacionId)]}},
    select:{cotizacionId:true,cancelado:true,requiereRevision:true}});
  const pendientes=priorizarReserva ? extra.filter(x=>x.requiereRevision && !x.cancelado) : [];
  const fechas=pendientes.length ? await tx.cotizacion.findMany({where:{id:{in:[cotizacionId,...pendientes.map(x=>x.cotizacionId)]}},
    select:{id:true,aceptadaEn:true}}) : [];
  const fechaPropia=fechas.find(x=>x.id===cotizacionId)?.aceptadaEn?.getTime();
  const posteriores=new Set(pendientes.filter(e=>{
    const fecha=fechas.find(x=>x.id===e.cotizacionId)?.aceptadaEn?.getTime();
    return fechaPropia!==undefined && fecha!==undefined &&
      (fecha>fechaPropia || (fecha===fechaPropia && e.cotizacionId>cotizacionId));
  }).map(x=>x.cotizacionId));
  const excluidos=new Set(extra.filter(x=>x.cancelado).map(x=>x.cotizacionId));
  const migrados=new Set(extra.map(x=>x.cotizacionId));
  const otros=new Map<number,{plan:PlanAvisos|null;turnos:Turno[]}>();
  for(const x of nuevos) {
    if(posteriores.has(x.cotizacionId)) continue;
    const p=JSON.parse(x.plan) as PlanAvisos;
    if (Number.isFinite(intervaloOperativo(p).inicio.getTime())) otros.set(x.cotizacionId,{plan:p,turnos:[]});
  }
  for(const h of historicos) {
    if (migrados.has(h.version.cotizacionId) || !h.version.fechaEvento) continue;
    const p: PlanAvisos={...h.version,fechaEvento:h.version.fechaEvento,anticipoPendiente:false,
      responsables:Object.fromEntries(h.tareas.map(t=>[t.usuarioId,[]])),equipos:h.equipos.map(e=>e.nombre)};
    if (Number.isFinite(intervaloOperativo(p).inicio.getTime())) otros.set(h.version.cotizacionId,{plan:p,turnos:[]});
  }
  for(const t of turnos) {
    if(excluidos.has(t.cotizacionId) || posteriores.has(t.cotizacionId)) continue;
    const actual=otros.get(t.cotizacionId)??{plan:null,turnos:[]};
    actual.turnos.push(t); otros.set(t.cotizacionId,actual);
  }
  const ids=new Set<number>([
    ...Object.keys(plan.responsables).map(Number),
    ...[...otros.values()].flatMap(x=>Object.keys(x.plan?.responsables??{}).map(Number)),
  ]);
  const personas=await tx.usuario.findMany({where:{id:{in:[...ids]}},select:{id:true,nombre:true}});
  const nombres=new Map(personas.map(u=>[u.id,u.nombre]));
  const reclamos=(p:PlanAvisos|null, t:Turno[])=>{
    const salida:Reclamo[]=t.flatMap(x=>{
      const ini=minutoCO(x.inicio), fin=minutoCO(x.fin);
      return ini<fin ? [{tipo:"personal",clave:x.personaClave,recurso:x.persona,inicio:ini,fin}] : [];
    });
    if(!p) return salida;
    const f=intervaloOperativo(p);
    for(const id of Object.keys(p.responsables)) {
      const nombre=nombres.get(Number(id));
      salida.push({...f,tipo:"responsable",clave:id,recurso:nombre??"Responsable #"+id,alias:nombre?normalizarRecurso(nombre):undefined});
    }
    for(const e of p.equipos) salida.push({...f,tipo:"equipo",clave:normalizarRecurso(e),recurso:e});
    return salida;
  };
  const a=reclamos(plan,propios);
  const cruces=new Map<string,CruceOperativo>();
  for(const [id,otro] of otros) for(const b of reclamos(otro.plan,otro.turnos)) for(const x of a) {
    const directo=x.tipo===b.tipo && x.clave===b.clave;
    const cruzado=(x.tipo==="responsable" && b.tipo==="personal" && x.alias===b.clave) ||
      (b.tipo==="responsable" && x.tipo==="personal" && b.alias===x.clave);
    if(!(directo||cruzado) || !solapa(x,b)) continue;
    const tipo=cruzado?"personal":x.tipo;
    const recurso=x.recurso;
    const desde=horaLocal(new Date(Math.max(x.inicio.getTime(),b.inicio.getTime())));
    const hasta=horaLocal(new Date(Math.min(x.fin.getTime(),b.fin.getTime())));
    cruces.set(`${id}:${tipo}:${normalizarRecurso(recurso)}:${desde}:${hasta}`,{cotizacionId:id,tipo,recurso,desde,hasta});
  }
  return [...cruces.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([,c])=>c);
}

function huellaCruces(cruces:CruceOperativo[]) {
  return createHash("sha256").update(JSON.stringify(cruces)).digest("hex");
}

async function retenerOrdenes(tx:Tx,cotizacionId:number) {
  await tx.avisoFiesta.updateMany({where:{cotizacionId,tipo:"orden",estado:{in:["pendiente","fallido"]}},
    data:{estado:"omitido",detalle:"Encargo retenido: hay un cruce operativo por revisar."}});
}

// Los llamadores de aceptación ya adquieren el permiso de escritura SQLite antes
// de leer la versión. Así dos aceptaciones concurrentes no pasan el mismo cruce.
export async function programarAceptacion(tx:Tx,cotizacionId:number,versionId:number,plan:PlanAvisos) {
  const existente=await tx.eventoOperativo.findUnique({where:{cotizacionId}});
  if (existente?.versionId===versionId && !existente.cancelado) return;
  const revision=(existente?.revision??0)+1;
  const previo=existente && !existente.cancelado && existente.planOrdenado ? JSON.parse(existente.planOrdenado) as PlanAvisos:null;
  const cruces=await detectarCrucesOperativos(tx,cotizacionId,plan);
  const requiereRevision=cruces.length>0;
  const intervalo=intervaloOperativo(plan);
  const data={versionId,cancelado:null,actualizado:new Date(),revision,plan:JSON.stringify(plan),requiereRevision,
    inicioOperativo:intervalo.inicio,finOperativo:intervalo.fin,crucesJson:JSON.stringify(cruces),
    motivoResolucion:null,resueltoEn:null,resueltoPorId:null,huellaResolucion:null,
    planOrdenado:requiereRevision ? (existente?.cancelado ? null : existente?.planOrdenado??null) : JSON.stringify(plan)};
  await tx.eventoOperativo.upsert({where:{cotizacionId},create:{cotizacionId,...data},update:data});
  await agenda(tx,cotizacionId,versionId,revision,plan,false,requiereRevision);
  if (requiereRevision) await retenerOrdenes(tx,cotizacionId);
  else await ordenes(tx,cotizacionId,versionId,revision,plan,previo);
}

export async function revisarCrucesEvento(tx:Tx,cotizacionId:number) {
  await tx.$executeRaw`UPDATE "EventoOperativo" SET "revision" = "revision" WHERE 0`;
  const e=await tx.eventoOperativo.findUnique({where:{cotizacionId}});
  if (!e || e.cancelado) return [];
  const plan=JSON.parse(e.plan) as PlanAvisos;
  const cruces=await detectarCrucesOperativos(tx,cotizacionId,plan,true);
  if (e.requiereRevision && !cruces.length) {
    // No autoriza un cruce: los datos actuales ya no muestran solapamiento.
    const revision=e.revision+1, ahora=new Date();
    const previo=e.planOrdenado ? JSON.parse(e.planOrdenado) as PlanAvisos:null;
    const motivo="La franja quedó libre después de actualizar la agenda.";
    await tx.resolucionCruce.create({data:{cotizacionId,versionId:e.versionId,usuarioId:null,motivo,crucesJson:e.crucesJson,creada:ahora}});
    await tx.eventoOperativo.update({where:{cotizacionId},data:{requiereRevision:false,crucesJson:"[]",
      motivoResolucion:motivo,resueltoEn:ahora,resueltoPorId:null,huellaResolucion:null,revision,
      planOrdenado:JSON.stringify(plan),actualizado:ahora}});
    await agenda(tx,cotizacionId,e.versionId,revision,plan);
    await ordenes(tx,cotizacionId,e.versionId,revision,plan,previo);
    return [];
  }
  const requiereRevision=cruces.length>0 && (e.requiereRevision || huellaCruces(cruces)!==e.huellaResolucion);
  const crucesJson=JSON.stringify(cruces);
  if (e.requiereRevision===requiereRevision && e.crucesJson===crucesJson) return cruces;
  const revision=e.revision+(e.requiereRevision===requiereRevision?0:1);
  await tx.eventoOperativo.update({where:{cotizacionId},data:{requiereRevision,crucesJson,revision,actualizado:new Date()}});
  if (!e.requiereRevision && requiereRevision) {
    await retenerOrdenes(tx,cotizacionId);
    await agenda(tx,cotizacionId,e.versionId,revision,plan,false,true);
  }
  return cruces;
}

// Revisa otros eventos retenidos cuando una franja cambia o se libera.
export async function revisarRetenidosRelacionados(tx:Tx,cotizacionId:number) {
  const relacionados=await tx.eventoOperativo.findMany({where:{
    cancelado:null,requiereRevision:true,cotizacionId:{not:cotizacionId},
    crucesJson:{contains:'"cotizacionId":'+cotizacionId+','},
  },select:{cotizacionId:true},orderBy:{cotizacionId:"asc"}});
  for(const otro of relacionados) await revisarCrucesEvento(tx,otro.cotizacionId);
}

export async function resolverCruceOperativo(tx:Tx,{cotizacionId,versionId,usuarioId,motivo}:{
  cotizacionId:number;versionId:number;usuarioId:number;motivo:string;
}) {
  if(!flujoEventos()) return "La coordinación no está disponible.";
  motivo=limpio(motivo,500);
  if(motivo.length<5) return "Anota el motivo de la resolución.";
  await tx.$executeRaw`UPDATE "EventoOperativo" SET "revision" = "revision" WHERE 0`;
  const actor=await tx.usuario.findFirst({where:{id:usuarioId,activo:true,rol:{in:["TIA","ADMIN"]}},select:{id:true}});
  if(!actor) return "No tienes permiso para resolver este cruce.";
  const e=await tx.eventoOperativo.findUnique({where:{cotizacionId}});
  if(!e||e.versionId!==versionId||e.cancelado) return "Revisa la cotización vigente.";
  if(!e.requiereRevision) return "";
  const plan=JSON.parse(e.plan) as PlanAvisos;
  const cruces=await detectarCrucesOperativos(tx,cotizacionId,plan,true);
  const previo=e.planOrdenado ? JSON.parse(e.planOrdenado) as PlanAvisos:null;
  const revision=e.revision+1, ahora=new Date(), crucesJson=JSON.stringify(cruces);
  await tx.resolucionCruce.create({data:{cotizacionId,versionId,usuarioId,motivo,crucesJson,creada:ahora}});
  await tx.eventoOperativo.update({where:{cotizacionId},data:{requiereRevision:false,crucesJson,motivoResolucion:motivo,
    resueltoEn:ahora,resueltoPorId:usuarioId,huellaResolucion:huellaCruces(cruces),revision,
    planOrdenado:JSON.stringify(plan),actualizado:ahora}});
  await agenda(tx,cotizacionId,versionId,revision,plan);
  await ordenes(tx,cotizacionId,versionId,revision,plan,previo);
  return "";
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
  await agenda(tx,evento.cotizacionId,versionId,revision,plan,false,evento.requiereRevision);
}

export async function cancelarEventoOperativo(tx:Tx,cotizacionId:number,versionId:number) {
  const evento = await tx.eventoOperativo.findUnique({where:{cotizacionId}});
  if (!evento || evento.versionId !== versionId || evento.cancelado) return;
  const plan = JSON.parse(evento.plan) as PlanAvisos;
  const revision = evento.revision+1;
  await tx.eventoOperativo.update({where:{cotizacionId},data:{cancelado:new Date(),requiereRevision:false,revision,actualizado:new Date()}});
  await agenda(tx,cotizacionId, versionId,revision,plan,true);
  await retenerOrdenes(tx,cotizacionId);
  if (evento.planOrdenado) {
    const anterior=JSON.parse(evento.planOrdenado) as PlanAvisos;
    await ordenes(tx,cotizacionId,versionId,revision,anterior,anterior,true);
  }
  await revisarRetenidosRelacionados(tx,cotizacionId);
}

export async function programarResumenPrivado(tx:Tx,cotizacionId:number,versionId:number,dia:string,detalle:string,enlace:string) {
  if (!flujoEventos() || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return;
  await poner(tx,`privado:${cotizacionId}:${dia}`,cotizacionId,versionId,"privado",{detalle:limpio(detalle,700),enlace});
}
