import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes, createHash } from "node:crypto";
import { setTimeout as esperar } from "node:timers/promises";
import { evaluar, ventaObjetivo } from "../lib/costos";
import { coordinar, responderTarea } from "../lib/reservas";

async function prueba() {
  const dir = mkdtempSync(join(tmpdir(),"negocio-"));
  process.env.DATABASE_URL = "file:"+dir+"/datos.sqlite";
  writeFileSync(dir+"/datos.sqlite","");
  process.env.FIESTAS_PDF_DIR = dir+"/pdfs";
  process.env.FIESTAS_CONFIG_PDF = dir+"/config.json";
  process.env.FIESTAS_IMAGENES_PDF = dir+"/imagenes.json";
  process.env.FIESTAS_URL_PUBLICA = "http://127.0.0.1:38291";
  execFileSync(process.execPath,["node_modules/prisma/build/index.js","migrate","deploy"]);
  const { db } = await import("../lib/db");
  const { certificarPDF } = await import("../lib/certificacion-pdf");
  try {
    const admin = await db.usuario.create({data:{nombre:"Jefa",login:"a",rol:"ADMIN",pinHash:"x"}});
    const operario = await db.usuario.create({data:{nombre:"Luces",login:"b",rol:"RESPONSABLE",pinHash:"x"}});
    const s = await db.servicio.create({data:{nombre:"Luces LED",categoria:"Luces",unidad:"m",incluye:"Montaje",costoUnidad:2000,personas:1,horas:3,tarifa:10000,equipo:"kit",responsableId:operario.id}});
    assert.equal(ventaObjetivo(80000,20),100000);
    const fila = {servicioId:s.id,cantidad:2};
    assert.equal(evaluar([fila,fila],[s],37000).utilidad,-1000);
    assert.ok(evaluar([{...fila,servicioId:null}],[s],50000).faltan);
    async function emitir() {
      const v = await db.version.create({data:{
        cotizacion:{create:{creadorId:admin.id}},emitida:new Date(),numero:1,cliente:"Privado",telefono:"+573001234567",fechaEvento:"2099-01-01T11:00",lugar:"Casa privada",vigencia:"2099-01-01",anticipo:10000,descuento:0,
        lineas:{create:[1,2].map(orden=>({...fila,orden,unidad:"m",precioCobrado:20000,descripcion:s.nombre,incluye:s.incluye,fueraDeRango:false}))}
      },include:{lineas:true}});
      await db.cotizacion.update({where:{id:v.cotizacionId},data:{versionAceptadaId:v.id}});
      return v;
    }
    const v = await emitir(), otro = await emitir();
    const form = new FormData();
    const enviar = (id:number,accion:string)=>{
      form.set("accion",accion);
      return db.$transaction(tx=>coordinar(tx,id,admin,form));
    };
    assert.equal(await enviar(v.id,"solicitar"),"");
    assert.equal(await enviar(v.id,"solicitar"),"");
    assert.equal(await db.tarea.count(),1);
    const tarea = await db.tarea.findFirstOrThrow();
    await db.$transaction(tx=>responderTarea(tx,tarea.id,admin.id,"Aceptada"));
    assert.match(await enviar(v.id,"cerrar"),/aceptaciones/);
    await db.$transaction(tx=>responderTarea(tx,tarea.id,operario.id,"Aceptada"));
    assert.match(await enviar(v.id,"cerrar"),/anticipo/);
    form.set("monto","10000"); form.set("metodo","Efectivo");
    assert.equal(await enviar(v.id,"cerrar"),"");
    assert.match(await enviar(otro.id,"solicitar"),/reservado/);
    await db.version.update({where:{id:otro.id},data:{fechaEvento:"2099-01-02T11:00"}});
    assert.equal(await enviar(otro.id,"solicitar"),"");
    const pendiente = await db.tarea.findFirstOrThrow({where:{versionId:otro.id}});
    await db.$transaction(tx=>responderTarea(tx,pendiente.id,operario.id,"Rechazada"));
    await db.$transaction(tx=>responderTarea(tx,pendiente.id,operario.id,"Aceptada"));
    assert.match(await enviar(otro.id,"cerrar"),/aceptaciones/);
    assert.equal(await enviar(otro.id,"cancelar"),"");
    await db.servicio.update({where:{id:s.id},data:{personas:0}});
    assert.equal(await enviar(otro.id,"solicitar"),"");
    assert.equal(await db.tarea.count({where:{versionId:otro.id}}),0);
    form.set("excepcion","si");form.delete("monto");
    form.set("accion","cerrar");
    assert.match(await db.$transaction(tx=>coordinar(tx,otro.id,{...admin,rol:"TIA"},form)),/anticipo/);
    assert.equal(await enviar(otro.id,"cerrar"),"");
    assert.equal((await db.reserva.findUniqueOrThrow({where:{versionId:otro.id}})).excepcion,admin.nombre);
    await db.servicio.update({where:{id:s.id},data:{personas:1}});
    const conflicto = await emitir();
    const certificado = await certificarPDF(v);
    await db.version.update({where:{id:v.id},data:certificado});
    const token = randomBytes(32).toString("hex");
    await db.sesion.create({data:{tokenHash:createHash("sha256").update(token).digest("hex"),usuarioId:admin.id,vence:new Date(Date.now()+300000)}});
    for(const modo of ["individual","equipo"]) {
      const puerto = modo==="individual"?38291:38292;
      const servidor = spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p",String(puerto)],{env:{...process.env,FIESTAS_MODO:modo}});
      const pedir = (ruta:string)=>fetch("http://127.0.0.1:"+puerto+ruta,{headers:{cookie:"sesion_fiestas="+token}});
      try {
        for(let i=0;i<60;i++){
          if(await pedir("/login").catch(()=>null)) break;
          await esperar(200);
        }
        const pagina = await (await pedir("/cotizaciones/nueva")).text();
        assert.equal(pagina.includes("Agenda y equipo"),modo==="equipo");
        assert.ok(pagina.includes(modo==="equipo"?"Serrano":"Happy Day"));
        assert.equal((await pedir("/agenda")).status,modo==="equipo"?200:404);
        const ruta="/c/"+certificado.codigoCliente;
        const ver = await (await pedir(ruta)).text();
        assert.ok(ver.includes("Comprobar mi PDF") && !/Privado|3001234567|Casa privada/.test(ver));
        const pdf = await (await pedir(ruta+"?pdf=1")).arrayBuffer();
        assert.equal(createHash("sha256").update(Buffer.from(pdf)).digest("hex"),certificado.sha256PDFPublico);
        if(process.env.CHROMIUM_BIN) {
          const { chromium, expect } = await import("@playwright/test");
          const navegador = await chromium.launch({executablePath:process.env.CHROMIUM_BIN,args:["--no-sandbox"]});
          try {
            const baseURL="http://127.0.0.1:"+puerto;
            const pagina = await navegador.newPage({baseURL,viewport:{width:390,height:740},hasTouch:true,isMobile:true});
            await pagina.goto(ruta);
            await pagina.locator("summary").tap();
            const archivo = pagina.locator("input");
            await archivo.setInputFiles({name:"real.pdf",mimeType:"application/pdf",buffer:Buffer.from(pdf)});
            await expect(pagina.locator("output")).toContainText("Coincide con");
            await archivo.setInputFiles({name:"otro.pdf",mimeType:"application/pdf",buffer:Buffer.from("alterado")});
            await expect(pagina.locator("output")).toContainText("No coincide");
            assert.ok(await pagina.evaluate(()=>document.documentElement.scrollWidth<=390));
            await pagina.context().addCookies([{name:"sesion_fiestas",value:token,url:baseURL}]);
            await pagina.goto("/cotizaciones/"+conflicto.id);
            const boton = pagina.getByRole("button",{name:"Confirmar cotización"});
            await expect(boton).toHaveCount(0);
            if(modo==="equipo"){
              await pagina.goto("/agenda");
              await expect(pagina.getByText(/Historial de reservas anteriores/)).toBeVisible();
            }
            assert.ok(await pagina.evaluate(()=>document.documentElement.scrollWidth<=390));
          } finally {await navegador.close();}
        }
        if(modo==="equipo"){
          await db.version.update({where:{id:v.id},data:{revocado:true}});
          assert.equal((await pedir(ruta+"?pdf=1")).status,410);
          assert.equal((await pedir("/verificar/"+certificado.codigoPDF)).status,200);
        }
      } finally {servidor.kill();}
    }
    console.log("OK: costos, asignación, permisos, anticipo, cruces, marcas, enlaces y PDF.");
  } finally {await db.$disconnect();rmSync(dir,{recursive:true,force:true});}
}
prueba().catch(e=>{console.error(e);process.exitCode=1;});
