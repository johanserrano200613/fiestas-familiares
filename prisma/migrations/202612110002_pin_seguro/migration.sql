ALTER TABLE "Usuario" ADD COLUMN "debeCambiarPin" BOOLEAN NOT NULL DEFAULT false;

-- Las cuentas que ya existían deben actualizar el PIN antes de volver a trabajar.
UPDATE "Usuario" SET "debeCambiarPin" = true;
DELETE FROM "Sesion";

CREATE TABLE "LimitePin" (
    "clave" TEXT NOT NULL PRIMARY KEY,
    "fallos" TEXT NOT NULL,
    "bloqueadoHasta" INTEGER NOT NULL,
    "nivel" INTEGER NOT NULL,
    "reiniciaNivelEn" INTEGER NOT NULL
);

CREATE INDEX "LimitePin_reiniciaNivelEn_idx" ON "LimitePin"("reiniciaNivelEn");

-- El contador anterior no distinguía entre cuenta, pareja e IP.
DROP TABLE "IntentosPin";
