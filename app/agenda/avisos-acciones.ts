"use server";
import { revalidatePath } from "next/cache";
import { exigirRol } from "../../lib/auth";
import { flujoEventos } from "../../lib/negocio";
import { db } from "../../lib/db";
import { cancelarEventoOperativo } from "../../lib/avisos-fiesta";

export async function cancelarEvento(cotizacionId:number,versionId:number,datos:FormData) {
  const autor=await exigirRol("TIA","ADMIN");
  if (!flujoEventos() || datos.get("confirmar")!=="si") return;
  const motivo=String(datos.get("motivo")??"").trim().slice(0,240);
  await db.$transaction(async tx=>{
    const evento=await tx.eventoOperativo.findUnique({where:{cotizacionId}});
    if(!evento || evento.versionId!==versionId || evento.cancelado) return;
    await cancelarEventoOperativo(tx,cotizacionId,versionId);
    await tx.decisionFiesta.create({data:{clave:`cancelacion:${cotizacionId}:${versionId}`,
      cotizacionId, versionId, tipo:"cancelacion", motivo:motivo||null, autorId:autor.id, autor:autor.nombre}});
  });
  revalidatePath("/agenda");
  revalidatePath(`/cotizaciones/${versionId}`);
}

export async function reintentarAviso(cotizacionId:number,versionId:number,datos:FormData) {
  await exigirRol("TIA","ADMIN");
  if (!flujoEventos()) return;
  const clave=String(datos.get("clave") ?? "");
  if (!clave || clave.length>150) return;
  await db.$transaction(async tx=>{
    const evento=await tx.eventoOperativo.findUnique({where:{cotizacionId}});
    if (!evento || evento.versionId!==versionId) return;
    // No reintentar órdenes antiguas después de una cancelación/actualización, ni
    // salidas ambiguas. Los avisos exitosos no se vuelven a seleccionar.
    await tx.avisoFiesta.updateMany({
      where:{cotizacionId,versionId,clave,estado:"fallido",OR:[
        {tipo:"calendario",clave:`agenda:${cotizacionId}:${evento.revision}`},
        {tipo:"orden",clave:{startsWith:`orden:${cotizacionId}:`}},
      ]},
      data:{estado:"pendiente",detalle:null,procesado:null,inicio:null}
    });
  });
  revalidatePath(`/cotizaciones/${versionId}`);
}
