import { randomBytes } from "node:crypto";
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
  const nonce = randomBytes(16).toString("hex");
  const estilo = `body{background:#faf5ee;color:#19382e;font:17px/1.5 system-ui;margin:0;padding:22px 14px}main{max-width:480px;margin:4vh auto;background:white;border-radius:22px;box-shadow:0 12px 42px #33241110;padding:24px;border-top:6px solid #214839}h1{font:30px/1.2 Georgia}dl{display:grid;grid-template-columns:auto 1fr;gap:12px}dd{text-align:right;margin:0;font-weight:bold}button{border:none;background:#19382e;color:white;min-height:54px;border-radius:14px;width:100%;font:bold 16px system-ui}small{font-size:16px;color:#745041}input{max-width:100%;min-height:48px;font:16px system-ui}summary{min-height:48px;cursor:pointer}details{margin-top:20px}output{display:block;font-weight:bold}`;
  return new Response(`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Verificar cotización</title><style nonce="${nonce}">${estilo}</style><main>${contenido.replace("NONCE_SCRIPT",nonce)}</main></html>`, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'nonce-"+nonce+"'; script-src 'nonce-"+nonce+"'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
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
      revocado:true, id: true, cotizacionId: true, numero: true, emitida: true, enviada: true, vigencia: true,
      descuento: true, codigoPDF: true, sha256PDF: true, sha256PDFPublico: true,
      cotizacion: { select: { versionAceptadaId: true } },
      lineas: { select: { cantidad: true, precioCobrado: true } },
    },
  }) : null;
  if (!version?.emitida || !version.codigoPDF || !version.sha256PDF || (cliente && !version.sha256PDFPublico)) {
    return responder("<h1>Cotización no encontrada</h1><p>Comprueba el enlace del PDF.</p>", 404);
  }
  if (cliente && version.revocado) return responder("<h1>Enlace retirado</h1><p>Solicita la versión vigente al negocio.</p>",410);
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
  const huellas = [version.sha256PDF, version.sha256PDFPublico].filter(h=>h && /^[a-f0-9]{64}$/.test(h));
  return responder(`<small>REGISTRO DE EMISIÓN · ${version.codigoPDF.slice(0,12).toUpperCase()}</small>
    <h1>Cotización N.º ${version.cotizacionId} · versión ${version.numero}</h1><dl>
    <dt>Emisión</dt><dd>${fecha}</dd><dt>Total</dt><dd>${cop(total)}</dd>
    <dt>Vigencia hasta</dt><dd>${vigencia}</dd><dt>Estado</dt><dd>${estado}</dd></dl>
    ${version.revocado ? "<p>El negocio retiró el enlace de descarga.</p>" : ""}
    <p>Compara el número, la versión y el total antes de pagar. Una captura o un QR por sí solos no prueban que el PDF sea original.</p>
    <details><summary>Comprobar mi PDF</summary>
    <p>El archivo se revisa en tu dispositivo, sin subirlo.</p>
    <input type="file" accept="application/pdf" aria-label="Seleccionar PDF"><output aria-live="polite"></output></details>
    <script nonce="NONCE_SCRIPT">
    const salida=document.querySelector("output");
    document.querySelector("input").onchange=async function(){
      const archivo=this.files[0];
      salida.textContent="";
      if(!archivo)return;
      if(archivo.size>25000000){salida.textContent="Archivo demasiado grande.";return}
      this.disabled=true;
      try {
        const bytes=await crypto.subtle.digest("SHA-256",await archivo.arrayBuffer());
        const valor=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
        salida.textContent=${JSON.stringify(huellas)}.includes(valor)?"Coincide con el PDF emitido.":"No coincide. Consulta al negocio antes de pagar.";
      }catch{salida.textContent="No se pudo comprobar el archivo."}finally{this.disabled=false}
    };
    </script>
    ${cliente ? '<form method="get"><button name="pdf" value="1">Ver o descargar PDF</button></form>' : ""}`);
}
