CREATE TABLE "DecisionFiesta" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "clave" TEXT,
  "cotizacionId" INTEGER NOT NULL,
  "versionId" INTEGER NOT NULL,
  "tipo" TEXT NOT NULL CHECK ("tipo" IN ('respuesta','cancelacion','devolucion','cruce')),
  "responsableId" INTEGER,
  "responsable" TEXT,
  "respuesta" TEXT,
  "canal" TEXT,
  "motivo" TEXT,
  "monto" INTEGER CHECK ("monto" >= 0),
  "autorId" INTEGER NOT NULL,
  "autor" TEXT NOT NULL,
  "registradaEn" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "DecisionFiesta_clave_key" ON "DecisionFiesta"("clave");
CREATE INDEX "DecisionFiesta_cotizacionId_versionId_id_idx" ON "DecisionFiesta"("cotizacionId","versionId","id");
