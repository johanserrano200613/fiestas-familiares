"use server";

import { Prisma } from "../../generated/prisma/client";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { exigirRol } from "../../lib/auth";
import { incluirVersion, leerCotizacion } from "../../lib/cotizacion";
import { certificarPDF } from "../../lib/certificacion-pdf";
import { db } from "../../lib/db";
import { flujoEventos } from "../../lib/negocio";
import { hoyColombia, leerPlanAceptacion, programarAceptacion, revisarCambioFinanciero } from "../../lib/avisos-fiesta";
import { ErrorFormulario } from "../../lib/validacion";

export async function guardarCotizacion(id: number | null, revision: number, _error: string, form: FormData) {
  const usuario = await exigirRol("TIA", "ADMIN");
  const anterior = id === null ? null : await db.version.findUnique({ where: { id }, include: incluirVersion });
  if (id !== null && !anterior) notFound();
  if (anterior?.emitida || (anterior && anterior.revision !== revision)) {
    return "Esta versión cambió. Recarga la página para ver la versión actual.";
  }

  let versionId: number;
  try {
    const { cabecera, lineas } = await leerCotizacion(form, anterior, usuario.rol === "ADMIN");
    const emitida = form.get("operacion") === "emitir" ? new Date() : null;

    versionId = await db.$transaction(async (tx) => {
      // La revisión evita sobrescribir otro guardado del mismo borrador.
      const version = anterior
        ? await tx.version.update({
          where: { id: anterior.id, revision, emitida: null },
          data: { ...cabecera, emitida, revision: { increment: 1 }, lineas: { deleteMany: {}, create: lineas } },
        })
        : (await tx.cotizacion.create({
          data: { creadorId: usuario.id, versiones: { create: { ...cabecera, numero: 1, emitida, lineas: { create: lineas } } } },
          include: { versiones: true },
        })).versiones[0];

      if (emitida) {
        let datos;
        try {
          datos = await certificarPDF({ ...version, lineas });
        } catch (error) {
          if (error instanceof ErrorFormulario) throw error;
          console.error("Falló la creación del PDF certificado", version.id, error);
          throw new ErrorFormulario("No se pudo guardar el PDF. Puedes volver a intentar la emisión.");
        }
        await tx.version.update({ where: { id: version.id }, data: datos });
      }
      return version.id;
    }, { timeout: 15_000 });
  } catch (error) {
    if (error instanceof ErrorFormulario) return error.message;
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return "Los datos cambiaron mientras editabas. Recarga la página e inténtalo de nuevo.";
    }
    throw error;
  }
  revalidatePath("/cotizaciones");
  redirect(`/cotizaciones/${versionId}`);
}

export async function crearVersion(id: number) {
  await exigirRol("TIA", "ADMIN");
  const origen = await db.version.findUnique({ where: { id }, include: incluirVersion });
  if (!origen?.emitida) notFound();
  const ultima = origen.cotizacion.versiones[0];
  if (!ultima.emitida || ultima.id !== id) redirect(`/cotizaciones/${ultima.id}`);

  const { cliente, telefono, fechaEvento, montajeEvento, desmontajeEvento, trasladoAntesMin, trasladoDespuesMin, presupuestoInterno, lugar, vigencia, descuento, anticipo } = origen;
  let versionId: number;
  try {
    const nueva = await db.version.create({
      data: {
        cotizacionId: origen.cotizacionId, numero: origen.numero + 1,
        cliente, telefono, fechaEvento, montajeEvento, desmontajeEvento, trasladoAntesMin, trasladoDespuesMin, presupuestoInterno, lugar, vigencia, descuento, anticipo,
        lineas: { createMany: { data: origen.lineas.map(({ id: _id, versionId: _version, ...linea }) => linea) } },
      },
    });
    versionId = nueva.id;
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    const existente = await db.version.findFirstOrThrow({
      where: { cotizacionId: origen.cotizacionId }, orderBy: { numero: "desc" },
    });
    versionId = existente.id;
  }
  revalidatePath("/cotizaciones");
  redirect(`/cotizaciones/${versionId}`);
}

