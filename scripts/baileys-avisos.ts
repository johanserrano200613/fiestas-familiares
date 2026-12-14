import { lstat, mkdir } from "node:fs/promises";
import { dirname, isAbsolute } from "node:path";

const telefono = /^\+?([1-9]\d{7,14})$/;
const privado = (m: number) => (m & 0o077) === 0;

export class EstadoBaileys extends Error {
  constructor(message:string, readonly incierto=false) { super(message); }
}

function esperar<T>(operacion: Promise<T>, ms:number):Promise<T> {
  return new Promise((resolve,reject)=>{
    const t=setTimeout(()=>reject(new Error("Tiempo agotado")),ms);
    void operacion.then(resolve,reject).finally(()=>clearTimeout(t));
  });
}

export async function enviarTextoPiloto(
  enviar:(jid:string,texto:string)=>Promise<string|undefined>, destino:string, texto:string
) {
  const numero=telefono.exec(destino)?.[1];
  if (!numero) throw new EstadoBaileys("El piloto solo admite números individuales autorizados.");
  let referencia:string|undefined;
  try { referencia=await esperar(enviar(numero+"@s.whatsapp.net",texto),12_000); }
  catch { throw new EstadoBaileys("Baileys no confirmó el envío. Verifica el chat antes de reenviar.",true); }
  if (!referencia) throw new EstadoBaileys("Baileys no devolvió una referencia del envío.",true);
  return referencia;
}

