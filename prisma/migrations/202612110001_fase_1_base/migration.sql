-- CreateTable
CREATE TABLE "Usuario" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nombre" TEXT NOT NULL,
    "login" TEXT NOT NULL,
    "pinHash" TEXT NOT NULL,
    "rol" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true
);

-- CreateTable
CREATE TABLE "Sesion" (
    "tokenHash" TEXT NOT NULL PRIMARY KEY,
    "usuarioId" INTEGER NOT NULL,
    "vence" DATETIME NOT NULL,
    CONSTRAINT "Sesion_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "IntentosPin" (
    "clave" TEXT NOT NULL PRIMARY KEY,
    "intentos" INTEGER NOT NULL,
    "ventanaHasta" INTEGER NOT NULL,
    "bloqueoHasta" INTEGER
);

-- CreateTable
CREATE TABLE "Servicio" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nombre" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "unidad" TEXT NOT NULL,
    "precioBase" INTEGER,
    "minimo" INTEGER,
    "maximo" INTEGER,
    "incluye" TEXT NOT NULL,
    "responsableId" INTEGER,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "ejemplo" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "Servicio_responsableId_fkey" FOREIGN KEY ("responsableId") REFERENCES "Usuario" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Cotizacion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "creada" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creadorId" INTEGER NOT NULL,
    "versionAceptadaId" INTEGER,
    "aceptadaEn" DATETIME,
    "aceptadaPorId" INTEGER,
    CONSTRAINT "Cotizacion_creadorId_fkey" FOREIGN KEY ("creadorId") REFERENCES "Usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Cotizacion_versionAceptadaId_fkey" FOREIGN KEY ("versionAceptadaId") REFERENCES "Version" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Cotizacion_aceptadaPorId_fkey" FOREIGN KEY ("aceptadaPorId") REFERENCES "Usuario" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Version" (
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
    "enviada" DATETIME,
    "revision" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "Version_cotizacionId_fkey" FOREIGN KEY ("cotizacionId") REFERENCES "Cotizacion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Linea" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "versionId" INTEGER NOT NULL,
    "orden" INTEGER NOT NULL,
    "servicioId" INTEGER,
    "descripcion" TEXT NOT NULL,
    "unidad" TEXT NOT NULL,
    "incluye" TEXT NOT NULL,
    "responsableId" INTEGER,
    "responsable" TEXT,
    "cantidad" INTEGER NOT NULL,
    "precioBase" INTEGER,
    "precioCobrado" INTEGER NOT NULL,
    "minimo" INTEGER,
    "maximo" INTEGER,
    "fuera_de_rango" BOOLEAN NOT NULL,
    CONSTRAINT "Linea_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "Version" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Linea_servicioId_fkey" FOREIGN KEY ("servicioId") REFERENCES "Servicio" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_login_key" ON "Usuario"("login");

-- CreateIndex
CREATE INDEX "Sesion_usuarioId_idx" ON "Sesion"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "Cotizacion_versionAceptadaId_key" ON "Cotizacion"("versionAceptadaId");

-- CreateIndex
CREATE UNIQUE INDEX "Version_cotizacionId_numero_key" ON "Version"("cotizacionId", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "Linea_versionId_orden_key" ON "Linea"("versionId", "orden");


-- Solo puede existir un borrador a la vez por cotización.
CREATE UNIQUE INDEX "Version_un_borrador_por_cotizacion"
ON "Version"("cotizacionId") WHERE "emitida" IS NULL;
