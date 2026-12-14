import type { Prisma } from "../generated/prisma/client";
import { calcularTotales } from "./formato";

type Tx = Prisma.TransactionClient;

// Se vuelve a comprobar la disponibilidad al cerrar, dentro de la misma transacción.
export async function coordinar(tx: Tx, id: number, persona: {id:number; nombre:string; rol:string}, datos: FormData) {
  const v = await tx.version.findUnique({where:{id},include:{
    cotizacion:true, lineas:{include:{servicio:true}}, reserva:{include:{tareas:true,equipos:true}}
  }});
  if (!v?.emitida || v.cotizacion.versionAceptadaId !== id) return "Primero registra la aceptación del cliente.";
  if (v.reserva?.confirmada) return "";
  if (datos.get("accion") === "cancelar") {
    // Solo se retiran solicitudes pendientes. Aún no hay dinero registrado.
    if (v.reserva) {
      await tx.tarea.deleteMany({where:{versionId:id}});
      await tx.equipo.deleteMany({where:{versionId:id}});
      await tx.reserva.delete({where:{versionId:id}});
    }
    return "";
  }
  if (!v.fechaEvento) return "Crea una versión con fecha y hora.";
  const inicio = Date.parse(v.fechaEvento + ":00-05:00");
  if (!(inicio > Date.now())) return "Revisa la fecha del evento.";
  const dia = v.fechaEvento.slice(0,10);
  const asignaciones = new Map<number,string[]>();
  const equipos = new Set<string>();
  if (!v.reserva) {
    if (datos.get("accion") !== "solicitar") return "Recarga para revisar las tareas.";
    const responsablesPorMontaje = new Map<number,string>();
    for (const l of v.lineas) {
      const s = l.servicio;
      if (s?.equipo) equipos.add(s.equipo);
      const ids = datos.getAll("personal-"+l.id).map(Number);
      if (s?.responsableId && s.personas !== 0 && !ids.length) ids.push(s.responsableId);
      const necesarios = s?.personas ?? 1;
      if (new Set(ids).size !== necesarios || ids.length !== necesarios)
        return "Revisa el personal de "+l.descripcion+". Se necesitan "+necesarios+".";
      // El cálculo de costos contempla un solo montaje por servicio.
      if (s) {
        const grupo = ids.slice().sort((a,b)=>a-b).join(",");
        if (responsablesPorMontaje.has(s.id) && responsablesPorMontaje.get(s.id)!==grupo)
          return "Usa el mismo personal en las líneas repetidas de "+l.descripcion+".";
        responsablesPorMontaje.set(s.id,grupo);
      }
      for (const usuario of ids) {
        if (!Number.isSafeInteger(usuario) || usuario <= 0 || usuario > 2147483647) return "Revisa el responsable.";
        const partes = asignaciones.get(usuario) ?? [];
        partes.push(l.cantidad+" × "+l.descripcion+" · "+l.incluye);
        asignaciones.set(usuario,partes);
      }
    }
  } else {
    if (datos.get("accion") !== "cerrar") return "";
    if (v.reserva.tareas.some(t=>t.respuesta !== "Aceptada")) return "Faltan aceptaciones del equipo.";
    for (const t of v.reserva.tareas) asignaciones.set(t.usuarioId,[]);
    for (const e of v.reserva.equipos) equipos.add(e.nombre);
  }
  const ids = [...asignaciones.keys()];
  const activos = await tx.usuario.count({where:{id:{in:ids},activo:true,rol:"RESPONSABLE"}});
  if (activos !== ids.length) return "Selecciona solo responsables activos.";
  const cruce = await tx.reserva.findFirst({where:{dia,versionId:{not:id},confirmada:{not:null},OR:[
    {tareas:{some:{usuarioId:{in:ids}}}}, {equipos:{some:{nombre:{in:[...equipos]}}}}
  ]}});
  if (cruce) return "Ya hay personal o equipo reservado ese día. Revisa la agenda.";
  if (!v.reserva) {
    await tx.reserva.create({data:{
      versionId:id, dia, coordinador:persona.id, limite:new Date(Math.min(inicio,Date.now()+86400000)),
      tareas:{create:[...asignaciones].map(([usuarioId,partes])=>({usuarioId,detalle:partes.join("\n")}))},
      equipos:{create:[...equipos].map(nombre=>({nombre}))}
    }});
    return "";
  }
  const excepcion = persona.rol === "ADMIN" && datos.get("excepcion")==="si" ? persona.nombre : null;
  const recibido = Number(datos.get("monto"));
  const metodo = String(datos.get("metodo") ?? "");
  const {total} = calcularTotales(v.lineas,v.descuento,v.anticipo);
  if (excepcion && recibido) return "Usa la excepción solo si no recibiste dinero.";
  if (!excepcion && (!Number.isInteger(recibido) || recibido < Math.max(1,v.anticipo) ||
      recibido > Math.min(total,999999999) || !["Efectivo","Transferencia","Otro"].includes(metodo)))
    return "Registra el anticipo recibido y el método, o solicita una excepción al administrador.";
  await tx.reserva.update({where:{versionId:id,confirmada:null},data:{
    confirmadoPor: persona.id, confirmada:new Date(), recibido:excepcion ? 0 : recibido, metodo:excepcion ? null : metodo, excepcion
  }});
  return "";
}

export async function responderTarea(tx: Tx, id:number, usuarioId:number, respuesta:string) {
  if (!["Aceptada","Rechazada"].includes(respuesta)) return;
  await tx.tarea.updateMany({where:{id,usuarioId,respuesta:"Pendiente",reserva:{confirmada:null}},
    data:{respuesta,respondida:new Date()}});
}
