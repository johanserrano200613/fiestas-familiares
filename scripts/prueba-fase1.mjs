import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { once } from "node:events";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as esperar } from "node:timers/promises";
import { chromium, devices, expect } from "@playwright/test";

const base = resolve("data", `prueba-${process.pid}.sqlite`);
const pdfRuta = base + ".pdf";
const copiaRuta = base + ".copia";
const conjuntoRuta = base + ".respaldo";
const baseAnterior = base + ".anterior";
const env = {
  ...process.env,
  FIESTAS_MODO: "individual",
  DATABASE_URL: "file:" + base,
  NEXT_TELEMETRY_DISABLED: "1",
  // Simula el encabezado que sobrescribe el proxy de confianza en producción.
  FIESTAS_PROXY_CONFIABLE: "1",
  FIESTAS_PDF_DIR: base + ".pdfs",
  FIESTAS_IMAGENES_PDF: base + ".imagenes.json",
  FIESTAS_CONFIG_PDF: base + ".configuracion.json",
};
const node = process.execPath;
let servidor;
let navegador;
let sqlite;

async function esperarFormulario(pagina, nombre, valor) {
  await expect.poll(() => pagina.evaluate(({ nombre, valor }) => {
    const campo = document.querySelector(`input[name="${nombre}"]`);
    return campo === null || campo.value !== valor;
  }, { nombre, valor })).toBe(true);
}

async function entrar(pagina, nombre, pin) {
  await pagina.getByLabel("Nombre", { exact: true }).fill(nombre);
  await pagina.getByLabel("PIN", { exact: true }).fill(pin);
  await Promise.all([
    pagina.waitForResponse((respuesta) => respuesta.request().method() === "POST" && new URL(respuesta.url()).pathname === "/login"),
    pagina.getByRole("button", { name: "Entrar" }).click(),
  ]);
  await esperarFormulario(pagina, "pin", pin);
}

const hash = (dato) => createHash("sha256").update(dato).digest("hex");
const contador = (clave) => sqlite.prepare("SELECT * FROM LimitePin WHERE clave = ?").get(clave);
async function comprobarAncho(pagina, ancho) {
  assert.equal(await pagina.evaluate(() => window.innerWidth), ancho);
  assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth), ancho);
}

const errorPin = (pagina) => pagina.getByRole("alert").filter({ hasText: "Los datos son incorrectos" });
const nuevoContexto = (origen, ip) => navegador.newContext({
  baseURL: origen,
  extraHTTPHeaders: ip ? { "x-fiestas-ip": ip } : {},
});

function comprobarBloqueo(clave, minutos) {
  const registro = contador(clave);
  assert(registro, "Falta el contador " + clave);
  const restante = registro.bloqueadoHasta - Math.floor(Date.now() / 1000);
  assert(restante <= minutos * 60 && restante >= minutos * 60 - 4, `Se esperaban ${minutos} minutos, quedaron ${restante} segundos`);
}

function cargarCuenta(rol, nombre, pin) {
  return spawnSync(node, ["--import", "tsx", "scripts/usuario.ts", rol, nombre], {
    env: { ...env, USUARIO_PIN: pin }, encoding: "utf8",
  });
}

async function enviarCambio(pagina, actual, nuevo) {
  await pagina.getByLabel("PIN actual", { exact: true }).fill(actual);
  await pagina.getByLabel("PIN nuevo", { exact: true }).fill(nuevo);
  await pagina.getByLabel("Repite el PIN nuevo").fill(nuevo);
  await Promise.all([
    pagina.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/cambiar-pin"),
    pagina.getByRole("button", { name: "Guardar PIN", exact: true }).click(),
  ]);
  await esperarFormulario(pagina, "actual", actual);
}

async function probarMigraciones() {
  const anterior = new DatabaseSync(baseAnterior);
  try {
    const rutas = [
      "202612110001_fase_1_base", "202612110002_pin_seguro", "202612110003_historial_aceptaciones",
    ];
    const [original, seguridad, historial] = await Promise.all(rutas.map((ruta) =>
      readFile(`prisma/migrations/${ruta}/migration.sql`, "utf8"),
    ));
    anterior.exec(original);
    anterior.exec(`
      INSERT INTO Usuario (id, nombre, login, pinHash, rol) VALUES (1, 'Demo', 'demo', 'demo', 'TIA');
      INSERT INTO Sesion (tokenHash, usuarioId, vence) VALUES ('temporal', 1, 1900000000000);
      INSERT INTO Cotizacion (id, creadorId) VALUES (1, 1);
      INSERT INTO Version (id, cotizacionId, numero, cliente, telefono, lugar, vigencia, descuento, anticipo, emitida, enviada)
        VALUES (3, 1, 1, 'Demo', '+573001234567', '', '2030-01-01', 0, 0, 1797000000000, 1797000000000);
      UPDATE Cotizacion SET versionAceptadaId = 3, aceptadaPorId = 1, aceptadaEn = 1797000000000 WHERE id = 1;
    `);
    anterior.exec(seguridad);
    anterior.exec(historial);
    assert.equal(anterior.prepare("SELECT debeCambiarPin FROM Usuario").get().debeCambiarPin, 1);
    assert.equal(anterior.prepare("SELECT COUNT(*) AS total FROM Sesion").get().total, 0);
    assert.deepEqual(Object.values(anterior.prepare(
      "SELECT versionId, usuarioId, registradaEn FROM AceptacionCotizacion",
    ).get()), [3, 1, 1797000000000]);
    for (const ruta of ["202612120001_pdf_certificado", "202612120002_pdf_publico"]) {
      anterior.exec(await readFile(`prisma/migrations/${ruta}/migration.sql`, "utf8"));
    }
    anterior.exec("UPDATE Version SET codigoPDF = 'codigo-qr-anterior', sha256PDF = 'privado', sha256PDFPublico = 'publico' WHERE id = 3");
    anterior.exec(await readFile("prisma/migrations/202612120003_enlace_cliente/migration.sql", "utf8"));
    const migrada = anterior.prepare("SELECT codigoPDF, codigoCliente, sha256PDFPublico FROM Version WHERE id = 3").get();
    assert.equal(migrada.codigoPDF, "codigo-qr-anterior");
    assert.equal(migrada.sha256PDFPublico, "publico");
    assert.match(migrada.codigoCliente, /^[a-f0-9]{32}$/);
  } finally {
    anterior.close();
  }
}

