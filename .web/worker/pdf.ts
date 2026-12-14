import QRCode from "qrcode/lib/core/qrcode.js";
import { Buffer } from "buffer";
import PDFDocument from "pdfkit/js/pdfkit.standalone.js";
import type { VersionCompleta } from "./cotizacion";

import { calcularTotales, cop, fechaColombia } from "../fuente/lib/formato";

type LineaPDF = VersionCompleta["lineas"][number] & { precioNormalPaquete?: number };
type DatosPDF = Pick<VersionCompleta, "cotizacionId" | "numero" | "emitida" | "vigencia" |
  "cliente" | "telefono" | "fechaEvento" | "lugar" | "descuento" | "anticipo"> &
  { lineas: Pick<LineaPDF, "descripcion" | "incluye" | "cantidad" | "unidad" | "precioCobrado" | "precioNormalPaquete">[] };

const color = { tinta: "#1F1B17", gris: "#56504A", contorno: "#D5CEC6", papel: "#FBF2EA",
  rosa: "#F9E3D8", terracota: "#904B3F", verde: "#4E6354" };
const margen = 42;
const fechaEmision = new Intl.DateTimeFormat("es-CO", {
  timeZone: "America/Bogota", dateStyle: "medium",
});
const compactar = (texto: string) => texto.replace(/\s+/g, " ").trim();

type Certificacion = { qr: Buffer; codigoCorto: string; enlace: string; sello?: Buffer; firma?: Buffer };

