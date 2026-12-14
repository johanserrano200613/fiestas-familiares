"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { Prisma } from "../../generated/prisma/client";
import { exigirRol } from "../../lib/auth";
import { programarActualizacionAgenda, revisarCrucesEvento, revisarRetenidosRelacionados } from "../../lib/avisos-fiesta";
import { db } from "../../lib/db";
import { hoyColombia, resumirFiesta } from "../../lib/finanzas";
import { calcularTotales, MAX_PRECIO } from "../../lib/formato";
import { leerPresupuesto } from "../../lib/presupuesto";
import { flujoEventos } from "../../lib/negocio";
import { entero, ErrorFormulario, texto } from "../../lib/validacion";

function fecha(form: FormData, nombre: string, opcional = false) {
  const dato = String(form.get(nombre) ?? "");
  if (!dato && opcional) return null;
  const d = new Date(dato + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dato) || !Number.isFinite(+d) || d.toISOString().slice(0, 10) !== dato) {
    throw new ErrorFormulario("Revisa la fecha.");
  }
  return dato;
}

function horario(form: FormData, campo: string) {
  const v = texto(form.get(campo),campo,16);
  const fecha = new Date(v+":00Z");
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) || !Number.isFinite(+fecha) || fecha.toISOString().slice(0,16)!==v) throw new ErrorFormulario("Revisa el horario.");
  return v;
}

