CREATE TABLE "PlantillaCotizacion" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "nombre" TEXT NOT NULL
);
CREATE UNIQUE INDEX "PlantillaCotizacion_nombre_key" ON "PlantillaCotizacion"("nombre");

CREATE TABLE "LineaPlantilla" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "plantillaId" INTEGER NOT NULL,
  "servicioId" INTEGER NOT NULL,
  "cantidad" INTEGER NOT NULL,
  CONSTRAINT "LineaPlantilla_plantillaId_fkey" FOREIGN KEY ("plantillaId") REFERENCES "PlantillaCotizacion" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "LineaPlantilla_servicioId_fkey" FOREIGN KEY ("servicioId") REFERENCES "Servicio" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "LineaPlantilla_plantillaId_idx" ON "LineaPlantilla"("plantillaId");
