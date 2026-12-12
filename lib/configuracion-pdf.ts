import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export const negocioInicial = {
  nombre: "Serrano's",
  actividad: "Floristería · Alquiler · Eventos",
  contacto: "",
  condiciones: "",
};

const archivo = () => process.env.FIESTAS_CONFIG_PDF ?? path.resolve("data/configuracion-pdf.json");

export async function leerConfiguracionPDF(): Promise<typeof negocioInicial> {
  try {
    return { ...negocioInicial, ...JSON.parse(await readFile(/* turbopackIgnore: true */ archivo(), "utf8")) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return negocioInicial;
    throw error;
  }
}

export async function escribirConfiguracionPDF(datos: typeof negocioInicial) {
  const destino = archivo();
  const temporal = destino + "." + randomUUID();
  await mkdir(path.dirname(destino), { mode: 0o700, recursive: true });
  try {
    await writeFile(temporal, JSON.stringify(datos), { mode: 0o600, flag: "wx" });
    await rename(temporal, destino);
  } finally {
    await rm(temporal, { force: true });
  }
}
