import { createHash, randomBytes } from "node:crypto";
import { mkdir, open, readFile } from "node:fs/promises";
import path from "node:path";
import QRCode from "qrcode";
import { generarPDF } from "./pdf";
import { leerImagenesPDF } from "./imagenes-pdf";
import { ErrorFormulario } from "./validacion";

export const patronCodigoPDF = /^[a-f0-9]{32}$/;
const directorio = () => process.env.FIESTAS_PDF_DIR ?? path.resolve("data/pdfs");
export const hashPDF = (archivo: Buffer) => createHash("sha256").update(archivo).digest("hex");

function rutaPDF(codigo: string, publico = false) {
  if (!patronCodigoPDF.test(codigo)) throw new Error("Código de PDF inválido.");
  return path.join(/* turbopackIgnore: true */ directorio(), codigo + (publico ? ".publico.pdf" : ".pdf"));
}

export async function archivoEmitido(codigo: string, hash: string, publico = false) {
  const archivo = await readFile(/* turbopackIgnore: true */ rutaPDF(codigo, publico));
  if (hashPDF(archivo) !== hash) throw new Error("El PDF guardado no coincide con su huella.");
  return archivo;
}

export function enlacePublicoPDF(codigo: string, ruta: "verificar" | "c" = "verificar") {
  const configurada = process.env.FIESTAS_URL_PUBLICA;
  if (!configurada) throw new ErrorFormulario("Pide al administrador configurar la URL pública del PDF.");
  const base = URL.parse(configurada);
  if (!base || base.username || base.password || base.pathname !== "/" || base.search || base.hash ||
      (base.protocol !== "https:" && !(base.protocol === "http:" && ["localhost", "127.0.0.1"].includes(base.hostname)))) {
    throw new ErrorFormulario("La URL pública del PDF debe ser un origen HTTPS.");
  }
  return new URL(`/${ruta}/${codigo}`, base).href;
}

export async function certificarPDF(version: Parameters<typeof generarPDF>[0]) {
  const codigoPDF = randomBytes(16).toString("hex");
  const enlace = enlacePublicoPDF(codigoPDF);
  const qr = await QRCode.toBuffer(enlace, { width: 240, errorCorrectionLevel: "M" });
  const certificacion = {
    qr, enlace, codigoCorto: codigoPDF.slice(0, 12).toUpperCase(), ...(await leerImagenesPDF()),
  };
  const original = await generarPDF(version, certificacion);
  const publico = await generarPDF({
    ...version, cliente: "", telefono: "", lugar: "", fechaEvento: null,
  }, certificacion);
  await mkdir(directorio(), { recursive: true, mode: 0o700 });
  // Las dos copias quedan listas antes de publicar el código en SQLite.
  for (const [archivo, esPublico] of [[original, false], [publico, true]] as const) {
    const destino = await open(/* turbopackIgnore: true */ rutaPDF(codigoPDF, esPublico), "wx", 0o600);
    try {
      await destino.writeFile(archivo);
      await destino.sync();
    } finally {
      await destino.close();
    }
  }
  let codigoCliente = randomBytes(16).toString("hex");
  while (codigoCliente === codigoPDF) codigoCliente = randomBytes(16).toString("hex");
  return { codigoPDF, codigoCliente, sha256PDF: hashPDF(original), sha256PDFPublico: hashPDF(publico) };
}
