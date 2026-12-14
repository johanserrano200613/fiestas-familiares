import { createHash, createSign } from "node:crypto";
import { readFile } from "node:fs/promises";
import { db } from "../lib/db";
import { conectarBaileys, EstadoBaileys } from "./baileys-avisos";
import { flujoEventos } from "../lib/negocio";
import { prepararRecordatoriosFinancieros } from "../lib/recordatorios-finanzas";
import { duracionProvisional, intervaloOperativo, type MensajeOrden, type MensajePrivado, type PlanAvisos } from "../lib/avisos-fiesta";

type ConfigAgenda = Omit<PlanAvisos,"responsables"|"equipos"> & {cancelado:boolean;tentativa?:boolean};
class ConfigError extends Error {}
class Definitivo extends Error {}
class Incierto extends Error {}

function necesario(k:string) {
  const v=process.env[k]?.trim();
  if (!v) throw new ConfigError("Falta configurar "+k+".");
  return v;
}
const sig = AbortSignal.timeout.bind(AbortSignal);
let oauth: {token:string; vence:number} | undefined;

async function tokenGoogle() {
  if (oauth && oauth.vence > Date.now()) return oauth.token;
  let cuenta: {client_email?:string; private_key?:string};
  try { cuenta=JSON.parse(await readFile(necesario("FIESTAS_GOOGLE_CREDENCIALES"),"utf8")); }
  catch { throw new ConfigError("No se pudo leer la credencial de Calendar."); }
  if (!cuenta.client_email || !cuenta.private_key) throw new ConfigError("La credencial de Calendar no está completa.");
  const url="https://oauth2.googleapis.com/token";
  const json=(a:unknown)=>Buffer.from(JSON.stringify(a)).toString("base64url");
  const ahora=Math.floor(Date.now()/1000);
  const encabezado=json({alg:"RS256",typ:"JWT"});
  const contenido=json({iss:cuenta.client_email,scope:"https://www.googleapis.com/auth/calendar.events",aud:url,iat:ahora,exp:ahora+600});
  const auth=encabezado+"."+contenido;
  let firma: string;
  try { firma=createSign("RSA-SHA256").update(auth).sign(cuenta.private_key,"base64url"); }
  catch { throw new ConfigError("Clave de Calendar inválida."); }
  const body=new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:auth+"."+firma});
  const respuesta=await fetch(url,{method:"POST",body,signal:sig(12_000)});
  if (!respuesta.ok) throw new Definitivo("Google no autorizó Calendar (HTTP "+respuesta.status+").");
  const t=await respuesta.json() as {access_token?:string; expires_in?:number};
  if (!t.access_token) throw new Definitivo("Google no devolvió el acceso a Calendar.");
  oauth={token:t.access_token,vence:Date.now()+Math.max(1,(t.expires_in??3600)-60)*1000};
  return oauth.token;
}

async function enviarCalendario(cotizacionId:number, p:ConfigAgenda) {
  const cal=necesario("FIESTAS_GOOGLE_CALENDAR_ID");
  const base=`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(cal)}/events`;
  const id=createHash("sha256").update("fiestas:" + cal + ":" + necesario("FIESTAS_INSTANCIA_ID") + ":" + cotizacionId).digest("hex");
  const {inicio,fin}=intervaloOperativo(p);
  const duracion=duracionProvisional(p);
  const dato={
    id, visibility:"private", status:p.tentativa?"tentative":"confirmed",
    summary:`Fiesta #${cotizacionId} · ${p.tentativa?"Tentativa: revisar disponibilidad":p.anticipoPendiente?"Anticipo pendiente":"Aceptada"}${duracion?" · Franja provisional":""}`,
    description:`Montaje: ${p.montajeEvento?.replace("T"," ") ?? "por definir"}\nEvento: ${p.fechaEvento.replace("T"," ")}\nDesmontaje: ${p.desmontajeEvento?.replace("T"," ") ?? `por confirmar (franja provisional: ${duracion} min desde el inicio, antes de sumar el traslado de salida)`}\nTraslados: ${p.trasladoAntesMin??0} min antes, ${p.trasladoDespuesMin??0} min después.`,
    location:p.lugar,start:{dateTime:inicio.toISOString(),timeZone:"America/Bogota"},
    end:{dateTime:fin.toISOString(),timeZone:"America/Bogota"},
  };
  const token=await tokenGoogle();
  const headers={Authorization:"Bearer "+token,"Content-Type":"application/json"};
  const evento=`${base}/${id}?sendUpdates=none`;
  if (p.cancelado) {
    const borrar=await fetch(evento,{method:"DELETE",headers,signal:sig(12_000)});
    if (!borrar.ok && borrar.status !== 404 && borrar.status !== 410) throw new Definitivo("Calendar no pudo retirar el evento (HTTP "+borrar.status+").");
    return id;
  }
  const cuerpo=JSON.stringify(dato);
  const actualizar=()=>fetch(evento,{method:"PUT",headers,body:cuerpo,signal:sig(12_000)});
  let respuesta=await actualizar();
  if (respuesta.status===404 || respuesta.status===410) {
    respuesta=await fetch(base+"?sendUpdates=none",{method:"POST",headers,body:cuerpo,signal:sig(12_000)});
    if (respuesta.status===409) respuesta=await actualizar();
  }
  if (!respuesta.ok) throw new Definitivo("Calendar rechazó la actualización (HTTP "+respuesta.status+").");
  return id;
}

