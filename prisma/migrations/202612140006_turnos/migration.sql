CREATE TABLE "TurnoFiesta" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "cotizacionId" INTEGER NOT NULL,
  "persona" TEXT NOT NULL,
  "personaClave" TEXT NOT NULL,
  "servicioClave" TEXT NOT NULL,
  "servicio" TEXT NOT NULL,
  "inicio" TEXT NOT NULL,
  "fin" TEXT NOT NULL,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "creadoPorId" INTEGER NOT NULL,
  CONSTRAINT "TurnoFiesta_cotizacionId_fkey" FOREIGN KEY ("cotizacionId") REFERENCES "Cotizacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "TurnoFiesta_cotizacionId_activo_idx" ON "TurnoFiesta"("cotizacionId","activo");
CREATE INDEX "TurnoFiesta_personaClave_activo_inicio_fin_idx" ON "TurnoFiesta"("personaClave","activo","inicio","fin");