try {
  await mkdir("data", { recursive: true });
  await writeFile(base, "", { flag: "wx", mode: 0o600 });
  execFileSync(node, ["node_modules/prisma/build/index.js", "migrate", "deploy"], { env, stdio: "inherit" });
  execFileSync(node, ["--import", "tsx", "scripts/demo.ts"], { env, stdio: "inherit" });
  sqlite = new DatabaseSync(base);
  await probarMigraciones();
  for (const [rol, pin] of [
    ["TIA", "111111"], ["TIA", "121212"], ["TIA", "123456"], ["TIA", "654321"],
    ["TIA", "012345"], ["TIA", "345678"], ["TIA", "28461937"], ["TIA", "234567"], ["ADMIN", "7428591"],
  ]) assert.notEqual(cargarCuenta(rol, "Rechazada", pin).status, 0, "El CLI aceptó un PIN inválido");
  assert.equal(cargarCuenta("TIA", "Nueva", "527486").status, 0);
  assert.equal(cargarCuenta("ADMIN", "Operadora", "74152869").status, 0);
  assert.equal(sqlite.prepare("SELECT debeCambiarPin FROM Usuario WHERE login = 'nueva'").get().debeCambiarPin, 1);

  const temporal = createServer().listen(0, "127.0.0.1");
  await once(temporal, "listening");
  const puerto = temporal.address().port;
  await new Promise((resolver) => temporal.close(resolver));
  const origen = `http://127.0.0.1:${puerto}`;
  env.FIESTAS_URL_PUBLICA = "http://127.0.0.1:" + puerto;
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
  const movil = await navegador.newContext({ ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, baseURL: origen });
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
  await expect(pagina).toHaveURL(/\/cotizaciones\/nueva$/);
  await expect(pagina.getByRole("heading", { name: "Nueva cotización" })).toBeVisible();
  await expect(pagina.getByLabel("Nombre del cliente")).toHaveCount(0);
  await expect(pagina.getByText("Hoy", { exact: true })).toHaveCount(0);
  await expect(pagina.getByText("Cobrar", { exact: true })).toHaveCount(0);
  await comprobarAncho(pagina, 390);
  const siguiente = pagina.getByRole("button", { name: "Siguiente" });
  assert((await siguiente.boundingBox()).height >= 48);
  assert.equal(await siguiente.evaluate((boton) => getComputedStyle(boton).fontSize), "16px");
  await pagina.getByText("Menú", { exact: false }).first().click();
  await expect(pagina.getByRole("link", { name: "Guardadas" })).toBeVisible();
  await expect(pagina.getByRole("link", { name: "Catálogo", exact: true })).toHaveCount(0);
  await pagina.keyboard.press("Escape");
  await expect(pagina.getByRole("link", { name: "Guardadas" })).toBeHidden();

  await pagina.getByLabel("Buscar servicio").fill("sonido");
  await pagina.getByRole("button", { name: /Sonido para evento/ }).click();
  await pagina.getByRole("button", { name: "Agregados (1)", exact: true }).click();
  const sonido = pagina.getByRole("article").filter({ hasText: "Sonido para evento" });
  await sonido.getByRole("button", { name: "Sumar unidad" }).click();
  await expect(sonido.getByLabel("Cantidad", { exact: true })).toHaveValue("2");
  await expect(pagina.getByLabel("Total de agregados")).toContainText("$ 700.000");
  await sonido.getByRole("button", { name: "Restar unidad" }).click();
  await sonido.getByRole("button", { name: /Sonido para evento/ }).click();
  await sonido.getByRole("button", { name: /^Editar precio/ }).click();
  await sonido.getByLabel("Precio unitario cobrado").fill("280000");
  await sonido.getByRole("button", { name: "Listo" }).click();
  await expect(pagina.getByRole("status").filter({ hasText: "fuera del rango" })).toBeVisible();

  await pagina.getByRole("button", { name: "Cerrar agregados" }).click();
  await pagina.getByLabel("Buscar servicio").fill("");
  await pagina.getByRole("button", { name: "Flores", exact: true }).click();
  await expect(pagina.getByRole("button", { name: "Flores", exact: true })).toHaveAttribute("aria-pressed", "true");
  await pagina.getByRole("button", { name: /Arreglo floral/ }).click();
  const flores = pagina.getByRole("article").filter({ hasText: "Arreglo floral" });
  await expect(flores.getByLabel("Precio base acordado para esta cotización")).toHaveValue("");
  await expect(flores.getByLabel("Precio unitario cobrado")).toHaveValue("");
  await siguiente.click();
  await expect(pagina.getByLabel("Nombre del cliente")).toHaveCount(0);
  await flores.getByLabel("Precio base acordado para esta cotización").fill("90000");
  await flores.getByLabel("Precio unitario cobrado").fill("95000");

  await pagina.getByRole("button", { name: "Cerrar agregados" }).click();
  await pagina.getByRole("button", { name: "Agregar línea libre" }).click();
  const libre = pagina.getByRole("dialog", { name: "Agregados a la cotización" }).getByRole("article").nth(2);
  await libre.getByLabel("Descripción").fill("Transporte");
  await libre.getByLabel("Unidad", { exact: true }).fill("viaje");
  await libre.getByLabel("Qué incluye").fill("Traslado hasta el salón.");
  await libre.getByLabel("Precio unitario cobrado").fill("50000");
  await siguiente.click();

  await expect(pagina.getByText("Fecha por definir", { exact: true })).toBeVisible();
  await pagina.getByText("Más datos", { exact: true }).click();
  await expect(pagina.getByLabel("Válida hasta")).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
  await pagina.getByRole("button", { name: "Guardar borrador" }).click();
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS total FROM Version").get().total, 0);
  await pagina.getByLabel("Nombre del cliente").fill("Cliente de prueba");
  await pagina.getByLabel("Teléfono colombiano").fill("300 123 4567");
  await pagina.getByLabel("Fecha y hora del evento").fill("2027-01-02T15:00");
  await pagina.getByLabel("Lugar del evento").fill("Café Origen");
  await pagina.getByLabel("Válida hasta").fill("2026-12-31");
  await pagina.getByLabel("Descuento").fill("10000");
  await pagina.getByRole("button", { name: "Anticipo del 25 %" }).click();
  await expect(pagina.getByLabel("Anticipo solicitado")).toHaveValue("103.750");
  await pagina.getByLabel("Anticipo solicitado").fill("100000");
  await pagina.getByRole("button", { name: "Volver a Armar" }).click();
  await expect(pagina.getByLabel("Total de la cotización")).toHaveText("$ 415.000");
  await siguiente.click();
  await pagina.reload();
  await expect(pagina.getByText("Este borrador solo está en este dispositivo. Toca Guardar borrador para conservarlo.")).toBeVisible();
  await pagina.getByRole("button", { name: "Retomar" }).click();
  await expect(pagina.getByLabel("Nombre del cliente")).toHaveValue("Cliente de prueba");
  await expect(pagina.getByLabel("Anticipo solicitado")).toHaveValue("100.000");
  await comprobarAncho(pagina, 390);

  await pagina.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(pagina.getByRole("heading", { name: "Cotización #1" })).toBeVisible();
  await expect.poll(() => pagina.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("serranos:cotizacion:")).length)).toBe(0);
  assert.equal((await pagina.request.get("/cotizaciones/1/pdf")).status(), 404);
  await siguiente.click();
  await pagina.getByRole("button", { name: "Emitir y generar PDF" }).click();
  await expect(pagina.getByText("Versión 1 · Emitida")).toBeVisible();
  await expect(pagina.getByText("+573001234567", { exact: true })).toHaveCount(0);
  await comprobarAncho(pagina, 390);
  await expect(pagina.getByText("Total $ 415.000", { exact: true })).toBeVisible();

  const enviarWhatsApp = pagina.getByRole("link", { name: "Enviar por WhatsApp", exact: true });
  const enlace = await enviarWhatsApp.getAttribute("href");
  assert.match(enlace, /^https:\/\/wa\.me\/573001234567\?text=/);
  const respuestaPDF = await pagina.request.get("/cotizaciones/1/pdf");
  assert.equal(respuestaPDF.status(), 200);
  assert.equal(respuestaPDF.headers()["content-type"], "application/pdf");
  const pdf = await respuestaPDF.body();
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  const certificado = sqlite.prepare("SELECT codigoPDF, codigoCliente, sha256PDF FROM Version WHERE id = 1").get();
  assert.match(certificado.codigoPDF, /^[a-f0-9]{32}$/);
  assert.equal(hash(pdf), certificado.sha256PDF);
  assert.deepEqual(pdf, await (await pagina.request.get("/cotizaciones/1/pdf")).body());
  assert.deepEqual(pdf, await readFile(resolve(env.FIESTAS_PDF_DIR, certificado.codigoPDF + ".pdf")));
  assert.match(certificado.codigoCliente, /^[a-f0-9]{32}$/);
  assert.notEqual(certificado.codigoPDF, certificado.codigoCliente);
  const verificar = "/verificar/" + certificado.codigoPDF;
  const publico = "/c/" + certificado.codigoCliente;
  const consultaVerificar = await fetch(origen + verificar, { headers: { "x-fiestas-ip": "198.51.100.11" } });
  assert.equal(consultaVerificar.status, 200);
  assert(!(await consultaVerificar.text()).includes("Ver o descargar PDF"));
  assert.equal((await fetch(origen + "/c/" + certificado.codigoPDF + "?pdf")).status, 404);
  assert.equal((await fetch(origen + "/verificar/" + certificado.codigoCliente)).status, 404);
  assert(new URL(enlace).searchParams.get("text").includes(origen + publico));
  assert.match(new URL(enlace).searchParams.get("text"), /^Hola, .*cotización N.º 1/);
  const respuestaPublica = await fetch(origen + publico, { headers: { "x-fiestas-ip": "198.51.100.11" } });
  assert.equal(respuestaPublica.status, 200);
  const vista = await respuestaPublica.text();
  assert.match(vista, /Cotización N.º 1 · versión 1/);
  assert.match(vista, /415.000/);
  assert(!vista.includes("573001234567") && !vista.includes("Café Origen"));
  const clientePrivado = sqlite.prepare("SELECT cliente FROM Version WHERE id = 1").get().cliente;
  assert(!vista.includes(clientePrivado));
  assert(vista.includes("Ver o descargar PDF"));
  const pdfPublico = await fetch(origen + publico + "?pdf", { headers: { "x-fiestas-ip": "198.51.100.11" } });
  assert.equal(pdfPublico.status, 200);
  assert.equal(pdfPublico.headers.get("content-type"), "application/pdf");
  const bytesPublicos = Buffer.from(await pdfPublico.arrayBuffer());
  assert.equal(hash(bytesPublicos), sqlite.prepare("SELECT sha256PDFPublico FROM Version WHERE id = 1").get().sha256PDFPublico);
  await writeFile(pdfRuta, bytesPublicos);
  try {
    const contenido = execFileSync("pdftotext", [pdfRuta, "-"], { encoding: "utf8" });
    assert(!contenido.includes("573001234567") && !contenido.includes(clientePrivado) && !contenido.includes("Café Origen"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const invalido = origen + "/c/" + "0".repeat(32) + "?pdf";
  for (let i = 0; i < 30; i++) {
    assert.equal((await fetch(invalido, { headers: { "x-fiestas-ip": "198.51.100.12" } })).status, 404);
  }
  assert.equal((await fetch(origen + verificar, { headers: { "x-fiestas-ip": "198.51.100.12" } })).status, 429);
  assert.equal((await fetch(origen + publico, { headers: { "x-fiestas-ip": "198.51.100.11" } })).status, 200);
  await writeFile(pdfRuta, pdf);
  try {
    const contenido = execFileSync("pdftotext", [pdfRuta, "-"], { encoding: "utf8" });
    assert(!contenido.includes("Condiciones"));
    assert.match(contenido, /Subtotal[\s\S]*Descuento[\s\S]*Total[\s\S]*Anticipo[\s\S]*Saldo/);
    assert.match(contenido, /Escanea para verificar\s+esta\s+cotización/);
    assert(contenido.includes("+57 300 123 4567"));
    for (const fragmento of ["Cotización N.º 1 · versión 1", "Café Origen", "31/12/2026", "Total", "$ 415.000", "Anticipo", "$ 100.000", "Saldo", "$ 315.000", certificado.codigoPDF.slice(0, 12).toUpperCase()]) {
      assert(contenido.includes(fragmento), "Texto esperado en el PDF: " + fragmento);
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    console.log("pdftotext no está instalado. Se verificaron el formato y la firma del PDF.");
  }
  const opciones = pagina.getByText("Más opciones", { exact: true });
  await expect(pagina.getByRole("link", { name: "Descargar PDF" })).toBeHidden();
  await opciones.click();
  await pagina.getByRole("button", { name: "Compartir PDF", exact: true }).click();
  await expect.poll(() => pagina.evaluate(() => window.pdfCompartido)).toEqual({
    archivo: "cotizacion-1-v1.pdf", firma: "%PDF-",
  });
  await opciones.click();
  await movil.route("https://wa.me/**", (ruta) => ruta.fulfill({ body: "WhatsApp de prueba" }));
  async function volverDeWhatsApp() {
    const [chat] = await Promise.all([pagina.waitForEvent("popup"), enviarWhatsApp.click()]);
    await chat.close();
    await pagina.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(pagina.getByText("¿Ya la enviaste?")).toBeVisible();
  }
  await volverDeWhatsApp();
  await pagina.getByRole("button", { name: "No", exact: true }).click();
  await expect(pagina.getByText("¿Ya la enviaste?")).toBeHidden();
  assert.equal(sqlite.prepare("SELECT enviada FROM Version WHERE id = 1").get().enviada, null);
  await volverDeWhatsApp();
  await pagina.getByRole("button", { name: "Sí", exact: true }).click();
  await expect(pagina.getByText("Versión 1 · Enviada")).toBeVisible();

  const escritorio = await navegador.newContext({ baseURL: origen, viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true });
  await escritorio.addInitScript(() => Object.defineProperty(navigator, "canShare", { value: () => false }));
  const admin = await escritorio.newPage();
  await admin.goto("/login");
  await entrar(admin, "Admin", "28461937");
  await expect(admin).toHaveURL(/\/cotizaciones\/nueva$/);
  await comprobarAncho(admin, 820);
  await expect(admin.getByRole("heading", { name: "Servicios del catálogo" })).toBeVisible();
  await admin.getByText("Menú", { exact: false }).first().click();
  await admin.getByRole("link", { name: "Catálogo", exact: true }).click();
  await admin.getByRole("link", { name: "Editar Sonido para evento" }).click();
  await expect(admin.getByLabel("Precio base (COP)")).toHaveValue("350000");
  await admin.getByLabel("Precio base (COP)").fill("390000");
  await admin.getByRole("button", { name: "Guardar servicio" }).click();
  await expect(admin.getByRole("heading", { name: "Catálogo" })).toBeVisible();
  await admin.goto("/cotizaciones/1");
  await expect(admin.getByRole("link", { name: "Enviar por WhatsApp" })).toBeVisible();
  await admin.getByText("Más opciones", { exact: true }).click();
  await expect(admin.getByRole("link", { name: "Descargar PDF" })).toBeVisible();

  await admin.getByText("Guardar como plantilla", { exact: true }).click();
  await admin.getByLabel("Nombre de la plantilla").fill("Montaje de prueba");
  await admin.getByRole("button", { name: "Guardar plantilla" }).click();
  await expect(admin.getByText("Plantilla guardada.")).toBeVisible();
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS total FROM LineaPlantilla").get().total, 2);
  const nuevaPlantilla = await escritorio.newPage();
  await nuevaPlantilla.setViewportSize({ width: 390, height: 844 });
  await nuevaPlantilla.goto("/cotizaciones/nueva");
  await nuevaPlantilla.getByText("Usar plantilla", { exact: true }).click();
  await nuevaPlantilla.getByRole("button", { name: "Montaje de prueba", exact: true }).click();
  await expect(nuevaPlantilla.getByText("Plantilla agregada con los precios del catálogo.")).toBeVisible();
  const agregadosPlantilla = nuevaPlantilla.getByRole("dialog", { name: "Agregados a la cotización" });
  await expect(agregadosPlantilla.getByRole("heading", { name: "Agregados (2)", exact: true })).toBeVisible();
  const totalPlantilla = agregadosPlantilla.getByLabel("Total de agregados");
  await expect(totalPlantilla).toContainText("$ 390.000");
  const baseAcordada = nuevaPlantilla.getByLabel("Precio base acordado para esta cotización (COP)");
  await expect(baseAcordada).toHaveValue("");
  await baseAcordada.fill("90000");
  await nuevaPlantilla.getByLabel("Precio unitario cobrado").fill("90000");
  await expect(totalPlantilla).toContainText("$ 480.000");
  await comprobarAncho(nuevaPlantilla, 390);
  await nuevaPlantilla.getByRole("button", { name: "Siguiente", exact: true }).click();
  await expect(nuevaPlantilla.getByLabel("Nombre del cliente", { exact: true })).toHaveValue("");
  await nuevaPlantilla.evaluate(() => {
    for (const clave of Object.keys(localStorage)) if (clave.startsWith("serranos:cotizacion:") && clave.includes(":nueva:")) localStorage.removeItem(clave);
  });
  await nuevaPlantilla.close();

  await admin.goto("/configuracion-pdf");
  await admin.getByLabel("Nombre del negocio").fill("Happy Day Pruebas");
  await admin.getByLabel("Logo del negocio").setInputFiles("public/serranos/logo.png");
  await admin.getByRole("button", { name: "Guardar configuración" }).click();
  await expect(admin.getByText("Configuración guardada.")).toBeVisible();
  await expect(admin.locator("header")).toContainText("Happy Day Pruebas");
  await expect(admin.locator("header img")).toHaveAttribute("src", /^data:image\/png;base64,/);
  await admin.locator('input[name="sello"]').setInputFiles("public/serranos/logo.png");
  await admin.locator('input[name="firma"]').setInputFiles("public/happy-day/logo.png");
  await admin.getByRole("button", { name: "Guardar imágenes" }).click();
  await expect(admin.getByText("Imágenes guardadas para futuras emisiones.")).toBeVisible();
  assert.deepEqual(pdf, await (await pagina.request.get("/cotizaciones/1/pdf")).body());

  await opciones.click();
  await pagina.getByRole("button", { name: "Crear nueva versión" }).click();
  await expect(pagina.getByText("Versión 2 · Borrador")).toBeVisible();
  await pagina.getByRole("button", { name: "Agregados (3)", exact: true }).click();
  await pagina.getByRole("button", { name: /Sonido para evento/ }).last().click();
  await expect(pagina.getByText("Base unitaria: $ 350.000", { exact: false })).toBeVisible();
  await pagina.getByRole("button", { name: /^Editar precio/ }).first().click();
  await pagina.getByLabel("Precio unitario cobrado").first().fill("320000");
  await siguiente.click();
  await pagina.getByRole("button", { name: "Emitir y generar PDF" }).click();
  await expect(pagina.getByText("Versión 2 · Emitida")).toBeVisible();
  const certificado2 = sqlite.prepare("SELECT codigoPDF, sha256PDF FROM Version WHERE id = 2").get();
  assert.notEqual(certificado2.codigoPDF, certificado.codigoPDF);
  const pdf2 = await (await pagina.request.get("/cotizaciones/2/pdf")).body();
  assert.equal(hash(pdf2), certificado2.sha256PDF);
  await writeFile(pdfRuta, pdf2);
  try {
    const metadatos = execFileSync("pdfinfo", [pdfRuta], { encoding: "utf8" });
    assert.match(metadatos, /^Title:.*Happy Day Pruebas/m);
    assert.match(metadatos, /^Author:\s+Happy Day Pruebas/m);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const imagenesEnPDF = (archivo) => [...archivo.toString("latin1").matchAll(/\/Subtype \/Image\b/g)].length;
  assert(imagenesEnPDF(pdf2) >= imagenesEnPDF(pdf) + 2);
  await volverDeWhatsApp();
  await pagina.getByRole("button", { name: "Sí", exact: true }).click();
  await expect(pagina.getByText("Versión 2 · Enviada")).toBeVisible();
  await opciones.click();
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

  await opciones.click();
  await expect(pagina.getByRole("heading", { name: "Historial de aceptaciones" })).toBeVisible();
  const historial = () => sqlite.prepare("SELECT versionId, usuarioId, registradaEn FROM AceptacionCotizacion ORDER BY id").all();
  const tiaId = sqlite.prepare("SELECT id FROM Usuario WHERE login = 'tía'").get().id;
  const adminId = sqlite.prepare("SELECT id FROM Usuario WHERE login = 'admin'").get().id;
  assert.deepEqual(historial().map((fila) => [fila.versionId, fila.usuarioId]), [[1, tiaId]]);
  const segundaPestana = await movil.newPage();
  await segundaPestana.goto("/cotizaciones/2");
  await segundaPestana.getByRole("button", { name: "Marcar como aceptada" }).click();
  await expect(segundaPestana.getByText("¿Reemplazar la versión 1 por la versión 2?")).toBeVisible();
  await admin.goto("/cotizaciones/2");
  await admin.getByRole("button", { name: "Marcar como aceptada" }).click();
  await expect(admin.getByText("¿Reemplazar la versión 1 por la versión 2?")).toBeVisible();
  await admin.getByRole("button", { name: "Cancelar", exact: true }).click();
  assert.equal(historial().length, 1);
  await admin.getByRole("button", { name: "Marcar como aceptada" }).click();
  await admin.getByRole("button", { name: "Confirmar cambio" }).click();
  await expect(admin.getByText("Versión 2 · Aceptada por el cliente")).toBeVisible();
  await segundaPestana.getByRole("button", { name: "Confirmar cambio" }).click();
  await expect(segundaPestana.getByText("Versión 2 · Aceptada por el cliente")).toBeVisible();
  assert.deepEqual(historial().map((fila) => [fila.versionId, fila.usuarioId]), [[1, tiaId], [2, adminId]]);
  assert(historial().every((fila) => fila.registradaEn <= Date.now() && fila.registradaEn > Date.now() - 60_000));
  await admin.getByText("Menú", { exact: false }).first().click();
  await admin.getByRole("link", { name: "Guardadas", exact: true }).click();
  await expect(admin.getByRole("heading", { name: "Cotizaciones guardadas" })).toBeVisible();
  await expect(admin.getByText("Aceptada", { exact: true })).toBeVisible();
  await comprobarAncho(admin, 820);

  sqlite.prepare("UPDATE Servicio SET nombre = ? WHERE nombre = ?")
    .run("Carpa blanca con luces cálidas", "Decoración básica");
  const pruebaMovil = await movil.newPage();
  await pruebaMovil.goto("/cotizaciones/nueva");
  const agregar = pruebaMovil.getByRole("button", { name: /Carpa blanca con luces cálidas/ });
  for (let i = 0; i < 10; i++) await agregar.tap();
  const abrirPanel = pruebaMovil.getByRole("button", { name: "Agregados (10)" });
  await abrirPanel.tap();
  const panel = pruebaMovil.getByRole("dialog", { name: "Agregados a la cotización" });
  const cerrarPanel = panel.getByRole("button", { name: "Cerrar agregados" });
  const cierre = await cerrarPanel.boundingBox();
  assert(cierre.height >= 48 && cierre.width >= 48);
  const listado = panel.getByRole("list");
  const punto = await listado.boundingBox();
  const cdp = await movil.newCDPSession(pruebaMovil);
  const x = Math.round(punto.x + punto.width / 2);
  const y = Math.round(punto.y + punto.height - 30);
  await cdp.send("Input.dispatchTouchEvent", {type: "touchStart", touchPoints: [{x, y}]});
  for (let i = 1; i <= 8; i++) {
    await cdp.send("Input.dispatchTouchEvent", {type: "touchMove", touchPoints: [{x, y: y - i * 24}]});
  }
  await cdp.send("Input.dispatchTouchEvent", {type: "touchEnd", touchPoints: []});
  await expect.poll(() => listado.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  const panelRect = await panel.boundingBox();
  assert(Math.abs(panelRect.y + panelRect.height - 844) <= 1, "El panel toca el borde inferior de la pantalla");
  const ultimaLinea = panel.getByRole("article").last();
  await ultimaLinea.getByRole("button", { name: "Quitar", exact: true }).tap();
  await expect(panel.getByRole("heading", { name: "Agregados (9)", exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "Deshacer", exact: true }).tap();
  await expect(panel.getByRole("heading", { name: "Agregados (10)", exact: true })).toBeVisible();
  await ultimaLinea.getByRole("button", { name: /^Editar precio/ }).tap();
  await ultimaLinea.getByLabel("Precio unitario cobrado").fill("8450000");
  await expect(panel.getByLabel("Total de agregados")).toContainText("$ 12.500.000");
  for (const control of [panel.getByLabel("Total de agregados"), cerrarPanel, panel.getByRole("button", { name: "Siguiente" })]) {
    const rect = await control.boundingBox();
    assert(rect.x >= 0 && rect.x + rect.width <= 390);
    assert(await control.evaluate(el => el.scrollWidth <= el.clientWidth));
  }
  await comprobarAncho(pruebaMovil, 390);
  await cerrarPanel.tap();
  await expect(abrirPanel).toBeFocused();
  await pruebaMovil.reload();
  await pruebaMovil.getByRole("button", { name: "Descartar" }).tap();
  await expect(pruebaMovil.getByRole("button", { name: "Agregados (0)" })).toBeVisible();
  await agregar.tap();
  await expect.poll(() => pruebaMovil.evaluate(() => Object.keys(localStorage).some(k => k.startsWith("serranos:cotizacion:")))).toBe(true);
  await pruebaMovil.getByText("Menú", {exact: false}).first().tap();
  await pruebaMovil.getByRole("button", { name: "Cerrar sesión" }).tap();
  await expect(pruebaMovil.getByRole("heading", {name: "Inicia sesión"})).toBeVisible();
  assert.equal(await pruebaMovil.evaluate(() => Object.keys(localStorage).some(k => k.startsWith("serranos:cotizacion:"))), false);

  const primeraIp = "192.0.2.10";
  const otraIp = "192.0.2.20";
  const bloqueada = await (await nuevoContexto(origen, primeraIp)).newPage();
  const alterna = await (await nuevoContexto(origen, otraIp)).newPage();
  const clavePareja = "pareja:" + hash("sonido") + ":" + hash(primeraIp);
  assert.equal((await bloqueada.request.get("/cotizaciones/1/pdf")).status(), 401);
  await bloqueada.goto("/login");
  for (const minutos of [5, 15, 60]) {
    for (let i = 0; i < 5; i++) {
      await entrar(bloqueada, "Sonido", "000000");
      await expect(errorPin(bloqueada)).toBeVisible();
    }
    comprobarBloqueo(clavePareja, minutos);
    await entrar(bloqueada, "Sonido", "345678");
    await expect(errorPin(bloqueada)).toBeVisible();
    if (minutos === 5) {
      await alterna.goto("/login");
      await entrar(alterna, "Sonido", "345678");
      await expect(alterna.getByRole("heading", { name: "Mis tareas" })).toBeVisible();
    }
    // Simula el vencimiento sin esperar una hora en la prueba.
    sqlite.prepare("UPDATE LimitePin SET bloqueadoHasta = 1 WHERE clave = ?").run(clavePareja);
  }
  await entrar(bloqueada, "Sonido", "345678");
  await expect(bloqueada.getByRole("heading", { name: "Mis tareas" })).toBeVisible();
  assert.equal((await bloqueada.request.get("/cotizaciones/1/pdf")).status(), 403);
  await bloqueada.goto("/catalogo");
  await expect(bloqueada.getByRole("heading", { name: "Mis tareas" })).toBeVisible();

  const ipSaturada = "192.0.2.30";
  const intentosIp = await (await nuevoContexto(origen, ipSaturada)).newPage();
  await intentosIp.goto("/login");
  for (let i = 0; i < 20; i++) await entrar(intentosIp, "Inexistente " + i, "000000");
  comprobarBloqueo("ip:" + hash(ipSaturada), 5);
  await entrar(intentosIp, "Tía", "123456");
  await expect(errorPin(intentosIp)).toBeVisible();

  const sinIp = await (await nuevoContexto(origen)).newPage();
  const invalida = await (await nuevoContexto(origen, "no es una IP")).newPage();
  await sinIp.goto("/login");
  await invalida.goto("/login");
  const ipAntes = sqlite.prepare("SELECT COUNT(*) AS total FROM LimitePin WHERE clave LIKE 'ip:%' OR clave LIKE 'pareja:%'").get().total;
  for (let i = 0; i < 30; i++) await entrar(i % 2 ? invalida : sinIp, "Operadora", "000000");
  comprobarBloqueo("cuenta:" + hash("operadora"), 5);
  assert.equal(sqlite.prepare("SELECT COUNT(*) AS total FROM LimitePin WHERE clave LIKE 'ip:%' OR clave LIKE 'pareja:%'").get().total, ipAntes);
  await entrar(sinIp, "Operadora", "74152869");
  await expect(errorPin(sinIp)).toBeVisible();
  // El tope por cuenta, a diferencia del límite por pareja, se aplica desde otra IP.
  const otraCuenta = await (await nuevoContexto(origen, "192.0.2.40")).newPage();
  await otraCuenta.goto("/login");
  await entrar(otraCuenta, "Operadora", "74152869");
  await expect(errorPin(otraCuenta)).toBeVisible();

  const persona = await (await nuevoContexto(origen, "192.0.2.50")).newPage();
  const otraSesion = await (await nuevoContexto(origen, "192.0.2.51")).newPage();
  for (const sesion of [persona, otraSesion]) {
    await sesion.goto("/login");
    await entrar(sesion, "Nueva", "527486");
    await expect(sesion.getByRole("heading", { name: "Cambiar PIN" })).toBeVisible();
  }
  await persona.goto("/cotizaciones/nueva");
  await expect(persona).toHaveURL(/\/cambiar-pin$/);
  assert.equal((await persona.request.get("/cotizaciones/1/pdf")).status(), 403);
  for (let i = 0; i < 5; i++) {
    await enviarCambio(persona, "000000", "850429");
    await expect(errorPin(persona)).toBeVisible();
  }
  const claveCambio = "pareja:" + hash("nueva") + ":" + hash("192.0.2.50");
  comprobarBloqueo(claveCambio, 5);
  await enviarCambio(persona, "527486", "850429");
  await expect(errorPin(persona)).toBeVisible();
  sqlite.prepare("UPDATE LimitePin SET bloqueadoHasta = 1 WHERE clave = ?").run(claveCambio);
  await enviarCambio(persona, "527486", "525252");
  await expect(persona.getByRole("alert").filter({ hasText: "patrones repetidos" })).toBeVisible();
  await enviarCambio(persona, "527486", "850429");
  await expect(persona.getByRole("heading", { name: "Nueva cotización" })).toBeVisible();
  await otraSesion.goto("/");
  await expect(otraSesion.getByRole("heading", { name: "Inicia sesión" })).toBeVisible();

  await persona.goto("/usuarios");
  await expect(persona.getByRole("heading", { name: "Nueva cotización" })).toBeVisible();
  await admin.goto("/usuarios");
  const ficha = admin.getByRole("listitem").filter({ has: admin.getByRole("heading", { name: "Nueva" }) });
  await ficha.getByText("Restablecer PIN", { exact: true }).click();
  await ficha.getByLabel("PIN temporal").fill("654321");
  await ficha.getByRole("button", { name: "Guardar PIN temporal" }).click();
  await expect(ficha.getByRole("status")).toContainText("secuencias");
  await ficha.getByLabel("PIN temporal").fill("953416");
  await ficha.getByRole("button", { name: "Guardar PIN temporal" }).click();
  await expect(ficha.getByRole("status")).toContainText("PIN temporal guardado");
  await persona.goto("/");
  await expect(persona.getByRole("heading", { name: "Inicia sesión" })).toBeVisible();
  await entrar(persona, "Nueva", "850429");
  await expect(errorPin(persona)).toBeVisible();
  await entrar(persona, "Nueva", "953416");
  await expect(persona.getByRole("heading", { name: "Cambiar PIN" })).toBeVisible();
  await enviarCambio(persona, "953416", "716305");
  await expect(persona.getByRole("heading", { name: "Nueva cotización" })).toBeVisible();

  execFileSync(node, ["scripts/respaldo.mjs", base, copiaRuta], { stdio: "inherit" });
  const restaurada = new DatabaseSync(copiaRuta, { readOnly: true });
  assert.equal(restaurada.prepare("SELECT versionAceptadaId FROM Cotizacion").get().versionAceptadaId, 2);
  assert.equal(restaurada.prepare("SELECT COUNT(*) AS total FROM Version").get().total, 2);
  restaurada.close();
  await mkdir(conjuntoRuta);
  await writeFile(resolve(conjuntoRuta, "copia.sqlite"), await readFile(copiaRuta));
  execFileSync(node, ["scripts/archivos-respaldo.mjs", conjuntoRuta, env.FIESTAS_PDF_DIR], { env, stdio: "inherit" });
  execFileSync(node, ["scripts/archivos-respaldo.mjs", conjuntoRuta], { stdio: "inherit" });
  console.log("Prueba en Chromium completada: cotizaciones, accesos, PDF certificado, privacidad y restauración.");
} finally {
  await navegador?.close();
  if (servidor?.exitCode === null) {
    servidor.kill();
    await once(servidor, "exit");
  }
  sqlite?.close();
  await Promise.all([base, base + "-wal", base + "-shm", base + "-journal", pdfRuta, copiaRuta, baseAnterior, conjuntoRuta, env.FIESTAS_PDF_DIR, env.FIESTAS_IMAGENES_PDF, env.FIESTAS_CONFIG_PDF].map((ruta) => rm(ruta, { force: true, recursive: true })));
}
