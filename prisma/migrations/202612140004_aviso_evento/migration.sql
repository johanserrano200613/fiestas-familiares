ALTER TABLE "Version" ADD COLUMN "montajeEvento" TEXT;
ALTER TABLE "Version" ADD COLUMN "desmontajeEvento" TEXT;
CREATE TABLE "AvisoFiesta" (
  "clave" TEXT NOT NULL PRIMARY KEY,
  "cotizacionId" INTEGER NOT NULL,
  "versionId" INTEGER NOT NULL,
  "tipo" TEXT NOT NULL,
  "contenido" TEXT NOT NULL,
  "estado" TEXT NOT NULL DEFAULT 'pendiente',
  "creado" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "inicio" DATETIME,
  "procesado" DATETIME,
  "referencia" TEXT,
  "detalle" TEXT
);
CREATE INDEX "AvisoFiesta_estado_creado_idx" ON "AvisoFiesta"("estado", "creado");
CREATE INDEX "AvisoFiesta_cotizacionId_tipo_creado_idx" ON "AvisoFiesta"("cotizacionId", "tipo", "creado");
CREATE TABLE "EventoOperativo" (
  "cotizacionId" INTEGER NOT NULL PRIMARY KEY,
  "versionId" INTEGER NOT NULL,
  "cancelado" DATETIME,
  "actualizado" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "plan" TEXT NOT NULL
);
