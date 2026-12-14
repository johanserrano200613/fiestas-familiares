"use server";

import { conEquipo } from "../../lib/negocio";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirRol } from "../../lib/auth";
import { db } from "../../lib/db";
import { MAX_PRECIO } from "../../lib/formato";
import { entero, ErrorFormulario, texto } from "../../lib/validacion";

export async function guardarServicio(id: number | null, _anterior: string, form: FormData) {
  await exigirRol("ADMIN");

  try {
    const opcional = (campo: string, etiqueta: string, maximo = MAX_PRECIO) => {
      const valor = form.get(campo);
      return valor === null || valor === "" ? null : entero(valor, etiqueta, maximo);
    };
    const minimo = opcional("minimo", "el mínimo");
    const maximo = opcional("maximo", "el máximo");
    const responsableId = !conEquipo() ? null : opcional("responsable", "el responsable", 2_147_483_647);
    if (minimo !== null && maximo !== null && minimo > maximo) {
      throw new ErrorFormulario("El precio mínimo debe ser menor o igual al máximo.");
    }
    if (responsableId !== null && !await db.usuario.findFirst({
      where: { id: responsableId, rol: "RESPONSABLE", activo: true },
    })) throw new ErrorFormulario("Selecciona un responsable activo.");

    const datos = {
      nombre: texto(form.get("nombre"), "servicio", 100),
      categoria: texto(form.get("categoria"), "categoría", 60),
      unidad: texto(form.get("unidad"), "unidad", 30),
      incluye: texto(form.get("incluye"), "qué incluye", 800),
      precioBase: opcional("precioBase", "el precio base"),
      minimo, maximo, responsableId,
      costoUnidad: opcional("costoUnidad","el costo unitario"),
      personas: opcional("personas","el personal",100),
      horas: opcional("horas","las horas",720),
      tarifa: opcional("tarifa","la tarifa"),
      equipo: conEquipo() ? texto(form.get("equipo") ?? "", "equipo",60,true).toLowerCase().replace(/\s+/g," ") || null : null,
      activo: form.get("activo") === "on",
      ejemplo: form.get("ejemplo") === "on",
    };

    if (id === null) await db.servicio.create({ data: datos });
    else await db.servicio.update({ where: { id }, data: datos });
  } catch (error) {
    if (error instanceof ErrorFormulario) return error.message;
    throw error;
  }

  revalidatePath("/catalogo");
  redirect("/catalogo");
}
