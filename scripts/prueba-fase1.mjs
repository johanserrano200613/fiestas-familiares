import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { once } from "node:events";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as esperar } from "node:timers/promises";
import { chromium, devices, expect } from "@playwright/test";

const base = resolve("data", `prueba-${process.pid}.sqlite`);
const pdfRuta = base + ".pdf";
const copiaRuta = base + ".copia";
const env = { ...process.env, DATABASE_URL: "file:" + base, NEXT_TELEMETRY_DISABLED: "1" };
const node = process.execPath;
let servidor;
let navegador;
let sqlite;

async function entrar(pagina, nombre, pin) {
  await pagina.getByLabel("Nombre", { exact: true }).fill(nombre);
  await pagina.getByLabel("PIN", { exact: true }).fill(pin);
  await Promise.all([
    pagina.waitForResponse((respuesta) => respuesta.request().method() === "POST" && new URL(respuesta.url()).pathname === "/login"),
    pagina.getByRole("button", { name: "Entrar" }).click(),
  ]);
}

try {
  await mkdir("data", { recursive: true });
  await writeFile(base, "", { flag: "wx", mode: 0o600 });
  execFileSync(node, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env, stdio: "inherit" });
  execFileSync(node, ["--import", "tsx", "scripts/demo.ts"], { env, stdio: "inherit" });
  sqlite = new DatabaseSync(base);

  const temporal = createServer().listen(0, "127.0.0.1");
  await once(temporal, "listening");
  const puerto = temporal.address().port;
  await new Promise((resolver) => temporal.close(resolver));
  const origen = `http://127.0.0.1:${puerto}`;
  servidor = spawn(node, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(puerto)], { env, stdio: "inherit" });
  let listo = false;
  for (let intento = 0; intento < 50; intento++) {
    const respuesta = await fetch(origen + "/login").catch(() => null);
    if (respuesta?.ok) { listo = true; break; }
    if (servidor.exitCode !== null) break;
    await esperar(200);
  }
  assert(listo, "Next.js debe iniciar. Ejecuta npm run build antes de la prueba.");

  navegador = await chromium.launch({
    executablePath: process.env.CHROMIUM_BIN,
    args: ["--no-sandbox"],
  });
  const movil = await navegador.newContext({ ...devices["Pixel 7"], baseURL: origen });
  // Simula el selector del sistema y comprueba el contenido del archivo que recibe.
  await movil.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", { value: (datos) => datos.files?.[0]?.type === "application/pdf" });
    Object.defineProperty(navigator, "share", { value: async (datos) => {
      window.pdfCompartido = {
        archivo: datos.files[0].name,
        firma: await datos.files[0].slice(0, 5).text(),
      };
    } });
  });
  const pagina = await movil.newPage();
  await pagina.goto("/login");
  await entrar(pagina, "  TÍA ", "123456");
  await expect(pagina.getByRole("heading", { name: "Hola, Tía" })).toBeVisible();
  await expect(pagina.getByText("Hoy", { exact: true })).toHaveCount(0);
  await expect(pagina.getByText("Cobrar", { exact: true })).toHaveCount(0);
  await pagina.getByRole("link", { name: "Nueva cotización" }).click();
  await pagina.getByLabel("Nombre del cliente").fill("Cliente de prueba");
  await pagina.getByLabel("Teléfono colombiano").fill("300 123 4567");
  await pagina.getByLabel("Fecha y hora del evento").fill("2027-01-02T15:00");
  await pagina.getByLabel("Lugar del evento").fill("Café Origen");
  await pagina.getByLabel("Válida hasta").fill("2026-12-31");
  await pagina.getByLabel("Servicio del catálogo").selectOption({ label: "Sonido · Sonido para evento (ejemplo)" });
  await pagina.getByRole("button", { name: "Agregar servicio", exact: true }).click();
  await pagina.getByLabel("Precio unitario cobrado").fill("280000");
  await expect(pagina.getByRole("status").filter({ hasText: "fuera del rango" })).toBeVisible();

  await pagina.getByLabel("Servicio del catálogo").selectOption({ label: "Flores · Arreglo floral (ejemplo)" });
  await pagina.getByRole("button", { name: "Agregar servicio", exact: true }).click();
  await expect(pagina.getByLabel("Precio base acordado para esta cotización")).toHaveValue("");
  await expect(pagina.getByLabel("Precio unitario cobrado").nth(1)).toHaveValue("");
  await pagina.getByRole("button", { name: "Emitir y generar PDF" }).click();
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS total FROM Version").get().total, 0);
  await pagina.getByLabel("Precio base acordado para esta cotización").fill("90000");
  await pagina.getByLabel("Precio unitario cobrado").nth(1).fill("95000");

  await pagina.getByRole("button", { name: "Agregar línea libre" }).click();
  await pagina.getByLabel("Descripción").fill("Transporte");
  await pagina.getByLabel("Unidad", { exact: true }).fill("viaje");
  await pagina.getByLabel("Qué incluye").fill("Traslado hasta el salón.");
  await pagina.getByLabel("Precio unitario cobrado").nth(2).fill("50000");
  await pagina.getByLabel("Descuento").fill("10000");
  await pagina.getByLabel("Anticipo solicitado").fill("100000");

  await pagina.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(pagina.getByRole("heading", { name: "Cotización #1" })).toBeVisible();
  assert.equal((await pagina.request.get("/cotizaciones/1/pdf")).status(), 404);
  await pagina.getByRole("button", { name: "Emitir y generar PDF" }).click();
  await expect(pagina.getByText("Versión 1 · Emitida")).toBeVisible();
  await expect(pagina.getByText("+573001234567")).toBeVisible();
  await expect(pagina.getByText("$ 415.000", { exact: true })).toBeVisible();
  await expect(pagina.getByText("$ 315.000", { exact: true })).toBeVisible();

  const enlace = await pagina.getByRole("link", { name: "Abrir WhatsApp" }).getAttribute("href");
  assert.match(enlace, /^https:\/\/wa\.me\/573001234567\?text=/);
  const respuestaPDF = await pagina.request.get("/cotizaciones/1/pdf");
  assert.equal(respuestaPDF.status(), 200);
  assert.equal(respuestaPDF.headers()["content-type"], "application/pdf");
  const pdf = await respuestaPDF.body();
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  await writeFile(pdfRuta, pdf);
  try {
    const contenido = execFileSync("pdftotext", [pdfRuta, "-"], { encoding: "utf8" });
    for (const fragmento of ["Cotización #1", "Café Origen", "31/12/2026", "Incluye:", "Total: $ 415.000", "Anticipo solicitado: $ 100.000", "Saldo previsto: $ 315.000"]) {
      assert(contenido.includes(fragmento), "Texto esperado en el PDF: " + fragmento);
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    console.log("pdftotext no está instalado. Se verificaron el formato y la firma del PDF.");
  }
  await pagina.getByRole("button", { name: "Compartir PDF" }).click();
  await expect.poll(() => pagina.evaluate(() => window.pdfCompartido)).toEqual({
    archivo: "cotizacion-1-v1.pdf", firma: "%PDF-",
  });
  await pagina.getByRole("button", { name: "Marcar como enviada" }).click();
  await expect(pagina.getByText("Versión 1 · Enviada")).toBeVisible();

  const escritorio = await navegador.newContext({ baseURL: origen });
  await escritorio.addInitScript(() => Object.defineProperty(navigator, "canShare", { value: () => false }));
  const admin = await escritorio.newPage();
  await admin.goto("/login");
  await entrar(admin, "Admin", "234567");
  await admin.getByRole("link", { name: "Editar catálogo" }).click();
  await admin.getByRole("link", { name: "Editar Sonido para evento" }).click();
  await expect(admin.getByLabel("Precio base (COP)")).toHaveValue("350000");
  await admin.getByLabel("Precio base (COP)").fill("390000");
  await admin.getByRole("button", { name: "Guardar servicio" }).click();
  await expect(admin.getByRole("heading", { name: "Catálogo" })).toBeVisible();
  await admin.goto("/cotizaciones/1");
  await expect(admin.getByRole("button", { name: "Compartir PDF" })).toHaveCount(0);
  await expect(admin.getByRole("link", { name: "Abrir WhatsApp" })).toBeVisible();
  await expect(admin.getByRole("link", { name: "Descargar PDF" })).toBeVisible();

  await pagina.getByRole("button", { name: "Crear nueva versión" }).click();
  await expect(pagina.getByText("Versión 2 · Borrador")).toBeVisible();
  await expect(pagina.getByText("Base unitaria: $ 350.000", { exact: false })).toBeVisible();
  await pagina.getByLabel("Precio unitario cobrado").first().fill("320000");
  await pagina.getByRole("button", { name: "Emitir y generar PDF" }).click();
  await expect(pagina.getByText("Versión 2 · Emitida")).toBeVisible();
  await pagina.getByRole("button", { name: "Marcar como enviada" }).click();
  await expect(pagina.getByText("Versión 2 · Enviada")).toBeVisible();
  await pagina.getByRole("link", { name: "Versión 1", exact: true }).click();
  await pagina.getByRole("button", { name: "Marcar como aceptada" }).click();
  await expect(pagina.getByText("Versión 1 · Aceptada por el cliente")).toBeVisible();
  assert.equal(sqlite.prepare("SELECT versionAceptadaId FROM Cotizacion").get().versionAceptadaId, 1);
  const precios = sqlite.prepare(`SELECT precioBase, precioCobrado, fuera_de_rango
    FROM Linea WHERE versionId = 1 ORDER BY orden`).all();
  assert.deepEqual(precios.map((fila) => Object.values(fila)), [
    [350000, 280000, 1], [90000, 95000, 0], [null, 50000, 0],
  ]);
  assert.equal(sqlite.prepare("SELECT precioCobrado FROM Linea WHERE versionId = 2 AND orden = 0").get().precioCobrado, 320000);
  assert.equal(sqlite.prepare("SELECT precioBase FROM Servicio WHERE nombre = 'Sonido para evento'").get().precioBase, 390000);

  const tercero = await navegador.newContext({ baseURL: origen });
  const responsable = await tercero.newPage();
  assert.equal((await responsable.request.get("/cotizaciones/1/pdf")).status(), 401);
  await responsable.goto("/login");
  for (let i = 0; i < 5; i++) {
    await entrar(responsable, "Sonido", "000000");
    await expect(responsable.getByRole("alert").filter({ hasText: "Nombre o PIN incorrecto" })).toContainText("15 minutos");
  }
  await entrar(responsable, "Sonido", "345678");
  await expect(responsable.getByRole("alert").filter({ hasText: "Nombre o PIN incorrecto" })).toContainText("bloqueado");
  assert(sqlite.prepare("SELECT bloqueoHasta FROM IntentosPin WHERE clave = 'sonido'").get().bloqueoHasta > Date.now() / 1000);
  sqlite.exec("UPDATE IntentosPin SET bloqueoHasta = 1, ventanaHasta = 1 WHERE clave = 'sonido'");
  await entrar(responsable, "Sonido", "345678");
  await expect(responsable.getByRole("heading", { name: "Mis tareas" })).toBeVisible();
  assert.equal((await responsable.request.get("/cotizaciones/1/pdf")).status(), 403);
  await responsable.goto("/catalogo");
  await expect(responsable.getByRole("heading", { name: "Mis tareas" })).toBeVisible();

  execFileSync(node, ["scripts/respaldo.mjs", base, copiaRuta], { stdio: "inherit" });
  const restaurada = new DatabaseSync(copiaRuta, { readOnly: true });
  assert.equal(restaurada.prepare("SELECT versionAceptadaId FROM Cotizacion").get().versionAceptadaId, 1);
  assert.equal(restaurada.prepare("SELECT COUNT(*) AS total FROM Version").get().total, 2);
  restaurada.close();
  console.log("Fase 1 verificada en Chromium móvil simulado y escritorio, con respaldo SQLite restaurado.");
} finally {
  await navegador?.close();
  if (servidor?.exitCode === null) {
    servidor.kill();
    await once(servidor, "exit");
  }
  sqlite?.close();
  await Promise.all([base, base + "-wal", base + "-shm", base + "-journal", pdfRuta, copiaRuta].map((ruta) => rm(ruta, { force: true })));
}