export async function generarPDF(version: DatosPDF, certificacion?: Certificacion) {
  const equipo = version.equipo;
  const negocio=version.marca;
  const imagen=(dato)=>Buffer.from(dato.split(",")[1],"base64")
  function cargar(ruta:string) {
    return Buffer.from(version.recurso(ruta),"base64")
  }
  const [logo,gilda,inter]=await Promise.all([cargar(equipo?"/serranos/logo.png":"/happy-day/logo.png"),cargar("/serranos/gilda-pdf.ttf"),cargar("/serranos/inter-pdf.ttf")]);
  const titulo = `Cotización N.º ${version.cotizacionId} · versión ${version.numero}`;
  const doc = new PDFDocument({
    size: "A4", margin: margen, bufferPages: true,
    info: { Title: `${titulo} | ${negocio.nombre}`, Author: negocio.nombre, Subject: "Cotización de servicios" },
  });
  const resultado = new Promise<Buffer>((resolver, rechazar) => {
    const partes: Buffer[] = [];
    doc.on("data", (parte: Buffer) => partes.push(parte));
    doc.on("end", () => resolver(Buffer.concat(partes)));
    doc.on("error", rechazar);
  });
  doc.registerFont("Gilda", gilda);
  doc.registerFont("Inter", inter);

  const ancho = doc.page.width - margen * 2;
  const limite = doc.page.height - 66;
  const columnaCantidad = margen + ancho - 193;
  const columnaValor = margen + ancho - 123;
  let y = margen;

  function escribir(texto: string, x: number, arriba: number, anchoTexto: number, opciones: {
    fuente?: string; tamaño?: number; tinta?: string; align?: "left" | "right" | "center";
  } = {}) {
    const { fuente = "Inter", tamaño = 10, tinta = color.tinta, align = "left" } = opciones;
    doc.font(fuente).fontSize(tamaño).fillColor(tinta);
    doc.text(texto, x, arriba, { width: anchoTexto, align });
    return doc.y;
  }

  function regla(arriba: number) {
    doc.moveTo(margen, arriba).lineTo(margen + ancho, arriba).lineWidth(0.65).strokeColor(color.contorno).stroke();
  }

  function encabezado() {
    doc.image(negocio.logo?imagen(negocio.logo):logo, margen, margen, { fit: [50, 50], align: "center", valign: "center" });
    const x = margen + 63;
    let fin = escribir(negocio.nombre, x, margen, ancho - 63, { fuente: "Gilda", tamaño: 25 });
    for (const dato of [negocio.actividad, negocio.contacto].filter(Boolean)) {
      fin = escribir(dato, x, fin + 2, ancho - 63, { tinta: color.gris });
    }
    y = Math.max(fin, margen + 50) + 13;
    regla(y);
    y = escribir(titulo, margen, y + 12, ancho, { fuente: "Gilda", tamaño: 25, tinta: color.terracota });
    const emitida = version.emitida ? fechaEmision.format(version.emitida) : "—";
    y = escribir(`Emisión: ${emitida}    ·    Vigencia hasta: ${fechaColombia(version.vigencia)}`,
      margen, y + 5, ancho, { tinta: color.gris }) + 16;
  }

  function cabezalTabla() {
    doc.roundedRect(margen, y, ancho, 28, 5).fill(color.rosa);
    escribir("Servicio", margen + 9, y + 8, 220);
    escribir("Cantidad", columnaCantidad, y + 8, 64, { align: "right" });
    escribir("Valor", columnaValor, y + 8, 114, { align: "right" });
    y += 28;
  }

  encabezado();
  const mitad = (ancho - 40) / 2;
  const telefono = version.telefono.replace(/^\+57(\d{3})(\d{3})(\d{4})$/, "+57 $1 $2 $3");
  const cliente = [compactar(version.cliente), telefono].filter(Boolean).join("\n");
  const evento = [version.fechaEvento && fechaColombia(version.fechaEvento),
    version.lugar && compactar(version.lugar)].filter(Boolean).join("\n") || (version.equipo ? "Evento por acordar" : "Pedido personalizado");
  doc.font("Inter").fontSize(10);
  const fichaAlto = 36 + Math.max(doc.heightOfString(cliente, { width: mitad }), doc.heightOfString(evento, { width: mitad }));
  doc.roundedRect(margen, y, ancho, fichaAlto, 8).fill(color.papel);
  for (const [etiqueta, valor, x] of [["Preparada para", cliente, margen + 14], [version.equipo ? "Evento" : "Pedido", evento, margen + mitad + 26]] as const) {
    if (!valor) continue;
    escribir(etiqueta, x, y + 11, mitad, { tinta: color.verde });
    escribir(valor, x, y + 25, mitad);
  }
  y += fichaAlto + 16;
  cabezalTabla();

  for (const linea of version.lineas) {
    const descripcion = compactar(linea.descripcion);
    const cantidad = `${linea.cantidad}\n${compactar(linea.unidad)}`;
    const detalle = [compactar(linea.incluye), `${cop(linea.precioCobrado)} por ${compactar(linea.unidad)}`];
    const valor = cop(linea.precioCobrado * linea.cantidad);
    const paquete = linea.precioNormalPaquete;
    if (paquete !== undefined) {
      detalle.push(`Precio normal: ${cop(paquete * linea.cantidad)} · Precio del paquete: ${valor}`,
        `Ahorro: ${cop((paquete - linea.precioCobrado) * linea.cantidad)}`);
    }
    const anchoDetalle = columnaCantidad - margen - 20;
    doc.font("Inter").fontSize(11);
    const altoDescripcion = doc.heightOfString(descripcion, { width: anchoDetalle });
    doc.fontSize(9);
    const altoDetalle = doc.heightOfString(detalle.join("\n"), { width: anchoDetalle });
    const altoCantidad = doc.heightOfString(cantidad, { width: 64 });
    const alto = Math.max(altoDescripcion + 4 + altoDetalle, altoCantidad) + 20;
    if (y + alto > limite) {
      doc.addPage();
      encabezado();
      cabezalTabla();
    }
    escribir(descripcion, margen + 9, y + 9, anchoDetalle, { tamaño: 11 });
    escribir(detalle.join("\n"), margen + 9, y + 13 + altoDescripcion, anchoDetalle,
      { tamaño: 9, tinta: color.gris });
    escribir(cantidad, columnaCantidad, y + 9, 64, { tamaño: 9, align: "right" });
    escribir(valor, columnaValor, y + 9, 114, { align: "right" });
    y += alto;
    regla(y);
  }

  const { subtotal, total, saldo } = calcularTotales(version.lineas, version.descuento, version.anticipo);
  doc.font("Inter").fontSize(10);
  const condiciones = negocio.condiciones.trim();
  const altoCierre = condiciones ? Math.max(132, 48 + doc.heightOfString(condiciones, { width: mitad })) : 132;
  if (y + altoCierre + 100 > limite) {
    doc.addPage();
    encabezado();
  }
  y += 14;
  if (condiciones) {
    doc.roundedRect(margen, y, mitad + 24, altoCierre, 8).fill(color.papel);
    escribir("Condiciones", margen + 13, y + 12, mitad, { fuente: "Gilda", tamaño: 18 });
    escribir(condiciones, margen + 13, y + 39, mitad, { tinta: color.gris });
  }
  const xTotal = condiciones ? margen + mitad + 36 : margen;
  const anchoTotal = margen + ancho - xTotal;
  doc.roundedRect(xTotal, y, anchoTotal, altoCierre, 8).fill(color.rosa);
  const resumen = [
    { etiqueta: "Subtotal", valor: subtotal, arriba: 11 },
    { etiqueta: "Descuento", valor: version.descuento, arriba: 27 },
    { etiqueta: "Total", valor: total, arriba: 47 },
    { etiqueta: "Anticipo", valor: version.anticipo, arriba: 87 },
    { etiqueta: "Saldo", valor: saldo, arriba: 103 },
  ];
  for (const { etiqueta, valor, arriba } of resumen) {
    const destacado = etiqueta === "Total";
    const estilo = destacado ? { fuente: "Gilda", tamaño: 19, tinta: color.terracota } : {};
    escribir(etiqueta, xTotal + 12, y + arriba, 63, estilo);
    escribir(cop(valor), xTotal + 77, y + arriba, anchoTotal - 89, { ...estilo, align: "right" });
  }

  y += altoCierre + 14;
  if(certificacion){
    const matriz=QRCode.create(certificacion.enlace,{errorCorrectionLevel:"M"}).modules
    const lado=64/(matriz.size+8)
    doc.save().fillColor("#000")
    for(let i=0;i<matriz.size;i++)for(let j=0;j<matriz.size;j++){
      if(matriz.get(i,j))doc.rect(margen+(j+4)*lado,y+(i+4)*lado,lado+0.04,lado+0.04)
    }
    doc.fill().restore()
    doc.link(margen,y,64,64,certificacion.enlace)
    escribir("Escanea para verificar esta cotización",margen+72,y+9,134,{tamaño:10})
    escribir(certificacion.codigoCorto,margen+72,y+40,134,{tamaño:9,tinta:color.gris})
    if(negocio.sello)doc.image(imagen(negocio.sello),margen+213,y,{fit:[78,62]})
    if(negocio.firma)doc.image(imagen(negocio.firma),margen+305,y,{fit:[178,62]})
  }
  const { count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    doc.switchToPage(i);
    const pie = doc.page.height - 58;
    regla(pie);
    escribir(negocio.nombre, margen, pie + 5, ancho / 2, { tamaño: 8, tinta: color.gris });
    escribir(`Página ${i + 1} de ${count}`, margen + ancho / 2, pie + 5, ancho / 2,
      { tamaño: 8, tinta: color.gris, align: "right" });
  }
  doc.end();
  return resultado;
}