export async function conectarBaileys(mostrarQR?:(qr:string)=>void, porCodigo=false) {
  const ruta=process.env.FIESTAS_BAILEYS_SESION?.trim()??"";
  const numero=telefono.exec(process.env.FIESTAS_BAILEYS_NUMERO?.trim()??"")?.[1];
  if (!isAbsolute(ruta) || !numero) throw new EstadoBaileys("Configura el número secundario y la ruta privada de su sesión.");
  const dir=dirname(ruta);
  if (mostrarQR) await mkdir(dir,{recursive:true,mode:0o700});
  const padre=await lstat(dir).catch(()=>null);
  if (!padre?.isDirectory() || !privado(padre.mode)) throw new EstadoBaileys("La carpeta de sesión debe ser privada (0700).");
  const archivo=await lstat(ruta).catch(()=>null);
  if (archivo ? !archivo.isFile() || !privado(archivo.mode) : !mostrarQR)
    throw new EstadoBaileys("La sesión secundaria no existe o no es privada. Vincúlala antes de enviar.");

  const { makeWASocket, useSqliteAuthState, jidDecode, DisconnectReason }=await import("baileys");
  const auth=await useSqliteAuthState({dbPath:ruta});
  let socket: ReturnType<typeof makeWASocket>|undefined;
  let guardado:Promise<void>=Promise.resolve();
  let falloGuardado=false;
  const cerrar=async()=>{
    try { await socket?.end(undefined); await guardado; }
    finally { auth.close(); }
  };

  try {
    const verificarNumero=()=> {
      const cuenta=jidDecode(auth.state.creds.me?.id);
      return cuenta?.server==="s.whatsapp.net" && cuenta.user===numero;
    };
    if ((auth.state.creds.me || !mostrarQR) && !verificarNumero())
      throw new EstadoBaileys("La sesión no corresponde al número secundario configurado.");

    const silencio=()=>{};
    const logger={level:"silent",trace:silencio,debug:silencio,info:silencio,warn:silencio,error:silencio,fatal:silencio,
      child:()=>logger};
    const sock=socket=makeWASocket({
      auth:auth.state,logger,autoConnect:false,reconnect:false,
      syncFullHistory:false,shouldSyncHistoryMessage:()=>false,markOnlineOnConnect:false,
      fireInitQueries:false,generateHighQualityLinkPreview:false,getMessage:async()=>undefined,
      connectTimeoutMs:10_000,defaultQueryTimeoutMs:10_000,
    });
    sock.ev.on("creds.update",()=>{
      guardado=guardado.then(()=>auth.saveCreds()).catch(()=>{ falloGuardado=true; });
    });
    let pedido=false;
    let abierta=false;
    const abiertaAhora = new Promise<void>((resolve,reject)=>{
      sock.ev.on("connection.update",({connection,qr,lastDisconnect})=>{
        if (qr && mostrarQR && porCodigo) {
          // Los QR se renuevan. Pedir un único código por intento.
          if (!pedido) {
            pedido=true;
            void sock.requestPairingCode(numero).then(mostrarQR).catch(()=>reject(new EstadoBaileys("WhatsApp no entregó un código. Revisa el número o usa QR.")));
          }
        } else if (qr && mostrarQR) mostrarQR(qr);
        else if (qr && !mostrarQR) reject(new EstadoBaileys("La sesión secundaria necesita vincularse de nuevo."));
        if (connection==="open") { abierta=true; resolve(); }
        if (connection==="close") {
          abierta=false;
          const error=lastDisconnect?.error as {output?:{statusCode?:number}}|undefined;
          reject(mostrarQR && error?.output?.statusCode===DisconnectReason.restartRequired
            ? new EstadoBaileys("Reabrir sesión después de vincular.")
            : new Error("Sesión desconectada"));
        }
      });
      void sock.connect().catch(reject);
    });
    // WhatsApp puede pedir reiniciar la conexión inmediatamente después del QR.
    await esperar(abiertaAhora,mostrarQR?120_000:15_000);
    await guardado;
    if (!verificarNumero()) throw new EstadoBaileys("La sesión no corresponde al número secundario configurado.");
    if (falloGuardado) throw new EstadoBaileys("No se pudo guardar la sesión secundaria.");
    return {
      cerrar,
      activa:()=>abierta&&!falloGuardado,
      escuchar(recibir:(numero:string,id:string,texto:string)=>Promise<void>){
        // El teléfono local es solo una pista. WhatsApp debe confirmar el LID.
        const pista=(process.env.FIESTAS_COORDINACION??"").replace(/[ +()-]/g,"").replace(/^3(\d{9})$/,"573$1")
        const candidato=/^573\d{9}$/.test(pista)&&pista!==numero?pista+"@s.whatsapp.net":undefined
        if(pista&&!candidato)console.log("Revisa el celular personal. Debe ser distinto del Business.")
        let cola=Promise.resolve()
        sock.ev.on("messages.upsert",({type,messages})=>{
          if(type!=="notify"||!abierta)return
          for(const m of messages){
            const {remoteJid,remoteJidAlt,fromMe,id,participant}=m.key
            if(!id||!remoteJid||fromMe||participant||m.message?.protocolMessage)continue
            // Solo chats individuales, sin confiar en números escritos en el mensaje.
            const origen=jidDecode(remoteJid)
            if(!origen||!["lid","s.whatsapp.net"].includes(origen.server))continue
            const contenido=m.message?.ephemeralMessage?.message??m.message
            const texto=contenido?.conversation||contenido?.extendedTextMessage?.text
            const ms=Number(m.messageTimestamp)*1000
            if(!texto?.trim()||texto.length>500)continue
            if(!Number.isFinite(ms)||Math.abs(Date.now()-ms)>300000){
              console.log("Mensaje antiguo. Comprueba la hora del teléfono y envía uno nuevo.")
              continue
            }
            cola=cola.then(async()=>{
              let usuario=origen
              if(origen.server==="lid"){
                const mapa=sock.signalRepository?.lidMapping
                let real=remoteJidAlt?jidDecode(remoteJidAlt):undefined
                if(real?.server!=="s.whatsapp.net"){
                  const pn=await mapa?.getPNForLID?.(remoteJid).catch(()=>null)
                  real=pn?jidDecode(pn):undefined
                }
                if(!real&&candidato){
                  const lid=await mapa?.getLIDForPN?.(candidato).catch(()=>null)
                  const verificado=lid?jidDecode(lid):undefined
                  if(verificado?.server==="lid"&&verificado.user===origen.user){
                    real=jidDecode(candidato)
                    console.log("WhatsApp confirmó el número personal.")
                  }else{console.log(lid?"El chat no coincide con el celular personal.":"WhatsApp no devolvió el identificador del celular personal.");return}
                }
                if(!real){console.log("WhatsApp no identificó el número de este chat. Guarda el contacto y vuelve a escribir.");return}
                usuario=real
              }
              if(usuario.server!=="s.whatsapp.net"||!/^573\d{9}$/.test(usuario.user)){
                console.log("Se necesita un celular colombiano en un chat individual.")
                return
              }
              console.log("Mensaje privado recibido.")
              await recibir(usuario.user,id,texto)
            }).catch(()=>console.error("Error al procesar el mensaje. Revisa el estado antes de repetir."))
          }
        })
      },
      async enviar(destino:string,texto:string) {
        if (!abierta || falloGuardado) throw new EstadoBaileys("La línea secundaria no está conectada o no puede guardar su sesión.");
        return enviarTextoPiloto(async (jid,text)=>{
          const r=await sock.sendMessage(jid,{text,linkPreview:null});
          return r?.key.id??undefined;
        },destino,texto);
      },
    };
  } catch(e) {
    await cerrar().catch(()=>{});
    if (e instanceof EstadoBaileys) throw e;
    throw new EstadoBaileys("No se pudo abrir la sesión secundaria de WhatsApp.");
  }
}
