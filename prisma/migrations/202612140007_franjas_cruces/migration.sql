ALTER TABLE "Version" ADD COLUMN "trasladoAntesMin" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Version" ADD COLUMN "trasladoDespuesMin" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "EventoOperativo" ADD COLUMN "requiereRevision" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "EventoOperativo" ADD COLUMN "crucesJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "EventoOperativo" ADD COLUMN "inicioOperativo" DATETIME;
ALTER TABLE "EventoOperativo" ADD COLUMN "finOperativo" DATETIME;
ALTER TABLE "EventoOperativo" ADD COLUMN "motivoResolucion" TEXT;
ALTER TABLE "EventoOperativo" ADD COLUMN "resueltoEn" DATETIME;
ALTER TABLE "EventoOperativo" ADD COLUMN "resueltoPorId" INTEGER;
ALTER TABLE "EventoOperativo" ADD COLUMN "huellaResolucion" TEXT;
ALTER TABLE "EventoOperativo" ADD COLUMN "planOrdenado" TEXT;
UPDATE "EventoOperativo" SET "planOrdenado"="plan" WHERE "cancelado" IS NULL;
CREATE INDEX "EventoOperativo_cancelado_inicioOperativo_finOperativo_idx" ON "EventoOperativo"("cancelado","inicioOperativo","finOperativo");
CREATE TABLE "ResolucionCruce" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "cotizacionId" INTEGER NOT NULL,
  "versionId" INTEGER NOT NULL,
  "usuarioId" INTEGER,
  "motivo" TEXT NOT NULL,
  "crucesJson" TEXT NOT NULL,
  "creada" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ResolucionCruce_cotizacionId_creada_idx" ON "ResolucionCruce"("cotizacionId","creada");
