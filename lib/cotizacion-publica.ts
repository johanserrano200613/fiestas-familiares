import { randomBytes } from "node:crypto";
import { db } from "./db";
import { archivoEmitido, patronCodigoPDF } from "./certificacion-pdf";
import { fechaColombia, cop } from "./formato";
import { ipConfiable } from "./limite-pin";
import { leerPlanAceptacion, programarAceptacion, hoyColombia, revisarCambioFinanciero } from "./avisos-fiesta";
import { flujoEventos } from "./negocio";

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
      // El POST del formulario debe conservar Origin en navegadores móviles.
      // No se comparte la URL privada con otros orígenes.
      "Referrer-Policy": "same-origin",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'nonce-"+nonce+"'; script-src 'nonce-"+nonce+"'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      ...(status === 429 ? { "Retry-After": "60" } : {}),
    },
  });
}

async function permitirConsulta() {
  const ahora = Date.now();
  const { consultas } = limite;
  if (ahora >= limite.vence) {
    consultas.clear();
    limite.vence = ahora + 60_000;
  }
  const ip = await ipConfiable() ?? "sin-proxy";
  const veces = consultas.get(ip) ?? 0;
  if (veces >= 30 || (!veces && consultas.size >= 10_000)) {
    return false;
  }
  consultas.set(ip, veces + 1);
  return true;
}

export async function responderCotizacionPublica(request: Request, codigo: string, cliente: boolean) {
  if (!await permitirConsulta()) return responder("<h1>Demasiadas consultas</h1><p>Intenta de nuevo en un minuto.</p>",429);
  const version = patronCodigoPDF.test(codigo) ? await db.version.findUnique({
    where: cliente ? { codigoCliente: codigo } : { codigoPDF: codigo },
    select: {
      revocado:true, id: true, cotizacionId: true, numero: true, emitida: true, enviada: true, vigencia: true,
      descuento: true, codigoPDF: true, sha256PDF: true, sha256PDFPublico: true,
      cotizacion: { select: { versionAceptadaId: true, versiones: { where: {emitida:{not:null}}, orderBy:{numero:"desc"}, take:1, select:{id:true} } } },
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
  const hoy = hoyColombia();
  const vigente = version.cotizacion.versiones[0]?.id === version.id;
  const aceptada = version.cotizacion.versionAceptadaId === version.id;
  const operativo = cliente && aceptada && flujoEventos()
    ? await db.eventoOperativo.findUnique({where:{cotizacionId:version.cotizacionId},select:{cancelado:true,requiereRevision:true}}) : null;
  const estado = operativo?.cancelado ? "Cancelada"
    : aceptada ? operativo?.requiereRevision ? "Aceptada · fecha por confirmar" : "Aceptada"
    : !vigente ? "Reemplazada" : version.vigencia < hoy ? "Vencida" : version.enviada ? "Enviada" : "Emitida";
  const formulario = cliente && flujoEventos() && vigente && !aceptada && version.vigencia >= hoy
    ? '<form method="post"><button name="decision" value="aceptar">Aceptar cotización</button></form><p>Aceptar no registra ningún pago.</p>' : "";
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
    ${formulario}
    ${operativo?.requiereRevision && !operativo?.cancelado ? "<p>Recibimos tu aceptación. El negocio está revisando la disponibilidad de la fecha.</p>" : ""}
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


export async function aceptarCotizacionPublica(request:Request, codigo:string) {
  if (!flujoEventos() || !patronCodigoPDF.test(codigo)) return responder("<h1>Cotización no encontrada</h1>",404);
  if (!await permitirConsulta()) return responder("<h1>Demasiadas consultas</h1>",429);
  const esperada = new URL(process.env.FIESTAS_URL_PUBLICA || request.url).origin;
  if (request.headers.get("origin") !== esperada || !request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) {
    return responder("<h1>Abre el enlace original para aceptar</h1>",403);
  }
  // Solo se espera decision=aceptar. Evitar analizar cuerpos arbitrarios.
  const largo = Number(request.headers.get("content-length") ?? "0");
  if (!Number.isSafeInteger(largo) || largo < 0 || largo > 128) return responder("<h1>Petición inválida</h1>",400);
  const cuerpo = request.body?.getReader();
  const entrada = new Uint8Array(128);
  let total = 0;
  if (cuerpo) {
    while (true) {
      const {done,value} = await cuerpo.read();
      if (done) break;
      if (total + value.length > entrada.length) {
        await cuerpo.cancel();
        return responder("<h1>Petición inválida</h1>",400);
      }
      entrada.set(value,total); total+=value.length;
    }
  }
  if (new TextDecoder().decode(entrada.subarray(0,total)) !== "decision=aceptar")
    return responder("<h1>Petición inválida</h1>",400);

  const estado = await db.$transaction(async tx => {
    await tx.$executeRaw`UPDATE "Cotizacion" SET "id" = "id" WHERE 0`;
    const v = await tx.version.findUnique({where:{codigoCliente:codigo},select:{
      id:true,cotizacionId:true,numero:true,emitida:true,revocado:true,vigencia:true,sha256PDFPublico:true,
      cotizacion:{select:{versionAceptadaId:true}},
    }});
    if (!v?.emitida || !v.sha256PDFPublico) return 404;
    if (v.revocado || v.vigencia < hoyColombia()) return 410;
    const siguiente = await tx.version.count({where:{cotizacionId:v.cotizacionId,numero:{gt:v.numero},emitida:{not:null}}});
    if (siguiente) return 410;
    const anterior = v.cotizacion.versionAceptadaId;
    if (anterior === v.id) return 303;
    if (anterior && await tx.reserva.findUnique({where:{versionId:anterior}})) return 409;
    const lectura = await leerPlanAceptacion(tx,v.id);
    if (!lectura.plan) return 409;
    const finanzas = await revisarCambioFinanciero(tx,v.cotizacionId,v.id);
    if (finanzas.anticipoPendiente === undefined) return 409;
    lectura.plan.anticipoPendiente = finanzas.anticipoPendiente;
    const ahora = new Date();
    const actualizado = await tx.cotizacion.updateMany({
      where:{id:v.cotizacionId,versionAceptadaId:anterior},
      data:{versionAceptadaId:v.id,aceptadaEn:ahora,aceptadaPorId:null},
    });
    if (!actualizado.count) return 409;
    await tx.aceptacionCotizacion.create({
      data:{cotizacionId:v.cotizacionId,versionId:v.id,usuarioId:null,registradaEn:ahora}
    });
    await programarAceptacion(tx,v.cotizacionId,v.id,lectura.plan);
    return 303;
  });
  if (estado === 303) return new Response(null,{status:303,headers:{Location:`/c/${codigo}`,"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
  if (estado === 410) return responder("<h1>Enlace no vigente</h1><p>Pide la cotización vigente al negocio.</p>",410);
  if (estado === 409) return responder("<h1>No se pudo aceptar esta cotización</h1><p>Comunícate con el negocio para revisar los datos del evento.</p>",409);
  return responder("<h1>Cotización no encontrada</h1>",404);
}
