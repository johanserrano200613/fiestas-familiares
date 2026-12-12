import { responderCotizacionPublica } from "../../../lib/cotizacion-publica";

export async function GET(request: Request, { params }: { params: Promise<{ codigo: string }> }) {
  return responderCotizacionPublica(request, (await params).codigo, false);
}
