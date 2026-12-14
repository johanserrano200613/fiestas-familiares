import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";

async function main() {
  const dir=mkdtempSync(join(tmpdir(),"fiestas-e2e-"));
  const origen="http://127.0.0.1:38327";
  Object.assign(process.env,{
    DATABASE_URL:"file:"+dir+"/fiestas.sqlite", FIESTAS_MODO:"equipo",
    FIESTAS_INTEGRACIONES:"simular", FIESTAS_URL_PUBLICA:origen, NEXT_TELEMETRY_DISABLED:"1",
    FIESTAS_PDF_DIR:dir+"/pdfs", FIESTAS_CONFIG_PDF:dir+"/pdf.json", FIESTAS_IMAGENES_PDF:dir+"/img.json",
  });
  writeFileSync(dir+"/fiestas.sqlite","");
  execFileSync(process.execPath,["node_modules/prisma/build/index.js","migrate","deploy"],{stdio:"inherit"});
  const {db}=await import("../lib/db");
  const servidor=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","38327"],
    {env:process.env,stdio:["ignore","ignore","inherit"]});
  try {
    const cuenta=(nombre:string,rol:"TIA"|"RESPONSABLE")=>db.usuario.create({data:{nombre,rol,login:nombre,pinHash:"solo-pruebas"}});
    const tia=await cuenta("Coordinadora","TIA");
    const sonido=await cuenta("Sonido","RESPONSABLE");
    const flores=await cuenta("Flores","RESPONSABLE");
    await cuenta("Globos","RESPONSABLE");
    await db.servicio.createMany({data:[
      {nombre:"Sonido de prueba",categoria:"Sonido",unidad:"servicio",incluye:"Consola y dos cabinas",costoUnidad:850000,personas:1,horas:5,tarifa:30000,precioBase:1400000,responsableId:sonido.id},
      {nombre:"Flores de prueba",categoria:"Flores",unidad:"arreglo",incluye:"Ramo de prueba",costoUnidad:800000,personas:0,precioBase:1000000,responsableId:flores.id},
    ]});
    const token=randomBytes(32).toString("hex");
    await db.sesion.create({data:{tokenHash:createHash("sha256").update(token).digest("hex"),usuarioId:tia.id,vence:new Date(Date.now()+600000)}});
    for(let i=0;i<60;i++){
      if(await fetch(origen+"/login").catch(()=>null)) break;
      await esperar(200);
    }
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:["--no-sandbox"]});
    try {
      const app=await browser.newPage({baseURL:origen,viewport:{width:390,height:740},hasTouch:true,isMobile:true});
      await app.context().addCookies([{name:"sesion_fiestas",value:token,url:origen}]);
      await app.goto("/cotizaciones/nueva");
      for(const n of ["Sonido de prueba","Flores de prueba"]) {
        await app.getByRole("button",{name:new RegExp("^"+n,"i")}).tap();
      }
      await app.getByRole("button",{name:"Siguiente",exact:true}).tap();
      await app.getByLabel("Nombre del cliente").fill("Cliente de prueba");
      await app.getByLabel("Teléfono colombiano").fill("3001234567");
      await app.getByLabel("Fecha y hora del evento").fill("2099-01-02T15:00");
      await app.getByLabel("Lugar del evento").fill("Café de prueba");
      await app.getByText("Más datos",{exact:true}).tap();
      await app.getByLabel("Válida hasta").fill("2099-01-01");
      await app.getByLabel("Montaje (si se sabe)",{exact:true}).fill("2099-01-02T13:00");
      await expect(app.getByLabel(/Fin del desmontaje/)).toHaveValue("");
      await app.getByLabel("Anticipo solicitado (COP)").fill("800000");
      await app.getByRole("button",{name:"Emitir y generar PDF"}).tap();
      await app.waitForURL(/\/cotizaciones\/\d+$/);
      const v=await db.version.findFirstOrThrow();
      assert.equal(v.costoEstimado,1_800_000);
      assert.equal(v.desmontajeEvento,null);
      const ruta="/c/"+v.codigoCliente;
      const cliente=await browser.newPage({baseURL:origen,viewport:{width:390,height:740},hasTouch:true,isMobile:true});
      await cliente.goto(ruta);
      const aceptacion=cliente.waitForResponse(r=>r.request().method()==="POST" && new URL(r.url()).pathname===ruta);
      await cliente.getByRole("button",{name:"Aceptar cotización"}).tap();
      const respuesta=await aceptacion;
      assert.equal(respuesta.status(),303,"Respuesta de aceptación: "+respuesta.status()+"; origen "+(await respuesta.request().headerValue("origin"))+"; fetch-site "+(await respuesta.request().headerValue("sec-fetch-site")));
      await expect.poll(()=>db.aceptacionCotizacion.count()).toBe(1);
      assert.equal(await db.avisoFiesta.count({where:{tipo:"orden"}}),2);
      assert.equal(await db.avisoFiesta.count({where:{tipo:"calendario",estado:"pendiente"}}),1);
      await app.reload();
      await expect(app.getByText("Franja provisional.",{exact:true})).toBeVisible();
      await expect(app.getByRole("heading",{name:"Plata de esta fiesta"})).toBeVisible();
      const ficha=app.getByRole("region",{name:"Control privado de la fiesta"});
      await ficha.getByText("Registrar cobro",{exact:true}).tap();
      const cobro=ficha.locator("form").filter({has:app.getByRole("button",{name:"Guardar abono"})});
      await cobro.getByLabel("Monto (COP)").fill("800000");
      await cobro.getByRole("button",{name:"Guardar abono"}).tap();
      await expect.poll(()=>db.movimientoFiesta.count()).toBe(1);
      assert.equal(await db.avisoFiesta.count({where:{tipo:"orden"}}),2);
      await ficha.getByText("Costos y pagos por persona",{exact:true}).tap();
      for(const [persona,monto] of [["Equipo de sonido","1000000"],["Floristería","800000"]]) {
        const costo=ficha.locator("form").filter({has:app.getByRole("button",{name:"Agregar costo acordado"})});
        await costo.getByLabel("Trabajador, proveedor o negocio").fill(persona);
        await costo.getByLabel("Concepto").fill("Encargo de prueba");
        await costo.getByLabel("Monto (COP)").fill(monto);
        await costo.getByRole("button",{name:"Agregar costo acordado"}).tap();
        await expect(costo.getByRole("status")).toHaveText("Guardado.");
        await expect(ficha.getByText(persona+" · Encargo de prueba",{exact:true})).toBeVisible();
      }
      await ficha.getByText("Registrar pago",{exact:true}).tap();
      const pago=ficha.locator("form").filter({has:app.getByRole("button",{name:"Guardar pago"})});
      const gastos=await db.cargoFiesta.findMany({orderBy:{id:"asc"}});
      for(const [i,monto] of [[0,"125000"],[1,"175000"]] as const) {
        await pago.getByLabel("A quién y por qué").selectOption(String(gastos[i].id));
        await pago.getByLabel("Monto (COP)").fill(monto);
        await pago.getByRole("button",{name:"Guardar pago"}).tap();
        await expect.poll(()=>db.movimientoFiesta.count({where:{tipo:"pago"}})).toBe(i+1);
      }
      const texto=await ficha.innerText();
      for(const importe of ["1.600.000","1.500.000","800.000"]) assert.ok(texto.includes(importe),importe+" falta en la ficha");
      assert.ok((await cliente.locator("body").innerText()).includes("Aceptada"));
      assert.ok(!(await cliente.locator("body").innerText()).includes("Plata de esta fiesta"));
      assert.ok(!texto.includes("Ganancia prevista"),"TIA no debe ver la ganancia");
      assert.ok(texto.includes("500.000"),"Debe ver la caja");
      await expect(app.getByText("Falta personal",{exact:true})).toBeVisible();
      await app.getByText("Registrar respuesta por teléfono o WhatsApp",{exact:true}).tap();
      await app.locator('select[name="responsable"]').selectOption(String(sonido.id));
      await app.locator('select[name="respuesta"]').selectOption("Rechazada");
      await app.locator('select[name="canal"]').selectOption("Llamada");
      await app.getByRole("button",{name:"Guardar respuesta"}).tap();
      await expect.poll(()=>db.decisionFiesta.count({where:{tipo:"respuesta",autorId:tia.id}})).toBe(1);
      await app.getByText("Cancelar este evento",{exact:true}).tap();
      await app.getByLabel("Confirmo la cancelación").check();
      await app.getByRole("button",{name:"Cancelar evento",exact:true}).tap();
      await expect(app.getByText("Devolución por decidir",{exact:true})).toBeVisible();
      await app.locator('select[name="resolucion"]').selectOption("devuelto");
      await app.getByLabel("Monto ya devuelto (si aplica)").fill("500000");
      await app.getByLabel(/Confirmo que, si hubo devolución/).check();
      await app.getByLabel("Motivo o referencia").fill("Comprobante de prueba; se retiene el resto");
      const guardarDecision=app.getByRole("button",{name:"Guardar decisión"});
      const campos=await guardarDecision.evaluate((b: HTMLButtonElement)=>Array.from(new FormData(b.form!).entries()));
      assert.equal(new Map(campos).get("motivo"),"Comprobante de prueba; se retiene el resto",JSON.stringify(campos));
      const confirmacion=app.waitForResponse(r=>r.request().method()==="POST" && new URL(r.url()).pathname==="/cotizaciones/"+v.id);
      await guardarDecision.tap();
      await confirmacion;
      await expect.poll(()=>db.decisionFiesta.count({where:{tipo:"devolucion",monto:500000}})).toBe(1);
      await expect(app.getByText("Cancelada",{exact:true})).toBeVisible();
      assert.equal(await db.decisionFiesta.count({where:{tipo:"respuesta",respuesta:"Rechazada"}}),1);
      assert.equal(await db.movimientoFiesta.count(),3,"No debe inventar pagos ni cobros.");
      console.log("Flujo web: cotizar, aceptar, agendar, asignar destinatarios, abonar y pagar en móvil.");
    } finally {await browser.close();}
  } finally {
    servidor.kill();
    await db.$disconnect();
    rmSync(dir,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
