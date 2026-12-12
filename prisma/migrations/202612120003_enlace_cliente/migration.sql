ALTER TABLE "Version" ADD COLUMN "codigoCliente" TEXT;

-- Conserva los archivos certificados y asigna un enlace a sus copias públicas.
UPDATE "Version"
SET "codigoCliente" = lower(hex(randomblob(16)))
WHERE "emitida" IS NOT NULL AND "codigoPDF" IS NOT NULL AND "sha256PDFPublico" IS NOT NULL;

CREATE UNIQUE INDEX "Version_codigoCliente_key" ON "Version"("codigoCliente");
