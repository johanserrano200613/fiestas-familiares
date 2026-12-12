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

function rutaPDF(codigo: string) {
  if (!patronCodigoPDF.test(codigo)) throw new Error("Código de PDF inválido.");
  return path.join(directorio(), codigo + ".pdf");
}

export async function archivoEmitido(codigo: string, hash: string) {
  const archivo = await readFile(rutaPDF(codigo));
  if (hashPDF(archivo) !== hash) throw new Error("El PDF guardado no coincide con su huella.");
  return archivo;
}

export async function certificarPDF(version: Parameters<typeof generarPDF>[0]) {
  const configurada = process.env.FIESTAS_URL_PUBLICA;
  if (!configurada) throw new ErrorFormulario("Pide al administrador configurar la URL pública del PDF.");
  const base = URL.parse(configurada);
  if (!base || base.username || base.password || base.pathname !== "/" || base.search || base.hash ||
      (base.protocol !== "https:" && !(base.protocol === "http:" && ["localhost", "127.0.0.1"].includes(base.hostname)))) {
    throw new ErrorFormulario("La URL pública del PDF debe ser un origen HTTPS.");
  }
  const codigoPDF = randomBytes(16).toString("hex");
  const enlace = new URL("/verificar/" + codigoPDF, base).href;
  const qr = await QRCode.toBuffer(enlace, { width: 240, errorCorrectionLevel: "M" });
  const archivo = await generarPDF(version, {
    qr, enlace, codigoCorto: codigoPDF.slice(0, 12).toUpperCase(), ...(await leerImagenesPDF()),
  });
  await mkdir(directorio(), { recursive: true, mode: 0o700 });
  // El archivo se escribe antes de hacer visible la certificación en SQLite.
  const destino = await open(rutaPDF(codigoPDF), "wx", 0o600);
  try {
    await destino.writeFile(archivo);
    await destino.sync();
  } finally {
    await destino.close();
  }
  return { codigoPDF, sha256PDF: hashPDF(archivo) };
}
