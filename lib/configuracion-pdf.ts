import { conEquipo } from "./negocio";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export const negocioInicial = {
  nombre: conEquipo() ? "Serrano’s" : "Happy Day",
  actividad: conEquipo() ? "Floristería · Alquiler" : "Piñatería · Decoración",
  contacto: "",
  condiciones: "",
};

type ConfiguracionPDF = typeof negocioInicial & { logoPNG?: string };

const archivo = () => process.env.FIESTAS_CONFIG_PDF ?? path.resolve("data/configuracion-pdf.json");

export async function leerConfiguracionPDF(): Promise<ConfiguracionPDF> {
  try {
    return { ...negocioInicial, ...JSON.parse(await readFile(/* turbopackIgnore: true */ archivo(), "utf8")) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return negocioInicial;
    throw error;
  }
}

export async function escribirConfiguracionPDF(datos: ConfiguracionPDF) {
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

const logoPorDefecto = conEquipo() ? "/serranos/logo.png" : "/happy-day/logo.png";

export async function logoDelNegocio(datos: ConfiguracionPDF): Promise<Buffer | string> {
  if (datos.logoPNG) return Buffer.from(datos.logoPNG, "base64");
  const ruta = process.env.FIESTAS_LOGO_PDF;
  if (ruta) return readFile(/* turbopackIgnore: true */ ruta);
  return logoPorDefecto;
}

export function logoParaWeb(logo: Buffer | string) {
  if (typeof logo === "string") return logo;
  const tipo = logo[0] === 0xff && logo[1] === 0xd8 ? "jpeg" : "png";
  return `data:image/${tipo};base64,${logo.toString("base64")}`;
}
