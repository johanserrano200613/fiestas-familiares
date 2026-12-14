import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

async function comprobar() {
  const dir = mkdtempSync(join(tmpdir(), "fiestas-privacidad-"));
  process.env.DATABASE_URL = "file:" + join(dir, "local.sqlite");
  process.env.FIESTAS_MODO = "equipo";
  process.env.FIESTAS_FLUJO_EVENTOS = "1";
  process.env.FIESTAS_MARGEN = "20";
  try {
    execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {stdio:"pipe"});
    const { db } = await import("../lib/db");
    try {
      const { leerCotizacion, serviciosParaCotizar, versionParaCotizar, incluirVersion } = await import("../lib/cotizacion");
      const { leerPresupuesto, etiquetaPresupuesto } = await import("../lib/presupuesto");
      const servicio = await db.servicio.create({data:{
        nombre:"Jarrón",categoria:"Accesorios",incluye:"Un jarrón",unidad:"unidad",
        precioBase:26000,costoUnidad:75321,personas:0,
      }});
      const visibles = await serviciosParaCotizar(false);
      assert.equal(visibles[0].precioBase,26000);
      for (const privado of ["costoUnidad","personas","horas","tarifa","responsableId"]) {
        assert.equal(Object.hasOwn(visibles[0],privado),false);
      }
      const adminServicio = await serviciosParaCotizar(true);
      assert.equal("costoUnidad" in adminServicio[0] && adminServicio[0].costoUnidad,75321);
      const catalogo = {servicioId:servicio.id, precioBase:"26000", precioCobrado:"25000",cantidad:"1",minimo:null,maximo:null, incluye:"Un jarrón"};
      const libre = {servicioId:null, precioCobrado:"9000",cantidad:"1",descripcion:"Detalle",unidad:"unidad",incluye:"Detalle invitado"};
      const form = (lineas: unknown[], costeo: string) => {
        const f = new FormData();
        for (const [k,v] of Object.entries({
          cliente:"Cliente ejemplo",telefono:"3001234567", fechaEvento:"2098-01-05T15:00",lugar:"Salón",
          vigencia:"2098-01-01",descuento:"0",anticipo:"0",operacion:"emitir",
          trasladoAntesMin:"30", trasladoDespuesMin:"20", lineas:JSON.stringify(lineas),costeo,
        })) f.set(k,v);
        return f;
      };
      const inyectado = JSON.stringify({ediciones:[{unidad:"0",personas:"0",responsable:"666"}],extras:{otros:"999999"}});
      const resultado = await leerCotizacion(form([catalogo],inyectado),null,false);
      let plan = leerPresupuesto("presupuestoInterno" in resultado.cabecera ? resultado.cabecera.presupuestoInterno : null);
      assert.ok(plan);
      assert.equal(plan.costo,75321);
      assert.equal(plan.extras.otros,"0");
      assert.equal(resultado.lineas[0].responsableId,null);
      assert.equal(etiquetaPresupuesto(plan),"Bajo margen");
      const incompleto = await leerCotizacion(form([libre],"json inválido"),null,false);
      plan = leerPresupuesto("presupuestoInterno" in incompleto.cabecera ? incompleto.cabecera.presupuestoInterno : null);
      assert.ok(plan);
      assert.equal(etiquetaPresupuesto(plan),"Costos incompletos");

      const normal = await leerCotizacion(form([catalogo],JSON.stringify({ediciones:[{unidad:"45678",personas:"0"}],extras:{otros:"1234"}})),null,true);
      const actor = await db.usuario.create({data:{nombre:"Administración", login:"admin-test",pinHash:"no-auth",rol:"ADMIN"}});
      const registro = await db.cotizacion.create({data:{creadorId:actor.id,versiones:{create:{...normal.cabecera,numero:1,lineas:{create:normal.lineas}}}},include:{versiones:true}});
      const anterior = await db.version.findUniqueOrThrow({where:{id:registro.versiones[0].id},include:incluirVersion});
      assert.equal(Object.hasOwn(versionParaCotizar(anterior,false),"presupuestoInterno"),false);
      assert.ok(versionParaCotizar(anterior,true).presupuestoInterno?.includes("45678"));
      assert.equal(versionParaCotizar(anterior,false).trasladoAntesMin,30);
      await db.servicio.update({where:{id:servicio.id},data:{costoUnidad:98765}});
      const guardada={...catalogo,id:anterior.lineas[0].id};
      const actualizado=await leerCotizacion(form([catalogo,guardada],inyectado),anterior,false);
      plan=leerPresupuesto("presupuestoInterno" in actualizado.cabecera ? actualizado.cabecera.presupuestoInterno : null);
      assert.deepEqual(plan?.ediciones.map(e=>e.unidad),["98765","45678"]);
      assert.equal(plan?.extras.otros,"1234");
      await assert.rejects(() => leerCotizacion(form([guardada,guardada],""),anterior,false),/línea guardada cambió/);
      const malTraslado=form([catalogo],"");
      malTraslado.set("trasladoAntesMin","721");
      await assert.rejects(() => leerCotizacion(malTraslado,null,false),/traslado de ida/);
      console.log("Privacidad verificada: datos públicos, costo autorizado, presupuesto guardado, emisión y traslado.");
    } finally {
      await db.$disconnect();
    }
  } finally {
    rmSync(dir,{recursive:true,force:true});
  }
}
comprobar().catch(error=>{console.error(error);process.exitCode=1});
