import { db } from "./db";
import { archivoEmitido, patronCodigoPDF } from "./certificacion-pdf";
import { fechaColombia, cop } from "./formato";
import { ipConfiable } from "./limite-pin";

// Las dos rutas comparten el contador incluso cuando Next separa sus módulos.
const globalPublico = globalThis as typeof globalThis & {
  limiteCotizacionesPublicas?: { consultas: Map<string, number>; vence: number };
};
const limite = globalPublico.limiteCotizacionesPublicas ??= { consultas: new Map(), vence: 0 };

function responder(contenido: string, status = 200) {
  return new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Verificar cotización</title><main>${contenido}</main></html>`, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      ...(status === 429 ? { "Retry-After": "60" } : {}),
    },
  });
}

export async function responderCotizacionPublica(request: Request, codigo: string, cliente: boolean) {
  const ahora = Date.now();
  const { consultas } = limite;
  if (ahora >= limite.vence) {
    consultas.clear();
    limite.vence = ahora + 60_000;
  }
  const ip = await ipConfiable() ?? "sin-proxy";
  const veces = consultas.get(ip) ?? 0;
  if (veces >= 30 || (!veces && consultas.size >= 10_000)) {
    return responder("<h1>Demasiadas consultas</h1><p>Intenta de nuevo en un minuto.</p>", 429);
  }
  consultas.set(ip, veces + 1);
  const version = patronCodigoPDF.test(codigo) ? await db.version.findUnique({
    where: cliente ? { codigoCliente: codigo } : { codigoPDF: codigo },
    select: {
      id: true, cotizacionId: true, numero: true, emitida: true, enviada: true, vigencia: true,
      descuento: true, codigoPDF: true, sha256PDF: true, sha256PDFPublico: true,
      cotizacion: { select: { versionAceptadaId: true } },
      lineas: { select: { cantidad: true, precioCobrado: true } },
    },
  }) : null;
  if (!version?.emitida || !version.codigoPDF || !version.sha256PDF || (cliente && !version.sha256PDFPublico)) {
    return responder("<h1>Cotización no encontrada</h1><p>Comprueba el enlace del PDF.</p>", 404);
  }
  if (new URL(request.url).searchParams.has("pdf")) {
    if (!cliente || !version.sha256PDFPublico) return responder("<h1>PDF público no disponible</h1>", 404);
    try {
      const pdf = await archivoEmitido(version.codigoPDF, version.sha256PDFPublico, true);
      return new Response(new Uint8Array(pdf), { headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="cotizacion-${version.cotizacionId}-v${version.numero}.pdf"`,
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex, nofollow",
        "X-Content-Type-Options": "nosniff",
      } });
    } catch {
      return responder("<h1>PDF público no disponible</h1>", 503);
    }
  }
  const hoy = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bogota" }).format(new Date());
  const estado = version.cotizacion.versionAceptadaId === version.id ? "Aceptada"
    : version.vigencia < hoy ? "Vencida" : version.enviada ? "Enviada" : "Emitida";
  const total = version.lineas.reduce((suma, linea) => suma + linea.cantidad * linea.precioCobrado, 0) - version.descuento;
  const fecha = new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", dateStyle: "medium" }).format(version.emitida);
  // Solo se muestran datos numéricos, fechas validadas y estados definidos por el servidor.
  const vigencia = /^\d{4}-\d{2}-\d{2}$/.test(version.vigencia) ? fechaColombia(version.vigencia) : "—";
  return responder(`<h1>Cotización N.º ${version.cotizacionId} · versión ${version.numero}</h1><dl>
    <dt>Emisión</dt><dd>${fecha}</dd><dt>Total</dt><dd>${cop(total)}</dd>
    <dt>Vigencia hasta</dt><dd>${vigencia}</dd><dt>Estado</dt><dd>${estado}</dd></dl>
    ${cliente ? '<form method="get"><button name="pdf" value="1">Ver o descargar PDF</button></form>' : ""}`);
}
