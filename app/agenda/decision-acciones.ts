"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { exigirRol } from "../../lib/auth";
import { flujoEventos } from "../../lib/negocio";
import { db } from "../../lib/db";
import { resolverCruceOperativo } from "../../lib/avisos-fiesta";
import { resumirFiesta } from "../../lib/finanzas";
import { entero, texto, ErrorFormulario } from "../../lib/validacion";
import { calcularTotales, MAX_PRECIO } from "../../lib/formato";

export async function registrarDecision(cotizacionId:number,versionId:number,_estado:string,datos:FormData) {
  const autor=await exigirRol("TIA","ADMIN");
  if(!flujoEventos()) return "Coordinación no disponible.";
  try {
    await db.$transaction(async tx=>{
      const evento=await tx.eventoOperativo.findUnique({where:{cotizacionId}});
      if(!evento || evento.versionId!==versionId) throw new ErrorFormulario("Abre la ficha vigente.");
      const op=datos.get("operacion");
      const autorDatos={autorId:autor.id,autor:autor.nombre};
      if(op==="cruce") {
        const motivo=texto(datos.get("motivo"),"motivo",240);
        const error=await resolverCruceOperativo(tx,{cotizacionId,versionId,usuarioId:autor.id,motivo});
        if(error) throw new ErrorFormulario(error);
        const nuevo=await tx.eventoOperativo.findUnique({where:{cotizacionId},select:{resueltoEn:true,resueltoPorId:true}});
        if(nuevo?.resueltoEn && nuevo.resueltoEn.getTime()!==evento.resueltoEn?.getTime() && nuevo.resueltoPorId===autor.id) {
          await tx.decisionFiesta.create({data:{cotizacionId,versionId,tipo:"cruce",motivo,...autorDatos}});
        }
      } else if (op==="respuesta") {
        if(evento.cancelado) throw new ErrorFormulario("La fiesta ya está cancelada.");
        const responsableId=entero(datos.get("responsable"),"el responsable",2_147_483_647,1);
        const plan=JSON.parse(evento.plan) as {responsables:Record<string,string[]>};
        if(!Object.hasOwn(plan.responsables,String(responsableId))) throw new ErrorFormulario("El responsable no tiene un encargo en esta versión.");
        const persona=await tx.usuario.findUnique({where:{id:responsableId},select:{nombre:true,activo:true}});
        if(!persona?.activo) throw new ErrorFormulario("La persona ya no está activa.");
        const respuesta=datos.get("respuesta"), canal=datos.get("canal");
        if((respuesta!=="Aceptada" && respuesta!=="Rechazada") || (canal!=="Llamada" && canal!=="WhatsApp")) {
          throw new ErrorFormulario("Selecciona respuesta y canal.");
        }
        const ultimo=await tx.decisionFiesta.findFirst({where:{cotizacionId,versionId,tipo:"respuesta",responsableId},orderBy:{id:"desc"}});
        if(ultimo?.respuesta===respuesta && ultimo.canal===canal) return;
        await tx.decisionFiesta.create({data:{cotizacionId,versionId,tipo:"respuesta",responsableId,responsable:persona.nombre,respuesta,canal,...autorDatos}});
      } else if (op==="devolucion") {
        if(!evento.cancelado) throw new ErrorFormulario("Solo se registra en una fiesta cancelada.");
        const clave=`devolucion:${cotizacionId}:${versionId}`;
        if(await tx.decisionFiesta.findUnique({where:{clave}})) return;
        const motivo=texto(datos.get("motivo"),"motivo o referencia",240);
        const opcion=datos.get("resolucion");
        if(opcion!=="retener" && opcion!=="devuelto") throw new ErrorFormulario("Selecciona la decisión.");
        const monto=opcion==="retener"?0:entero(datos.get("monto"),"lo que ya devolviste",MAX_PRECIO,1);
        if(opcion==="devuelto" && datos.get("confirmar")!=="si") throw new ErrorFormulario("Confirma que la devolución ocurrió fuera del cotizador.");
        const v=await tx.version.findUniqueOrThrow({where:{id:versionId},include:{
          lineas:true,reserva:true,cotizacion:{include:{movimientos:true}}
        }});
        const cobrado=resumirFiesta(calcularTotales(v.lineas,v.descuento,v.anticipo).total,null,[],
          v.cotizacion.movimientos,v.reserva?.recibido??0).cobrado;
        if(cobrado<=0 || monto>cobrado) throw new ErrorFormulario("La devolución supera el cobro registrado, o no hay un cobro.");
        await tx.decisionFiesta.create({data:{clave,cotizacionId,versionId,tipo:"devolucion",monto,motivo,
          respuesta:monto===0?"No se devuelve":monto===cobrado?"Devuelto todo":"Devolución parcial resuelta",...autorDatos}});
      } else throw new ErrorFormulario("Operación no válida.");
    });
    revalidatePath("/agenda");
    revalidatePath("/cotizaciones/"+versionId);
    return "Guardado. "+randomUUID();
  } catch(error) {
    if(error instanceof ErrorFormulario) return error.message;
    console.error("No se pudo registrar una decisión de coordinación",versionId);
    return "No se guardó. Actualiza la ficha y vuelve a intentar.";
  }
}