function validarTelefono(n:unknown) {
  if (typeof n!=="string" || !/^\+?[1-9]\d{7,14}$/.test(n)) throw new ConfigError("Falta un número autorizado para este destinatario.");
  return n.replace(/^\+/,"");
}

let sesionPiloto: Awaited<ReturnType<typeof conectarBaileys>> | undefined;
let errorPiloto: unknown;

async function enviarWhatsApp(tipo:"orden"|"privado", p:MensajeOrden|MensajePrivado) {
  const transporte=process.env.FIESTAS_WHATSAPP_TRANSPORTE?.trim() || "meta";
  if (transporte!=="meta" && transporte!=="baileys") throw new ConfigError("Transporte de WhatsApp inválido.");
  let to:string, parametros:string[];
  if (tipo==="orden" && "usuarioId" in p) {
    let numeros: Record<string,unknown>;
    try { numeros=JSON.parse(necesario("FIESTAS_WHATSAPP_RESPONSABLES")); }
    catch { throw new ConfigError("Configura los números autorizados del equipo."); }
    to=validarTelefono(numeros?.[String(p.usuarioId)]);
    parametros=[p.estado,p.fecha,p.lugar,p.servicio,p.horarios];
  } else if (tipo==="privado" && "detalle" in p) {
    to=validarTelefono(necesario("FIESTAS_WHATSAPP_COORDINADORA"));
    const origen=new URL(necesario("FIESTAS_URL_PUBLICA"));
    const enlace=new URL(p.enlace,origen);
    if (enlace.origin!==origen.origin || !/^\/(?:cotizaciones|finanzas)\/\d+\/?$/.test(enlace.pathname) || enlace.search || enlace.hash)
      throw new ConfigError("El enlace al saldo debe apuntar a una ficha interna.");
    parametros=[p.detalle,enlace.href];
  } else throw new ConfigError("Aviso con datos inválidos.");
  if (transporte==="baileys") {
    if (errorPiloto) throw errorPiloto;
    try { sesionPiloto??=await conectarBaileys(); }
    catch (e) { errorPiloto=e; throw e; }
    // No se ponen montos contables en un mensaje del conector piloto.
    const texto=tipo==="orden"
      ? `${parametros[0]} · ${parametros[1]}\nLugar: ${parametros[2]}\nServicio: ${parametros[3]}\n${parametros[4]}`
      : `Tienes pendientes de eventos. Revísalos en tu ficha privada: ${parametros[1]}`;
    return { referencia:await sesionPiloto.enviar(to,texto), estado:"enviado_por_baileys" };
  }
  const api=necesario("FIESTAS_META_VERSION");
  const telefonoId=necesario("FIESTAS_META_PHONE_ID");
  const access=necesario("FIESTAS_META_TOKEN");
  const lengua=process.env.FIESTAS_META_IDIOMA || "es";
  if (!/^v\d+\.\d+$/.test(api) || !/^\d+$/.test(telefonoId)) throw new ConfigError("Revisa la versión API y el ID del número Meta.");
  const nombre=necesario(tipo==="orden"?"FIESTAS_META_PLANTILLA_ORDEN":"FIESTAS_META_PLANTILLA_PRIVADA");
  const payload={
    messaging_product:"whatsapp",recipient_type:"individual",to,type:"template",
    template:{name:nombre,language:{code:lengua},components:[{type:"body",parameters:parametros.map(text=>({
      type:"text",text:text.replace(/\s+/g," ").trim() || "Por definir"
    }))}]}
  };
  let respuesta:Response;
  try {
    respuesta=await fetch(`https://graph.facebook.com/${api}/${telefonoId}/messages`,{
      method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},
      body:JSON.stringify(payload),signal:sig(12_000)
    });
  } catch { throw new Incierto("Meta no confirmó recepción; no se reenvió."); }
  if (respuesta.status>=500) throw new Incierto("Meta no confirmó recepción (HTTP "+respuesta.status+").");
  if (!respuesta.ok) throw new Definitivo("Meta rechazó el aviso (HTTP "+respuesta.status+").");
  const r = await respuesta.json().catch(()=>null) as {messages?:{id:string}[]}|null;
  if (!r?.messages?.[0]?.id) throw new Incierto("Meta respondió sin referencia del mensaje.");
  return {referencia:r.messages[0].id,estado:"aceptado_por_meta"};
}

