import PDFDocument from "pdfkit";
import type { VersionCompleta } from "./cotizacion";
import { calcularTotales, cop, fechaColombia } from "./formato";

export async function generarPDF(version: VersionCompleta) {
  const doc = new PDFDocument({
    size: "A4", margin: 45,
    info: { Title: `Cotización ${version.cotizacionId} - Versión ${version.numero}`, Author: "Fiestas familiares" },
  });
  const resultado = new Promise<Buffer>((resolver, rechazar) => {
    const partes: Buffer[] = [];
    doc.on("data", (parte: Buffer) => partes.push(parte));
    doc.on("end", () => resolver(Buffer.concat(partes)));
    doc.on("error", rechazar);
  });

  doc.font("Helvetica-Bold").fontSize(12).fillColor("#29523c").text("Fiestas familiares");
  doc.moveDown(0.5).fontSize(25).text(`Cotización #${version.cotizacionId}`);
  doc.font("Helvetica").fontSize(11).fillColor("#24382e");
  doc.text(`Versión ${version.numero} · Válida hasta el ${fechaColombia(version.vigencia)}`);
  doc.moveDown().text(`Cliente: ${version.cliente}`).text(`Teléfono: ${version.telefono}`);
  if (version.fechaEvento) doc.text(`Fecha del evento: ${fechaColombia(version.fechaEvento)}`);
  if (version.lugar) doc.text(`Lugar: ${version.lugar}`);
  doc.moveDown();

  for (const linea of version.lineas) {
    if (doc.y > doc.page.height - doc.page.margins.bottom - 95) doc.addPage();
    doc.font("Helvetica-Bold").text(linea.descripcion);
    doc.font("Helvetica").text(`${linea.cantidad} × ${cop(linea.precioCobrado)} por ${linea.unidad} = ${cop(linea.precioCobrado * linea.cantidad)}`);
    doc.text("Incluye: " + linea.incluye).moveDown();
  }

  const { subtotal, total, saldo } = calcularTotales(version.lineas, version.descuento, version.anticipo);
  if (doc.y > doc.page.height - doc.page.margins.bottom - 118) doc.addPage();
  doc.moveDown(0.5).text(`Subtotal: ${cop(subtotal)}`, { align: "right" });
  doc.text(`Descuento: ${cop(version.descuento)}`, { align: "right" });
  doc.font("Helvetica-Bold").fontSize(14).text(`Total: ${cop(total)}`, { align: "right" });
  doc.font("Helvetica").fontSize(11).text(`Anticipo solicitado: ${cop(version.anticipo)}`, { align: "right" });
  doc.font("Helvetica-Bold").text(`Saldo previsto: ${cop(saldo)}`, { align: "right" });
  doc.end();
  return resultado;
}
