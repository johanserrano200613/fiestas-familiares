CREATE TABLE "AceptacionCotizacion" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "cotizacionId" INTEGER NOT NULL,
    "versionId" INTEGER NOT NULL,
    "usuarioId" INTEGER,
    "registradaEn" DATETIME,
    CONSTRAINT "AceptacionCotizacion_cotizacionId_fkey" FOREIGN KEY ("cotizacionId") REFERENCES "Cotizacion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AceptacionCotizacion_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "Version" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "AceptacionCotizacion_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "AceptacionCotizacion_cotizacionId_id_idx" ON "AceptacionCotizacion"("cotizacionId", "id");

-- Recupera solo la aceptación vigente que quedó registrada antes de tener historial.
INSERT INTO "AceptacionCotizacion" ("cotizacionId", "versionId", "usuarioId", "registradaEn")
SELECT "id", "versionAceptadaId", "aceptadaPorId", "aceptadaEn"
FROM "Cotizacion" WHERE "versionAceptadaId" IS NOT NULL;
