import { usuarioActual } from "../../../../lib/auth";
import { incluirVersion, numeroId } from "../../../../lib/cotizacion";
import { db } from "../../../../lib/db";
import { archivoEmitido } from "../../../../lib/certificacion-pdf";
import { generarPDF } from "../../../../lib/pdf";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ version: string }> }) {
  const usuario = await usuarioActual();
  if (!usuario) return new Response("Inicia sesión para abrir esta cotización.", { status: 401 });
  if (usuario.debeCambiarPin || usuario.rol === "RESPONSABLE") return new Response("Acceso restringido.", { status: 403 });

  const id = numeroId((await params).version);
  const version = id === null ? null : await db.version.findFirst({
    where: { id, emitida: { not: null } }, include: incluirVersion,
  });
  if (!version) return new Response("PDF no encontrado.", { status: 404 });

  let pdf: Buffer;
  try {
    if (version.codigoPDF || version.sha256PDF) {
      if (!version.codigoPDF || !version.sha256PDF) throw new Error("Certificación incompleta.");
      pdf = await archivoEmitido(version.codigoPDF, version.sha256PDF);
    } else {
      pdf = await generarPDF(version);
    }
  } catch (error) {
    console.error("No se pudo leer el PDF de la versión", version.id, error);
    return new Response("El PDF no está disponible. Contacta con administración.", { status: 503 });
  }
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="cotizacion-${version.cotizacionId}-v${version.numero}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