async function procesar() {
  if (!flujoEventos()) return;
  try { await prepararRecordatoriosFinancieros(); }
  catch { console.error("No se pudieron preparar los recordatorios; se procesará la cola ya guardada."); }
  // Una salida interrumpida puede haber llegado a WhatsApp. Calendar sí permite repetir
  // la operación con el mismo ID. Los fallos explícitos quedan visibles para revisión.
  const haceCinco = new Date(Date.now()-5*60_000);
  await db.avisoFiesta.updateMany({
    where:{estado:"procesando",inicio:{lt:haceCinco},tipo:"calendario"},
    data:{estado:"pendiente",inicio:null,detalle:"Se reintentará con el mismo ID de Calendar."}
  });
  await db.avisoFiesta.updateMany({
    where:{estado:"procesando",inicio:{lt:haceCinco},tipo:{not:"calendario"}},
    data:{estado:"incierto",detalle:"Proceso interrumpido; no se reenvió el WhatsApp automáticamente."}
  });
  const modo=process.env.FIESTAS_INTEGRACIONES || "simular";
  for (const item of await db.avisoFiesta.findMany({where:{estado:"pendiente"},orderBy:[{creado:"asc"},{clave:"asc"}],take:40})) {
    if (item.tipo==="calendario") {
      const evento=await db.eventoOperativo.findUnique({where:{cotizacionId:item.cotizacionId},select:{revision:true}});
      if (!evento || item.clave!==`agenda:${item.cotizacionId}:${evento.revision}`) {
        await db.avisoFiesta.updateMany({where:{clave:item.clave,estado:"pendiente"},data:{estado:"omitido",detalle:"Calendar ya tiene una revisión posterior."}});
        continue;
      }
    }
    const toma=await db.$transaction(async tx=>{
      await tx.$executeRaw`UPDATE "AvisoFiesta" SET "estado" = "estado" WHERE 0`;
      if (item.tipo==="orden") {
        const evento=await tx.eventoOperativo.findUnique({where:{cotizacionId:item.cotizacionId},select:{requiereRevision:true}});
        if(evento?.requiereRevision) {
          await tx.avisoFiesta.updateMany({where:{clave:item.clave,estado:"pendiente"},
            data:{estado:"omitido",detalle:"Encargo retenido por cruce operativo."}});
          return {count:0};
        }
      }
      return tx.avisoFiesta.updateMany({where:{clave:item.clave,estado:"pendiente"},
        data:{estado:"procesando",inicio:new Date()}});
    });
    if (!toma.count) continue;
    const update: {estado:string;procesado:Date;referencia?:string;detalle?:string} = {estado:"simulado",procesado:new Date()};
    try {
      if (modo==="real") {
        const p=JSON.parse(item.contenido);
        if (item.tipo==="calendario") {
          if (process.env.FIESTAS_CALENDAR_SIMULAR!=="1") {
            update.referencia=await enviarCalendario(item.cotizacionId,p as ConfigAgenda);
            update.estado="aplicado";
          }
        } else if (item.tipo==="orden" || item.tipo==="privado") {
          Object.assign(update,await enviarWhatsApp(item.tipo,p as MensajeOrden|MensajePrivado));
        } else throw new ConfigError("Tipo de aviso no reconocido.");
      } else if (modo!=="simular") throw new ConfigError("FIESTAS_INTEGRACIONES debe ser real o simular.");
    } catch (error) {
      update.estado=(error instanceof Incierto || (error instanceof EstadoBaileys && error.incierto))?"incierto":"fallido";
      update.detalle=(error instanceof ConfigError || error instanceof Definitivo || error instanceof Incierto || error instanceof EstadoBaileys)
        ? error.message : "No fue posible comprobar la operación.";
    }
    await db.avisoFiesta.update({where:{clave:item.clave},data:update});
  }
}

procesar().catch(() => { console.error("El trabajador de avisos no pudo ejecutar la cola."); process.exitCode=1; })
  .finally(async()=>{
    try { await sesionPiloto?.cerrar(); }
    finally { await db.$disconnect(); }
  }).catch(()=>{ console.error("No se pudo cerrar limpiamente el trabajador de avisos."); process.exitCode=1; });
