import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { ErrorFormulario } from "./validacion";

const ruta = () => process.env.FIESTAS_IMAGENES_PDF ?? path.resolve("data/imagenes-pdf.json");
const tipos = ["sello", "firma"] as const;
type Imagenes = Partial<Record<(typeof tipos)[number], string>>;

async function leer(): Promise<Imagenes> {
  try {
    return JSON.parse(await readFile(/* turbopackIgnore: true */ ruta(), "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
}

export async function leerImagenesPDF() {
  const datos = await leer();
  return {
    sello: datos.sello ? Buffer.from(datos.sello, "base64") : undefined,
    firma: datos.firma ? Buffer.from(datos.firma, "base64") : undefined,
  };
}

export async function guardarImagenesPDF(formulario: FormData) {
  const datos = await leer();
  for (const tipo of tipos) {
    const archivo = formulario.get(tipo);
    if (archivo instanceof File && archivo.size) {
      if (archivo.size > 512_000) throw new ErrorFormulario("Cada imagen admite hasta 500 KB.");
      try {
        const imagen = sharp(Buffer.from(await archivo.arrayBuffer()), { limitInputPixels: 4_000_000 });
        const { format } = await imagen.metadata();
        if (format !== "png" && format !== "jpeg") throw new Error("Formato inválido.");
        datos[tipo] = (await imagen.rotate().resize({ width: 600, height: 300, fit: "inside",
          withoutEnlargement: true }).png().toBuffer()).toString("base64");
      } catch {
        throw new ErrorFormulario("Carga una imagen PNG o JPEG válida para " + tipo + ".");
      }
    } else if (formulario.get("quitar-" + tipo) === "on") {
      delete datos[tipo];
    }
  }
  const destino = ruta();
  const temporal = destino + "." + randomUUID();
  await mkdir(path.dirname(destino), { recursive: true, mode: 0o700 });
  try {
    await writeFile(temporal, JSON.stringify(datos), { flag: "wx", mode: 0o600 });
    await rename(temporal, destino);
  } finally {
    await rm(temporal, { force: true });
  }
}
