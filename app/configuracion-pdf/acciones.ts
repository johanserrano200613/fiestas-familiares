"use server";

import { revalidatePath } from "next/cache";
import { guardarImagenesPDF } from "../../lib/imagenes-pdf";
import { exigirRol } from "../../lib/auth";
import sharp from "sharp";
import { escribirConfiguracionPDF, leerConfiguracionPDF } from "../../lib/configuracion-pdf";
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
    const anterior = await leerConfiguracionPDF();
    const archivo = form.get("logo");
    let logoPNG = form.get("quitar-logo") === "on" ? undefined : anterior.logoPNG;
    if (archivo instanceof File && archivo.size) {
      if (archivo.size > 512_000) throw new ErrorFormulario("El logo admite hasta 500 KB.");
      try {
        const imagen = sharp(Buffer.from(await archivo.arrayBuffer()), { limitInputPixels: 4_000_000 });
        const { format } = await imagen.metadata();
        if (format !== "png" && format !== "jpeg") throw new Error("Formato inválido.");
        logoPNG = (await imagen.rotate().resize({ width: 240, height: 240, fit: "inside", withoutEnlargement: true })
          .png().toBuffer()).toString("base64");
      } catch {
        throw new ErrorFormulario("Carga un logo PNG o JPEG válido.");
      }
    }
    await escribirConfiguracionPDF({
      nombre: unaLinea("nombre", "el nombre", 55),
      actividad: unaLinea("actividad", "la actividad", 75, true),
      contacto: unaLinea("contacto", "el contacto", 75, true),
      condiciones, logoPNG,
    });
    revalidatePath("/", "layout");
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