export async function registrarFinanzas(versionId: number, _estado: string, form: FormData) {
  const usuario = await exigirRol("TIA", "ADMIN");
  if (!flujoEventos()) return "No disponible para este negocio.";
  const operacion = form.get("operacion");
  try {
    await db.$transaction(async tx => {
      const v = await tx.version.findUnique({ where: { id: versionId }, include: {
        lineas: true, reserva: true, cotizacion: { include: { cargos: true, movimientos: true } },
      } });
      if (!v?.emitida || v.cotizacion.versionAceptadaId !== v.id) throw new ErrorFormulario("Abre la versión aceptada.");
      const c = v.cotizacion;
      const total = calcularTotales(v.lineas, v.descuento, v.anticipo).total;
      const [evento, resolucion]=await Promise.all([
        tx.eventoOperativo.findUnique({where:{cotizacionId:c.id},select:{cancelado:true}}),
        tx.decisionFiesta.findUnique({where:{clave:`devolucion:${c.id}:${v.id}`}}),
      ]);
      const cancelada=!!evento?.cancelado;
      const f = resumirFiesta(total, v.costoEstimado, c.cargos, c.movimientos, v.reserva?.recibido ?? 0,
        {cancelada,devuelto:resolucion?.monto??0});
      if (operacion === "reabrir") {
        if (usuario.rol !== "ADMIN") throw new ErrorFormulario("Pide al administrador reabrir el cierre.");
        await tx.cotizacion.update({ where: { id:c.id }, data: { cierreFinanciero:null, cierreFinancieroPorId:null } });
        return;
      }
      if (c.cierreFinanciero) throw new ErrorFormulario("Esta fiesta ya está cerrada.");
      if (cancelada && ["turno","quitarTurno","cobro","vencimiento"].includes(String(operacion))) {
        throw new ErrorFormulario("Esta fiesta está cancelada.");
      }
      if (operacion === "turno") {
        const persona=texto(form.get("persona"),"nombre",100);
        const personaClave=persona.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/\s+/g," ").trim();
        const servicioClave=texto(form.get("servicio"),"servicio",40);
        const servicio=leerPresupuesto(v.presupuestoInterno)?.grupos.find(g=>g.clave===servicioClave && g.personas!==0);
        const inicio=horario(form,"inicio"), fin=horario(form,"fin");
        if (!servicio || fin<=inicio) throw new ErrorFormulario("Elige un servicio y un horario de salida posterior a la llegada.");
        const existe=await tx.turnoFiesta.findFirst({where:{cotizacionId:c.id,activo:true,personaClave,servicioClave,inicio,fin}});
        if (!existe) {
          await tx.turnoFiesta.create({data:{cotizacionId:c.id,persona,personaClave,servicioClave,servicio:servicio.nombre,inicio,fin,creadoPorId:usuario.id}});
          await revisarCrucesEvento(tx,c.id);
        }
      } else if (operacion === "quitarTurno") {
        const turno=entero(form.get("turno"),"turno",2_147_483_647,1);
        await tx.turnoFiesta.updateMany({where:{id:turno,cotizacionId:c.id,activo:true},data:{activo:false}});
        await revisarCrucesEvento(tx,c.id);
        await revisarRetenidosRelacionados(tx,c.id);
      } else if (operacion === "vencimiento") {
        await tx.cotizacion.update({ where: { id:c.id }, data: { venceCobro:fecha(form,"vence",true) } });
      } else if (operacion === "cargo") {
        if (usuario.rol!=="ADMIN" && form.get("pagadero")==="no") throw new ErrorFormulario("Ese ajuste es de administración.");
        await tx.cargoFiesta.create({ data: {
          cotizacionId:c.id, beneficiario:texto(form.get("persona"),"persona o proveedor",100),
          concepto:texto(form.get("concepto"),"concepto",160), monto:entero(form.get("monto"),"el costo acordado",MAX_PRECIO,1),
          pagadero:form.get("pagadero") !== "no", vence:fecha(form,"vence",true), creadoPorId:usuario.id,
        } });
      } else if (operacion === "anularCargo") {
        const cargoId = entero(form.get("cargo"),"el costo",2_147_483_647,1);
        const cargo = c.cargos.find(x => x.id === cargoId && !x.anulado);
        if (!cargo || (!cargo.pagadero && usuario.rol!=="ADMIN") || (f.pagadoPorCargo.get(cargoId) ?? 0) !== 0) throw new ErrorFormulario("Primero corrige los pagos de ese costo.");
        await tx.cargoFiesta.update({ where:{id:cargo.id}, data:{
          anulado:new Date(), anuladoPorId:usuario.id, motivoAnulacion:texto(form.get("nota"),"motivo",160),
        } });
      } else if (operacion === "cobro" || operacion === "pago") {
        const clave = texto(form.get("clave"),"identificador",64);
        if (!/^[\da-f-]{36}$/i.test(clave)) throw new ErrorFormulario("Recarga el formulario e intenta de nuevo.");
        const existente = await tx.movimientoFiesta.findUnique({ where: { clave } });
        if (existente?.cotizacionId === c.id && existente.tipo === operacion) return;
        const monto = entero(form.get("monto"),"el monto",MAX_PRECIO,1);
        const medio = texto(form.get("medio"),"el medio",25);
        if (!["Efectivo","Transferencia","Otro"].includes(medio)) throw new ErrorFormulario("Selecciona un medio.");
        const dia = fecha(form,"fecha")!;
        if (dia > hoyColombia()) throw new ErrorFormulario("Registra solo movimientos que ya ocurrieron.");
        const cargoId = operacion === "pago" ? entero(form.get("cargo"),"el costo",2_147_483_647,1) : null;
        const cargo = c.cargos.find(x => x.id === cargoId && !x.anulado && x.pagadero);
        if (operacion === "pago" && (!cargo || monto > cargo.monto - (f.pagadoPorCargo.get(cargo.id) ?? 0))) {
          throw new ErrorFormulario("El pago supera lo pendiente de ese costo.");
        }
        if (operacion === "cobro" && monto > f.porCobrar) throw new ErrorFormulario("El cobro supera el saldo del cliente.");
        await tx.movimientoFiesta.create({ data:{
          clave, cotizacionId:c.id, cargoId, tipo:operacion, monto, medio, fecha:dia,
          persona:cargo?.beneficiario ?? texto(form.get("persona"),"quién recibió el cobro",100),
          nota:texto(String(form.get("nota") ?? ""),"nota",160,true) || null, creadoPorId:usuario.id,
        } });
        if (operacion === "cobro" && f.cobrado<v.anticipo && f.cobrado+monto>=v.anticipo) {
          await programarActualizacionAgenda(tx,versionId,{anticipoPendiente:false});
        }
      } else if (operacion === "revertir") {
        const originalId = entero(form.get("movimiento"),"el movimiento",2_147_483_647,1);
        const m = c.movimientos.find(x => x.id === originalId && x.reversaDeId === null);
        if (!m) throw new ErrorFormulario("No se encontró ese movimiento.");
        if (m.tipo==="cobro" && resolucion) throw new ErrorFormulario("La devolución ya fue conciliada. No se puede cambiar el cobro.");
        if (c.movimientos.some(x => x.reversaDeId === m.id)) return;
        await tx.movimientoFiesta.create({ data:{
          clave:"reversa:"+m.id, cotizacionId:c.id, cargoId:m.cargoId, tipo:m.tipo, monto:m.monto, medio:m.medio,
          fecha:hoyColombia(), persona:m.persona, nota:texto(form.get("nota"),"motivo de corrección o devolución",160),
          creadoPorId:usuario.id, reversaDeId:m.id,
        } });
        if (m.tipo==="cobro" && f.cobrado>=v.anticipo && f.cobrado-m.monto<v.anticipo) {
          await programarActualizacionAgenda(tx,versionId,{anticipoPendiente:true});
        }
      } else if (operacion === "cerrar") {
        if (cancelada && f.cobrado>0 && !resolucion) throw new ErrorFormulario("Primero registra la decisión sobre la devolución.");
        if (form.get("confirmar") !== "si" || (!cancelada && !c.cargos.some(x=>!x.anulado))) throw new ErrorFormulario("Registra y confirma todos los costos reales.");
        if (f.porCobrar !== 0 || f.porPagar !== 0) throw new ErrorFormulario("Aún quedan cobros o pagos pendientes.");
        await tx.cotizacion.update({where:{id:c.id},data:{cierreFinanciero:new Date(),cierreFinancieroPorId:usuario.id}});
      } else {
        throw new ErrorFormulario("Operación no válida.");
      }
    });
  } catch (error) {
    if (error instanceof ErrorFormulario) return error.message;
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002","P2034"].includes(error.code)) return "Otro guardado cambió la ficha. Recarga antes de volver a intentar.";
    console.error("No se pudo guardar un movimiento de fiesta", versionId);
    return "No se pudo guardar. Revisa la ficha antes de volver a intentar.";
  }
  revalidatePath("/cotizaciones/" + versionId);
  revalidatePath("/agenda");
  return "Guardado. "+randomUUID();
}
