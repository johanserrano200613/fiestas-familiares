"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "../../generated/prisma/client";
import { exigirRol } from "../../lib/auth";
import { db } from "../../lib/db";
import { ErrorFormulario, texto } from "../../lib/validacion";

export async function guardarPlantilla(versionId: number, _estado: { mensaje: string; ok: boolean }, form: FormData) {
  await exigirRol("TIA", "ADMIN");
  try {
    const nombre = texto(form.get("nombre"), "el nombre de la plantilla", 60).replace(/\s+/g, " ");
    const version = await db.version.findUnique({
      where: { id: versionId },
      select: { lineas: { orderBy: { orden: "asc" }, select: { servicioId: true, cantidad: true } } },
    });
    const lineas = (version?.lineas ?? []).flatMap(({ servicioId, cantidad }) =>
      servicioId === null ? [] : [{ servicioId, cantidad }]);
    if (!lineas.length) throw new ErrorFormulario("Agrega al menos un servicio del catálogo a la cotización.");
    await db.plantillaCotizacion.create({ data: { nombre, lineas: { create: lineas } } });
    revalidatePath("/cotizaciones/nueva");
    return { mensaje: "Plantilla guardada.", ok: true };
  } catch (error) {
    if (error instanceof ErrorFormulario) return { mensaje: error.message, ok: false };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { mensaje: "Ya existe una plantilla con ese nombre.", ok: false };
    }
    throw error;
  }
}
