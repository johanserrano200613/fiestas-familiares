ALTER TABLE "Cotizacion" ADD COLUMN "venceCobro" TEXT;
ALTER TABLE "Cotizacion" ADD COLUMN "cierreFinanciero" DATETIME;
ALTER TABLE "Cotizacion" ADD COLUMN "cierreFinancieroPorId" INTEGER;
ALTER TABLE "Version" ADD COLUMN "presupuestoInterno" TEXT;

CREATE TABLE "CargoFiesta" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "cotizacionId" INTEGER NOT NULL,
  "beneficiario" TEXT NOT NULL,
  "concepto" TEXT NOT NULL,
  "monto" INTEGER NOT NULL CHECK ("monto" > 0),
  "vence" TEXT,
  "pagadero" BOOLEAN NOT NULL DEFAULT true,
  "creadoPorId" INTEGER NOT NULL,
  "creado" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "anulado" DATETIME,
  "anuladoPorId" INTEGER,
  "motivoAnulacion" TEXT,
  CONSTRAINT "CargoFiesta_cotizacionId_fkey" FOREIGN KEY ("cotizacionId") REFERENCES "Cotizacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "CargoFiesta_cotizacionId_anulado_idx" ON "CargoFiesta"("cotizacionId","anulado");

CREATE TABLE "MovimientoFiesta" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "clave" TEXT NOT NULL,
  "cotizacionId" INTEGER NOT NULL,
  "cargoId" INTEGER,
  "tipo" TEXT NOT NULL CHECK ("tipo" IN ('cobro','pago')),
  "monto" INTEGER NOT NULL CHECK ("monto" > 0),
  "medio" TEXT NOT NULL,
  "persona" TEXT NOT NULL,
  "fecha" TEXT NOT NULL,
  "nota" TEXT,
  "creadoPorId" INTEGER NOT NULL,
  "creado" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reversaDeId" INTEGER,
  CONSTRAINT "MovimientoFiesta_cotizacionId_fkey" FOREIGN KEY ("cotizacionId") REFERENCES "Cotizacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "MovimientoFiesta_cargoId_fkey" FOREIGN KEY ("cargoId") REFERENCES "CargoFiesta"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "MovimientoFiesta_reversaDeId_fkey" FOREIGN KEY ("reversaDeId") REFERENCES "MovimientoFiesta"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "MovimientoFiesta_clave_key" ON "MovimientoFiesta"("clave");
CREATE UNIQUE INDEX "MovimientoFiesta_reversaDeId_key" ON "MovimientoFiesta"("reversaDeId");
CREATE INDEX "MovimientoFiesta_cotizacionId_fecha_idx" ON "MovimientoFiesta"("cotizacionId","fecha");
CREATE INDEX "MovimientoFiesta_cargoId_idx" ON "MovimientoFiesta"("cargoId");
