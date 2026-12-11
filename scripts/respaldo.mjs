import { backup, DatabaseSync } from "node:sqlite";
import { rm } from "node:fs/promises";
import { openSync, closeSync } from "node:fs";
import { resolve } from "node:path";

const [rutaOrigen, rutaCopia] = process.argv.slice(2);
if (!rutaOrigen || !rutaCopia || resolve(rutaOrigen) === resolve(rutaCopia)) {
  throw new Error("Uso: node scripts/respaldo.mjs BASE SQLITE_NUEVA");
}

const origen = new DatabaseSync(rutaOrigen, { readOnly: true });
try {
  // La reserva exclusiva evita sobrescribir respaldos y fija permisos desde la creación.
  closeSync(openSync(rutaCopia, "wx", 0o600));
  try {
    await backup(origen, rutaCopia);
    const copia = new DatabaseSync(rutaCopia, { readOnly: true });
    try {
      const resultado = copia.prepare("PRAGMA integrity_check").all();
      if (resultado.length !== 1 || resultado[0].integrity_check !== "ok") {
        throw new Error("El respaldo no superó la verificación de integridad.");
      }
    } finally {
      copia.close();
    }
  } catch (error) {
    await rm(rutaCopia, { force: true });
    throw error;
  }
} finally {
  origen.close();
}
console.log("Copia SQLite verificada.");