export async function marcarEnviada(id: number) {
  await exigirRol("TIA", "ADMIN");
  await db.version.updateMany({
    where: { id, emitida: { not: null }, enviada: null },
    data: { enviada: new Date() },
  });
  revalidatePath("/cotizaciones");
  revalidatePath(`/cotizaciones/${id}`);
}

export async function marcarAceptada(
  id: number,
  aceptadaAnteriorId: number | null,
  eventoAnteriorId: number | null,
  _estado: string,
  form: FormData,
) {
  const usuario = await exigirRol("TIA", "ADMIN");
  const version = await db.version.findFirst({
    where: { id, ...(flujoEventos() ? { emitida: { not:null } } : { enviada:{not:null} }) }, select: { cotizacionId: true },
  });
  if (!version) notFound();
  if (aceptadaAnteriorId === id) return "";
  if (aceptadaAnteriorId !== null && form.get("confirmar") !== "si") {
    return "Confirma el reemplazo antes de registrar la aceptación.";
  }

  const registrada = await db.$transaction(async (tx) => {
    await tx.$executeRaw`UPDATE "Cotizacion" SET "id" = "id" WHERE 0`;
    let plan;
    if (flujoEventos()) {
      const candidata = await tx.version.findFirst({
        where:{cotizacionId:version.cotizacionId,emitida:{not:null}},orderBy:{numero:"desc"}
      });
      if (candidata?.id !== id || candidata.revocado || candidata.vigencia < hoyColombia()) return "Solo se acepta la última versión vigente.";
      const lectura = await leerPlanAceptacion(tx,id);
      if (!lectura.plan) return lectura.error;
      const finanzas = await revisarCambioFinanciero(tx,version.cotizacionId,id);
      if (finanzas.anticipoPendiente === undefined) return finanzas.error;
      plan = { ...lectura.plan, anticipoPendiente:finanzas.anticipoPendiente };
    }
    if (aceptadaAnteriorId && await tx.reserva.findUnique({where:{versionId:aceptadaAnteriorId}})) return false;
    const registradaEn = new Date();
    const resultado = await tx.cotizacion.updateMany({
      where: {
        id: version.cotizacionId,
        versionAceptadaId: aceptadaAnteriorId,
        historialAceptaciones: eventoAnteriorId === null
          ? { none: {} }
          : { some: { id: eventoAnteriorId }, none: { id: { gt: eventoAnteriorId } } },
      },
      data: { versionAceptadaId: id, aceptadaEn: registradaEn, aceptadaPorId: usuario.id },
    });

    if (resultado.count > 0) {
      await tx.aceptacionCotizacion.create({
        data: { cotizacionId: version.cotizacionId, versionId: id, usuarioId: usuario.id, registradaEn },
      });
      if (plan) await programarAceptacion(tx,version.cotizacionId,id,plan);
      return true;
    }

    // Un segundo toque a la misma versión no agrega otro registro.
    const cotizacion = await tx.cotizacion.findUniqueOrThrow({ where: { id: version.cotizacionId } });
    return cotizacion.versionAceptadaId === id;
  });

  if (typeof registrada === "string") return registrada;
  if (!registrada) return "Revisa el historial y la agenda. Una versión con reserva activa no se puede reemplazar.";
  revalidatePath("/cotizaciones");
  revalidatePath("/cotizaciones/[version]", "page");
  return "";
}

export async function retirarEnlace(id:number, form:FormData) {
  await exigirRol("ADMIN","TIA");
  if (form.get("confirmar") !== "si") return;
  await db.version.updateMany({where:{id,emitida:{not:null}},data:{revocado:true}});
  revalidatePath("/cotizaciones/"+id);
}
