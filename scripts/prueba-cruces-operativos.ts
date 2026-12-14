import assert from "node:assert/strict";
import { db } from "../lib/db";
import { aceptarCotizacionPublica, responderCotizacionPublica } from "../lib/cotizacion-publica";
import { cancelarEventoOperativo, intervaloOperativo, leerPlanAceptacion, detectarCrucesOperativos,
  resolverCruceOperativo, revisarCrucesEvento } from "../lib/avisos-fiesta";

import { prepararRecordatoriosFinancieros } from "../lib/recordatorios-finanzas";

async function probar() {
  assert.equal(process.env.FIESTAS_MODO,"equipo");
  assert.notEqual(process.env.FIESTAS_INTEGRACIONES,"real");
  assert.match(process.env.DATABASE_URL??"",/^file:.*prueba-cruces-operativos/);
  const crearUsuario=(nombre:string,rol:"TIA"|"RESPONSABLE")=>db.usuario.create({
    data:{nombre,login:nombre+"-prueba",pinHash:"solo-piloto",rol}
  });
  const tia=await crearUsuario("Tía","TIA"), son=await crearUsuario("Sonido","RESPONSABLE"),
    flo=await crearUsuario("Flores","RESPONSABLE");
  const equipo=await db.servicio.create({data:{nombre:"Cabina",categoria:"Sonido",unidad:"servicio",equipo:"Cabina #1",
    incluye:"Incluye cables",personas:1,responsableId:son.id,precioBase:100000,costoUnidad:40000}});
  const origen="http://localhost:3000";
  async function cotizar(n:number,responsableId:number,fechaEvento:string,desmontajeEvento:string|null,trasladoAntesMin=0,trasladoDespuesMin=0,servicioId?:number) {
    const c=await db.cotizacion.create({data:{creadorId:tia.id}});
    const codigo=n.toString(16).padStart(32,"0");
    const v=await db.version.create({data:{cotizacionId:c.id,numero:1,cliente:"Cliente de prueba",
      telefono:"+573001234567",lugar:"Café de prueba",descuento:0,anticipo:50000,
      vigencia:"2099-12-31",fechaEvento,desmontajeEvento,trasladoAntesMin,trasladoDespuesMin,
      emitida:new Date(),codigoCliente:codigo,codigoPDF:(n+100).toString(16).padStart(32,"0"),
      sha256PDF:"a".repeat(64),sha256PDFPublico:"b".repeat(64),
      lineas:{create:{orden:0,descripcion:"Un servicio",incluye:"Materiales",unidad:"servicio",cantidad:1,
        precioCobrado:100000,fueraDeRango:false,responsableId,servicioId}},
    }});
    return {c,v,codigo};
  }
  const aceptar=(codigo:string)=>aceptarCotizacionPublica(new Request(origen+"/c/"+codigo,{method:"POST",
    body:"decision=aceptar",headers:{origin:origen,"content-type":"application/x-www-form-urlencoded"}}),codigo);
  const a=await cotizar(1,son.id,"2099-12-10T22:00","2099-12-11T02:00",0,30,equipo.id);
  const b=await cotizar(2,son.id,"2099-12-11T02:40","2099-12-11T04:00",20,0,equipo.id);
  assert.equal((await aceptar(a.codigo)).status,303);
  assert.equal((await aceptar(b.codigo)).status,303);
  assert.equal((await aceptar(b.codigo)).status,303);
  const eb=await db.eventoOperativo.findUniqueOrThrow({where:{cotizacionId:b.c.id}});
  assert(eb.requiereRevision);
  assert.equal(await db.aceptacionCotizacion.count({where:{cotizacionId:b.c.id}}),1);
  assert.equal(await db.avisoFiesta.count({where:{cotizacionId:b.c.id,tipo:"orden"}}),0);
  const calendario=await db.avisoFiesta.findFirstOrThrow({where:{cotizacionId:b.c.id,tipo:"calendario"}});
  assert.equal(JSON.parse(calendario.contenido).tentativa,true);
  assert.equal(intervaloOperativo(JSON.parse(eb.plan)).inicio.toISOString(),"2099-12-11T07:20:00.000Z");
  assert(JSON.parse(eb.crucesJson).some((x:{tipo:string;desde:string})=>x.tipo==="equipo" && x.desde==="2099-12-11T02:20"));
  const html=await responderCotizacionPublica(new Request(origen+"/c/"+b.codigo),b.codigo,true);
  assert.match(await html.text(),/fecha por confirmar/);
  const resultado=await db.$transaction(tx=>resolverCruceOperativo(tx,{
    cotizacionId:b.c.id,versionId:b.v.id,usuarioId:son.id,motivo:"Se debe revisar el equipo."}));
  assert.match(resultado,/permiso/);
  const resuelto=await db.$transaction(tx=>resolverCruceOperativo(tx,{
    cotizacionId:b.c.id,versionId:b.v.id,usuarioId:tia.id,motivo:"Asignamos un equipo independiente."}));
  assert.equal(resuelto,"");
  assert.equal(await db.avisoFiesta.count({where:{cotizacionId:b.c.id,tipo:"orden",estado:"pendiente"}}),1);
  assert.equal((await db.resolucionCruce.findFirstOrThrow({where:{cotizacionId:b.c.id}})).usuarioId,tia.id);

  const c=await cotizar(3,flo.id,"2099-12-20T16:00","2099-12-20T18:00");
  const d=await cotizar(4,son.id,"2099-12-20T17:30","2099-12-20T20:00");
  const turno=(id:number)=>db.turnoFiesta.create({data:{cotizacionId:id,persona:"Camila Vélez",personaClave:"camila velez",
    servicioClave:"prueba",servicio:"Prueba",inicio:"2099-12-20T17:45",fin:"2099-12-20T18:00",creadoPorId:tia.id}});
  await turno(c.c.id); await turno(d.c.id);
  await aceptar(c.codigo); await aceptar(d.codigo);
  assert((await db.eventoOperativo.findUniqueOrThrow({where:{cotizacionId:d.c.id}})).requiereRevision);
  await db.$transaction(async tx=>{
    const dPlan=await leerPlanAceptacion(tx,d.v.id);
    assert(dPlan.plan);
    const cruces=await detectarCrucesOperativos(tx,d.c.id,dPlan.plan);
    assert(cruces.some(x=>x.tipo==="personal" && x.recurso==="Camila Vélez"));
    await cancelarEventoOperativo(tx,c.c.id,c.v.id);
    const nuevos=await revisarCrucesEvento(tx,d.c.id);
    assert.deepEqual(nuevos,[]);
  });
  assert(!(await db.eventoOperativo.findUniqueOrThrow({where:{cotizacionId:d.c.id}})).requiereRevision);
  assert.equal(await db.avisoFiesta.count({where:{cotizacionId:d.c.id,tipo:"orden",estado:"pendiente"}}),1);
  assert.equal((await db.resolucionCruce.findFirstOrThrow({where:{cotizacionId:d.c.id}})).usuarioId,null);
  // Caso con fin no informado: se reserva la estimación, no se inventa una hora confirmada.
  process.env.FIESTAS_DURACION_PROVISIONAL_MIN="360";
  const p=await cotizar(5,son.id,"2099-12-29T22:00",null,0,30,equipo.id);
  assert.equal((await aceptar(p.codigo)).status,303);
  const pe=await db.eventoOperativo.findUniqueOrThrow({where:{cotizacionId:p.c.id}});
  assert.equal(JSON.parse(pe.plan).duracionProvisionalMin,360);
  assert.equal(pe.finOperativo?.toISOString(),"2099-12-30T09:30:00.000Z");
  assert.equal(JSON.parse((await db.avisoFiesta.findFirstOrThrow({where:{cotizacionId:p.c.id,tipo:"calendario"}})).contenido).duracionProvisionalMin,360);
  const pOrden=JSON.parse((await db.avisoFiesta.findFirstOrThrow({where:{cotizacionId:p.c.id,tipo:"orden"}})).contenido);
  assert.match(pOrden.horarios,/franja provisional/);
  process.env.FIESTAS_DURACION_PROVISIONAL_MIN="420";
  const otro=await cotizar(6,son.id,"2099-12-30T02:00",null,0,0,equipo.id);
  await aceptar(otro.codigo);
  const oe=await db.eventoOperativo.findUniqueOrThrow({where:{cotizacionId:otro.c.id}});
  assert.equal(JSON.parse(oe.plan).duracionProvisionalMin,420);
  assert(oe.requiereRevision);
  process.env.FIESTAS_WHATSAPP_COORDINADORA="+573001234500";
  process.env.FIESTAS_URL_PUBLICA=origen;
  await prepararRecordatoriosFinancieros(new Date("2099-12-29T13:05:00Z"));
  const res=await db.avisoFiesta.findFirstOrThrow({where:{cotizacionId:p.c.id,tipo:"privado"}});
  assert.match(JSON.parse(res.contenido).detalle,/Franja provisional: confirma el fin del desmontaje/);
  console.log("Cruces por montaje, traslado, responsable, equipo y personal, retención, auditoría y liberación verificados.");
}

probar().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>db.$disconnect());
