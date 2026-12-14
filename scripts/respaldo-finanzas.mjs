import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const ruta = process.argv[2];
if (!ruta) throw new Error("Indica la base para comprobar cobros y pagos.");
const db = new DatabaseSync(ruta, { readOnly: true });
try {
  const tablas = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name);
  const existe = nombre => tablas.includes(nombre);
  if (existe("MovimientoFiesta") !== existe("CargoFiesta")) throw new Error("Esquema financiero incompleto.");
  const manifiesto = { formato: 1, finanzas: existe("MovimientoFiesta"), tablas: {} };
  const resumen = sql => {
    const consulta = db.prepare(sql);
    consulta.setReadBigInts(true);
    const hash = createHash("sha256");
    let filas = 0;
    for (const r of consulta.iterate()) {
      hash.update(JSON.stringify(r, (_, v) => typeof v === "bigint" ? String(v) : v) + "\n");
      filas++;
    }
    return { filas, sha256: hash.digest("hex") };
  };
  if (manifiesto.finanzas) {
    manifiesto.tablas.movimientos = resumen("SELECT * FROM MovimientoFiesta ORDER BY id");
    manifiesto.tablas.cargos = resumen("SELECT * FROM CargoFiesta ORDER BY id");
    manifiesto.tablas.saldos = resumen(`
      WITH movimientos AS (
        SELECT *, CASE WHEN reversaDeId IS NULL THEN monto ELSE -monto END AS neto FROM MovimientoFiesta
      )
      SELECT c.id, v.id AS versionId, v.anticipo AS anticipoSolicitado,
        COALESCE((SELECT SUM(l.precioCobrado*l.cantidad) FROM Linea l WHERE l.versionId=v.id),0)-v.descuento AS venta,
        COALESCE(r.recibido,0) + COALESCE((SELECT SUM(m.neto) FROM movimientos m WHERE m.cotizacionId=c.id AND m.tipo='cobro'),0) AS cobrado,
        COALESCE((SELECT SUM(m.neto) FROM movimientos m WHERE m.cotizacionId=c.id AND m.tipo='pago'),0) AS pagado,
        c.venceCobro, c.cierreFinanciero
      FROM Cotizacion c JOIN Version v ON v.id=c.versionAceptadaId
      LEFT JOIN Reserva r ON r.versionId=v.id ORDER BY c.id`);
    manifiesto.tablas.saldosPorPersona = resumen(`
      SELECT a.id, a.cotizacionId, a.beneficiario, a.monto AS acordado, a.vence, a.pagadero, a.anulado,
        COALESCE(SUM(CASE WHEN m.reversaDeId IS NULL THEN m.monto ELSE -m.monto END),0) AS pagado,
        a.monto - COALESCE(SUM(CASE WHEN m.reversaDeId IS NULL THEN m.monto ELSE -m.monto END),0) AS saldo
      FROM CargoFiesta a LEFT JOIN MovimientoFiesta m ON m.cargoId=a.id AND m.tipo='pago'
      GROUP BY a.id ORDER BY a.id`);
  }
  if (existe("DecisionFiesta")) {
    manifiesto.tablas.decisiones = resumen("SELECT * FROM DecisionFiesta ORDER BY id");
  }
  console.log(JSON.stringify(manifiesto));
} finally {
  db.close();
}
