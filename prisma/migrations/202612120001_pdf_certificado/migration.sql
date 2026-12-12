ALTER TABLE "Version" ADD COLUMN "codigoPDF" TEXT;
ALTER TABLE "Version" ADD COLUMN "sha256PDF" TEXT;
CREATE UNIQUE INDEX "Version_codigoPDF_key" ON "Version"("codigoPDF");
