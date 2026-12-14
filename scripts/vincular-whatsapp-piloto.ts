import QRCode from "qrcode";
import { conectarBaileys, EstadoBaileys } from "./baileys-avisos";

async function vincular() {
  if (!process.stdin.isTTY || !process.stdout.isTTY || process.env.FIESTAS_MODO!=="equipo" ||
    process.env.FIESTAS_WHATSAPP_TRANSPORTE!=="baileys") {
    throw new Error("Usa una terminal privada del modo equipo con transporte baileys.");
  }
  process.umask(0o077);
  const sesion=await conectarBaileys(qr=>{
    void QRCode.toString(qr,{type:"terminal",small:true}).then(figura=>{
      process.stdout.write("Escanea solo desde el teléfono de la línea secundaria (Dispositivos vinculados).\n"+figura);
    }).catch(()=>{console.error("No se pudo mostrar el QR.");});
  }).catch(async (e:unknown)=>{
    // Tras vincular un QR, el servidor puede exigir una conexión nueva.
    if (!(e instanceof EstadoBaileys) || e.message!=="Reabrir sesión después de vincular.") throw e;
    return conectarBaileys();
  });
  await sesion.cerrar();
  console.log("Línea secundaria vinculada. No se envió ningún mensaje.");
}
void vincular().catch(e=>{
  console.error(e instanceof EstadoBaileys ? e.message : "No se pudo vincular. Revisa la configuración y usa una terminal privada.");
  process.exitCode=1;
});
