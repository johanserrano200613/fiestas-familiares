type Servicio = {
  id: number; costoUnidad: number | null; horas: number | null;
  tarifa: number | null; personas: number | null;
};
type Fila = { servicioId: number | null; cantidad: number | string };

// El montaje se cobra una vez por servicio aunque aparezca en varias filas.
export function evaluar(filas: Fila[], servicios: Servicio[], venta: number) {
  let costo = 0, jornadas = 0, faltan = 0;
  const vistos = new Set<number>();
  for (const fila of filas) {
    const s = servicios.find(item => item.id === fila.servicioId);
    if (!s || s.costoUnidad == null) faltan++;
    else costo += s.costoUnidad * Number(fila.cantidad);
    if (!s || vistos.has(s.id)) continue;
    vistos.add(s.id);
    if (s.personas === null || (s.personas && (!s.horas || !s.tarifa))) {
      faltan++;
      continue;
    }
    const horas = s.personas * (s.horas ?? 0);
    jornadas += horas;
    costo += horas * (s.tarifa ?? 0);
  }
  const utilidad = venta - costo;
  return { costo, jornadas, faltan, utilidad, margen: venta > 0 ? (100 * utilidad / venta).toFixed(1) : null };
}

export function ventaObjetivo(costo:number, porcentaje:number) {
  return Math.ceil(costo * 100 / (100 - porcentaje));
}
