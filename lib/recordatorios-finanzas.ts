import { db } from "./db";
import { hoyColombia, resumirFiesta } from "./finanzas";
import { calcularTotales, cop, fechaColombia } from "./formato";
import { flujoEventos } from "./negocio";
import { leerPresupuesto } from "./presupuesto";
import { programarResumenPrivado } from "./avisos-fiesta";

export async function prepararRecordatoriosFinancieros(ahora = new Date()) {
  if (!flujoEventos() || !process.env.FIESTAS_WHATSAPP_COORDINADORA) return 0;
  const hora = new Intl.DateTimeFormat("en-GB", { timeZone:"America/Bogota", hour:"2-digit", hourCycle:"h23" }).format(ahora);
  // El temporizador puede reiniciar sin reenviar el mismo resumen de la mañana.
  if (hora !== "08") return 0;
  const hoy=hoyColombia(ahora);
  const t=new Date(hoy+"T00:00:00Z");
  t.setUTCDate(t.getUTCDate()+1);
  const manana=t.toISOString().slice(0,10);
  const base=process.env.FIESTAS_URL_PUBLICA;
  if (!base) return 0;
  let origen:URL;
  try { origen=new URL(base); } catch { return 0; }
  if (origen.protocol!=="https:" && !["localhost","127.0.0.1"].includes(origen.hostname)) return 0;
  const hoyYManana = [hoy,manana];
  const proximas = new Set((await db.eventoOperativo.findMany({
    where:{cancelado:null,OR:hoyYManana.map(d=>({plan:{contains:'"fechaEvento":"'+d+'T'}}))},
    select:{cotizacionId:true},
  })).map(x=>x.cotizacionId));
  const cotizaciones=await db.cotizacion.findMany({where:{
    versionAceptadaId:{not:null}, cierreFinanciero:null,
    OR:[{id:{in:[...proximas]}}, {venceCobro:{lte:manana}}, {cargos:{some:{pagadero:true, anulado:null, vence:{lte:manana}}}}],
  },include:{ cargos:true,movimientos:true,turnos:{where:{activo:true}},versionAceptada:{include:{lineas:true,reserva:true}} }});
  let intentos=0;
  for (const c of cotizaciones) {
    const v=c.versionAceptada;
    if(!v) continue;
    const venta=calcularTotales(v.lineas,v.descuento,v.anticipo).total;
    const f=resumirFiesta(venta,v.costoEstimado,c.cargos,c.movimientos,v.reserva?.recibido??0);
    const partes:string[]=[];
    if(c.venceCobro && c.venceCobro<=manana && f.porCobrar>0) {
      partes.push(`Cobrar a ${v.cliente}: ${cop(f.porCobrar)} (${fechaColombia(c.venceCobro)})`);
    }
    const pagos=new Map<string,number>();
    for(const a of c.cargos) {
      if(a.anulado || !a.pagadero || !a.vence || a.vence>manana) continue;
      const saldo=a.monto-(f.pagadoPorCargo.get(a.id)??0);
      if(saldo>0) pagos.set(a.beneficiario,(pagos.get(a.beneficiario)??0)+saldo);
    }
    const porPersona=[...pagos];
    for(const [nombre,monto] of porPersona.slice(0,4)) partes.push(`Pagar a ${nombre}: ${cop(monto)}`);
    if(porPersona.length>4) partes.push(`+${porPersona.length-4} pagos en la ficha`);
    if(proximas.has(c.id)) {
      const plan=leerPresupuesto(v.presupuestoInterno);
      for(const grupo of plan?.grupos??[]) {
        if(grupo.personas===null || grupo.personas===0) continue;
        const asignados=new Set(c.turnos.filter(t=>t.servicioClave===grupo.clave && hoyYManana.includes(t.inicio.slice(0,10))).map(t=>t.personaClave)).size;
        if(asignados<grupo.personas) partes.push(`${grupo.nombre}: ${grupo.personas-asignados} sin asignar`);
      }
    }
    if(!partes.length) continue;
    const detalle=(`Fiesta #${c.id}. `+partes.join("; ")).replace(/\s+/g," ").slice(0,550);
    await db.$transaction(tx=>programarResumenPrivado(tx,c.id,v.id,hoy,detalle,new URL("/cotizaciones/"+v.id,origen).href));
    intentos++;
  }
  return intentos;
}
