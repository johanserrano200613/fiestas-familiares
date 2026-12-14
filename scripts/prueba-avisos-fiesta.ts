import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { db } from "../lib/db";
import { aceptarCotizacionPublica } from "../lib/cotizacion-publica";
import { cancelarEventoOperativo, programarActualizacionAgenda } from "../lib/avisos-fiesta";

async function paso() {
  assert.equal(process.env.FIESTAS_MODO,"equipo");
  assert.equal(process.env.FIESTAS_FLUJO_EVENTOS,"1");
  assert.notEqual(process.env.FIESTAS_INTEGRACIONES,"real");
  assert.match(process.env.DATABASE_URL??"",/^file:.*prueba-avisos-fiesta/);
  const cuenta=(nombre:string,rol:"TIA"|"RESPONSABLE")=>db.usuario.create({
    data:{nombre,login:nombre+"-prueba",pinHash:"prueba-local",rol}
  });
  const t=await cuenta("Tía","TIA"), s=await cuenta("Sonido","RESPONSABLE"), f=await cuenta("Flores","RESPONSABLE");
  await cuenta("Globos","RESPONSABLE");
  const c=await db.cotizacion.create({data:{creadorId:t.id}});
  const numero=()=>"a".repeat(32);
  const version=await db.version.create({data:{
    cotizacionId:c.id,numero:1,cliente:"Cliente ficticio",telefono:"+573001234567",lugar:"Café de prueba",
    descuento:0,anticipo:250000,vigencia:"2099-12-31",fechaEvento:"2099-12-26T15:00",montajeEvento:"2099-12-26T13:00",
    desmontajeEvento:"2099-12-27T02:00",emitida:new Date(),codigoCliente:numero(),codigoPDF:"b".repeat(32),
    sha256PDF:"a".repeat(64),sha256PDFPublico:"a".repeat(64),
    lineas:{create:[
      {orden:0,descripcion:"Sonido",incluye:"Consola",unidad:"servicio",cantidad:1,precioCobrado:300000,fueraDeRango:false,responsableId:s.id},
      {orden:1,descripcion:"Flores",incluye:"Ramo",unidad:"servicio",cantidad:1,precioCobrado:250000,fueraDeRango:false,responsableId:f.id},
    ]}
  }});
  const origen=process.env.FIESTAS_URL_PUBLICA??"http://localhost:3000";
  const envio=(origin=origen)=>aceptarCotizacionPublica(new Request(origen+"/c/"+numero(),{
    method:"POST",body:"decision=aceptar",headers:{origin,"content-type":"application/x-www-form-urlencoded"}
  }),numero());
  assert.equal((await envio("https://ajeno.example")).status,403);
  assert.equal((await envio()).status,303);
  assert.equal((await envio()).status,303);
  assert.equal(await db.aceptacionCotizacion.count({where:{cotizacionId:c.id}}),1);
  assert.equal(await db.avisoFiesta.count({where:{cotizacionId:c.id,tipo:"orden"}}),2);
  const agenda=await db.avisoFiesta.findFirstOrThrow({where:{cotizacionId:c.id,tipo:"calendario"}});
  assert.equal(JSON.parse(agenda.contenido).desmontajeEvento,"2099-12-27T02:00");
  assert.equal(JSON.parse(agenda.contenido).anticipoPendiente,true);
  await db.$transaction(tx=>programarActualizacionAgenda(tx,version.id,{anticipoPendiente:false}));
  assert.equal(await db.avisoFiesta.count({where:{cotizacionId:c.id,tipo:"orden"}}),2);
  assert.equal(await db.avisoFiesta.count({where:{cotizacionId:c.id,tipo:"calendario",estado:"pendiente"}}),1);
  const worker=()=>spawnSync(process.execPath,["--import","tsx","scripts/procesar-avisos.ts"],{
    encoding:"utf8",env:{...process.env,FIESTAS_INTEGRACIONES:"simular"}
  });
  assert.equal(worker().status,0);
  assert.equal(await db.avisoFiesta.count({where:{cotizacionId:c.id,estado:"simulado"}}),3);
  await db.$transaction(tx=>cancelarEventoOperativo(tx,c.id,version.id));
  assert.equal(await db.avisoFiesta.count({where:{cotizacionId:c.id,estado:"pendiente"}}),3);
  // Verifica un fallo de Meta sin ningún acceso a red. La ejecución del adaptador
  // usa fetch reemplazado desde antes de cargar el trabajador y una llave efímera.
  const temporal=await mkdtemp(join(tmpdir(),"fiestas-avisos-stub-"));
  try {
    const archivo=join(temporal,"google.json");
    const {privateKey}=generateKeyPairSync("rsa",{modulusLength:2048});
    await writeFile(archivo,JSON.stringify({
      client_email:"cuenta-falsa@example.test",
      private_key:privateKey.export({type:"pkcs8",format:"pem"})
    }),{mode:0o600});
    const stub="data:text/javascript,"+encodeURIComponent(`
      globalThis.fetch=async (entrada,config)=>{
        const url=new URL(String(entrada));
        if(url.origin==="https://oauth2.googleapis.com")
          return Response.json({access_token:"falso",expires_in:3600});
        if(url.origin==="https://www.googleapis.com" && config.method==="DELETE")
          return new Response(null,{status:204});
        if(url.origin==="https://graph.facebook.com" && config.method==="POST")
          return new Response(null,{status:503});
        throw Error("La prueba nunca usa la red");
      };
    `);
    const falso=()=>spawnSync(process.execPath,["--import",stub,"--import","tsx","scripts/procesar-avisos.ts"],{
      encoding:"utf8",env:{
        ...process.env,FIESTAS_INTEGRACIONES:"real",FIESTAS_GOOGLE_CREDENCIALES:archivo,
        FIESTAS_GOOGLE_CALENDAR_ID:"calendario-de-prueba",FIESTAS_INSTANCIA_ID:"prueba",
        FIESTAS_META_VERSION:"v1.0",FIESTAS_META_PHONE_ID:"1",FIESTAS_META_TOKEN:"falso",
        FIESTAS_WHATSAPP_RESPONSABLES:JSON.stringify({[s.id]:"+573001234568",[f.id]:"+573001234569"}),
        FIESTAS_META_PLANTILLA_ORDEN:"orden_prueba",
      }
    });
    const ejecucion=falso();
    assert.equal(ejecucion.status,0,ejecucion.stderr);
    assert.equal(await db.avisoFiesta.count({where:{cotizacionId:c.id,tipo:"calendario",estado:"aplicado"}}),1);
    assert.equal(await db.avisoFiesta.count({where:{cotizacionId:c.id,tipo:"orden",estado:"incierto"}}),2);
    assert.equal(falso().status,0);
    assert.equal(await db.avisoFiesta.count({where:{cotizacionId:c.id,tipo:"orden",estado:"incierto"}}),2);
  } finally { await rm(temporal,{recursive:true,force:true}); }
  // Reutiliza únicamente este fixture local para aislar el recorrido del worker.
  await db.avisoFiesta.updateMany({where:{cotizacionId:c.id,tipo:"orden",estado:"incierto"},data:{estado:"pendiente"}});
  const piloto=await mkdtemp(join(tmpdir(),"fiestas-baileys-prueba-"));
  try {
    const sesion=join(piloto,"sesion.sqlite");
    const env={...process.env,FIESTAS_INTEGRACIONES:"real",FIESTAS_WHATSAPP_TRANSPORTE:"baileys",
      FIESTAS_CALENDAR_SIMULAR:"1",FIESTAS_BAILEYS_NUMERO:"+573001234570",
      FIESTAS_BAILEYS_SESION:sesion,
      FIESTAS_WHATSAPP_RESPONSABLES:JSON.stringify({[s.id]:"+573001234568",[f.id]:"+573001234569"})};
    const ejecutar=(...preloads:string[])=>spawnSync(process.execPath,
      [...preloads.flatMap(p=>["--import",p]),"--import","tsx","scripts/procesar-avisos.ts"],
      {encoding:"utf8",env,timeout:20_000});
    assert.equal(ejecutar().status,0);
    assert.equal(await db.avisoFiesta.count({where:{cotizacionId:c.id,tipo:"orden",estado:"fallido"}}),2);
    await writeFile(sesion,"fixture-local",{mode:0o600});
    await db.avisoFiesta.updateMany({where:{cotizacionId:c.id,tipo:"orden",estado:"fallido"},data:{estado:"pendiente"}});
    const moduloFalso=`
      import {EventEmitter} from "node:events";
      export const DisconnectReason={restartRequired:515};
      export const jidDecode=id=>id && {user:id.split("@")[0],server:id.split("@")[1]};
      export const useSqliteAuthState=async()=>({
        state:{creds:{me:{id:"573001234570@s.whatsapp.net"}}}, saveCreds:async()=>{}, close:()=>{}
      });
      export const makeWASocket=()=>{
        const ev=new EventEmitter();
        return {ev, connect:async()=>{ev.emit("connection.update",{connection:"open"})},
          end:async()=>{}, sendMessage:async(jid,contenido)=>{
            if (!contenido.text.includes("Encargo cancelado")) throw Error("orden inesperada");
            if (jid==="573001234568@s.whatsapp.net") return {key:{id:"referencia-ficticia"}};
            throw Error("envío con resultado ambiguo");
          }};
      };
    `;
    const stub="data:text/javascript,"+encodeURIComponent(
      'import {registerHooks} from "node:module";const u='+JSON.stringify("data:text/javascript,"+encodeURIComponent(moduloFalso))+';'+
      'registerHooks({resolve(s,c,n){return s==="baileys"?{url:u,shortCircuit:true}:n(s,c)}});'
    );
    const simulado=ejecutar(stub);
    assert.equal(simulado.status,0,simulado.stderr);
    const exitosos=()=>db.avisoFiesta.count({where:{cotizacionId:c.id,tipo:"orden",estado:"enviado_por_baileys",referencia:"referencia-ficticia"}});
    const inciertos=()=>db.avisoFiesta.count({where:{cotizacionId:c.id,tipo:"orden",estado:"incierto"}});
    assert.equal(await exitosos(),1);
    assert.equal(await inciertos(),1);
    assert.equal(ejecutar(stub).status,0);
    assert.equal(await exitosos(),1);
    assert.equal(await inciertos(),1);
  } finally { await rm(piloto,{recursive:true,force:true}); }
  await db.version.update({where:{id:version.id},data:{revocado:true}});
  assert.equal((await envio()).status,410);
  console.log("Aceptación, doble toque, dos avisos, Calendar separado, anticipo, cancelación, Meta y Baileys verificados sin envíos.");
}
paso().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>db.$disconnect());
