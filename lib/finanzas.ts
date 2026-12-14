type Cargo = { id: number; monto: number; pagadero: boolean; anulado: Date | null };
type Movimiento = { monto: number; tipo: string; cargoId: number | null; reversaDeId: number | null };

export function resumirFiesta(venta: number, estimado: number | null, cargos: Cargo[], movimientos: Movimiento[], anticipoLegado = 0, ajuste: {cancelada?:boolean; devuelto?:number} = {}) {
  let cobrado = anticipoLegado, pagado = 0;
  const pagadoPorCargo = new Map<number, number>();
  for (const m of movimientos) {
    const monto = m.reversaDeId === null ? m.monto : -m.monto;
    if (m.tipo === "cobro") cobrado += monto;
    if (m.tipo === "pago" && m.cargoId !== null) {
      pagado += monto;
      pagadoPorCargo.set(m.cargoId, (pagadoPorCargo.get(m.cargoId) ?? 0) + monto);
    }
  }
  const vigentes = cargos.filter(c => !c.anulado);
  const costosRegistrados = vigentes.reduce((n, c) => n + c.monto, 0);
  const comprometido = vigentes.reduce((n, c) => n + (c.pagadero ? c.monto : 0), 0);
  const devuelto=ajuste.devuelto??0;
  const ingresoReal=ajuste.cancelada ? cobrado-devuelto : venta;
  return {
    cobrado, devuelto, pagado, pagadoPorCargo, comprometido, costosRegistrados,
    porCobrar: ajuste.cancelada ? 0 : venta - cobrado, porPagar: comprometido - pagado,
    caja: cobrado - devuelto - pagado,
    utilidadPrevista: estimado === null ? null : venta - estimado,
    utilidadRegistrada: ingresoReal - costosRegistrados,
    costoSinReconciliar: estimado === null ? null : Math.max(0, estimado - costosRegistrados),
  };
}

export function hoyColombia(ahora = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
}
