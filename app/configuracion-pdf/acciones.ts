"use server";

import { revalidatePath } from "next/cache";
import { guardarImagenesPDF } from "../../lib/imagenes-pdf";
import { exigirRol } from "../../lib/auth";
import { escribirConfiguracionPDF } from "../../lib/configuracion-pdf";
import { ErrorFormulario, texto } from "../../lib/validacion";

export async function guardarConfiguracionPDF(_anterior: string, form: FormData) {
  await exigirRol("ADMIN");
  try {
    const unaLinea = (campo: string, etiqueta: string, maximo: number, opcional = false) =>
      texto(form.get(campo), etiqueta, maximo, opcional).replace(/\s+/g, " ");
    const condiciones = texto(form.get("condiciones"), "las condiciones", 500, true);
    if (condiciones.split(/\r?\n/).length > 8) {
      throw new ErrorFormulario("Usa hasta ocho líneas de condiciones.");
    }
    await escribirConfiguracionPDF({
      nombre: unaLinea("nombre", "el nombre", 55),
      actividad: unaLinea("actividad", "la actividad", 75, true),
      contacto: unaLinea("contacto", "el contacto", 75, true),
      condiciones,
    });
    return "Configuración guardada.";
  } catch (error) {
    if (error instanceof ErrorFormulario) return error.message;
    throw error;
  }
}

export async function actualizarImagenesPDF(_anterior: string, form: FormData) {
  await exigirRol("ADMIN");
  try {
    await guardarImagenesPDF(form);
    revalidatePath("/configuracion-pdf");
    return "Imágenes guardadas para futuras emisiones.";
  } catch (error) {
    if (error instanceof ErrorFormulario) return error.message;
    throw error;
  }
}
