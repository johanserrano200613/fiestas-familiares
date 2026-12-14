-- AlterTable
ALTER TABLE "Servicio" ADD COLUMN "costoUnidad" INTEGER;
ALTER TABLE "Servicio" ADD COLUMN "equipo" TEXT;
ALTER TABLE "Servicio" ADD COLUMN "horas" INTEGER;
ALTER TABLE "Servicio" ADD COLUMN "personas" INTEGER;
ALTER TABLE "Servicio" ADD COLUMN "tarifa" INTEGER;

-- CreateTable
CREATE TABLE "Reserva" (
    "versionId" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "dia" TEXT NOT NULL,
    "limite" DATETIME NOT NULL,
    "confirmada" DATETIME,
    "coordinador" INTEGER NOT NULL,
    "recibido" INTEGER NOT NULL DEFAULT 0,
    "metodo" TEXT,
    "excepcion" TEXT,
    CONSTRAINT "Reserva_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "Version" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Tarea" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "versionId" INTEGER NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "detalle" TEXT NOT NULL,
    "respuesta" TEXT NOT NULL DEFAULT 'Pendiente',
    "respondida" DATETIME,
    CONSTRAINT "Tarea_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "Reserva" ("versionId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Tarea_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Equipo" (
    "versionId" INTEGER NOT NULL,
    "nombre" TEXT NOT NULL,

    PRIMARY KEY ("versionId", "nombre"),
    CONSTRAINT "Equipo_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "Reserva" ("versionId") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Version" (
    "revocado" BOOLEAN NOT NULL DEFAULT false,
    "costoEstimado" INTEGER,
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "cotizacionId" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "cliente" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "fechaEvento" TEXT,
    "lugar" TEXT NOT NULL,
    "vigencia" TEXT NOT NULL,
    "descuento" INTEGER NOT NULL,
    "anticipo" INTEGER NOT NULL,
    "emitida" DATETIME,
    "codigoPDF" TEXT,
    "codigoCliente" TEXT,
    "sha256PDF" TEXT,
    "sha256PDFPublico" TEXT,
    "enviada" DATETIME,
    "revision" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "Version_cotizacionId_fkey" FOREIGN KEY ("cotizacionId") REFERENCES "Cotizacion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Version" ("anticipo", "cliente", "codigoCliente", "codigoPDF", "cotizacionId", "descuento", "emitida", "enviada", "fechaEvento", "id", "lugar", "numero", "revision", "sha256PDF", "sha256PDFPublico", "telefono", "vigencia") SELECT "anticipo", "cliente", "codigoCliente", "codigoPDF", "cotizacionId", "descuento", "emitida", "enviada", "fechaEvento", "id", "lugar", "numero", "revision", "sha256PDF", "sha256PDFPublico", "telefono", "vigencia" FROM "Version";
DROP TABLE "Version";
ALTER TABLE "new_Version" RENAME TO "Version";
CREATE UNIQUE INDEX "Version_codigoPDF_key" ON "Version"("codigoPDF");
CREATE UNIQUE INDEX "Version_codigoCliente_key" ON "Version"("codigoCliente");
CREATE UNIQUE INDEX "Version_cotizacionId_numero_key" ON "Version"("cotizacionId", "numero");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "Reserva_dia_idx" ON "Reserva"("dia");

-- CreateIndex
CREATE UNIQUE INDEX "Tarea_versionId_usuarioId_key" ON "Tarea"("versionId", "usuarioId");

