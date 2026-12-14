import { aceptarCotizacionPublica, responderCotizacionPublica } from "../../../lib/cotizacion-publica";

export async function GET(request: Request, { params }: { params: Promise<{ codigo: string }> }) {
  return responderCotizacionPublica(request, (await params).codigo, true);
}

export async function POST(request: Request, {params}:{params:Promise<{codigo:string}>}) {
  return aceptarCotizacionPublica(request,(await params).codigo);
}
