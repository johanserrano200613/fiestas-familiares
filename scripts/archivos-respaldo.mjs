import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const [directorio, origenPDF] = process.argv.slice(2);
if (!directorio) throw new Error("Indica el directorio del respaldo.");
const db = new DatabaseSync(path.join(directorio, "copia.sqlite"), { readOnly: true });
try {
  const integridad = db.prepare("PRAGMA integrity_check").all();
  if (integridad.length !== 1 || integridad[0].integrity_check !== "ok") throw new Error("Copia SQLite inválida.");
  const campos = db.prepare("PRAGMA table_info('Version')").all().map(({ name }) => name);
  if (campos.includes("codigoPDF")) {
    const campoPublico = campos.includes("sha256PDFPublico") ? "sha256PDFPublico" : "NULL AS sha256PDFPublico";
    const versiones = db.prepare(`SELECT codigoPDF, sha256PDF, ${campoPublico} FROM Version
      WHERE codigoPDF IS NOT NULL OR sha256PDF IS NOT NULL`).iterate();
    const destinoPDF = path.join(directorio, "pdfs");
    if (origenPDF) await mkdir(destinoPDF, { mode: 0o700, recursive: true });
    for (const { codigoPDF, sha256PDF, sha256PDFPublico } of versiones) {
      if (!codigoPDF || !/^[a-f0-9]{32}$/.test(codigoPDF) || !sha256PDF) {
        throw new Error("Registro de certificación incompleto.");
      }
      for (const [sufijo, esperado] of [[".pdf", sha256PDF], [".publico.pdf", sha256PDFPublico]]) {
        if (!esperado) continue;
        const nombre = codigoPDF + sufijo;
        const destino = path.join(destinoPDF, nombre);
        if (origenPDF) await copyFile(path.join(origenPDF, nombre), destino);
        const hash = createHash("sha256");
        for await (const parte of createReadStream(destino)) hash.update(parte);
        if (hash.digest("hex") !== esperado) throw new Error("PDF de respaldo con huella incorrecta: " + nombre);
      }
    }
  }

  if (origenPDF) {
    for (const [variable, nombre] of [
      ["FIESTAS_CONFIG_PDF", "configuracion-pdf.json"], ["FIESTAS_IMAGENES_PDF", "imagenes-pdf.json"],
    ]) {
      try {
        await copyFile(process.env[variable] || path.join("/var/lib/fiestas", nombre), path.join(directorio, nombre));
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    if (process.env.FIESTAS_LOGO_PDF) {
      await copyFile(process.env.FIESTAS_LOGO_PDF, path.join(directorio, "logo-pdf"));
    }
  }
  const { cotizaciones, versiones } = db.prepare(`SELECT (SELECT count(*) FROM Cotizacion) AS cotizaciones,
    (SELECT count(*) FROM Version) AS versiones`).get();
  console.log(`Copia verificada. Cotizaciones: ${cotizaciones}. Versiones: ${versiones}.`);
} finally {
  db.close();
}
