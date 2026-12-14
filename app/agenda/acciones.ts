"use server";
import { revalidatePath } from "next/cache";
import { exigirRol } from "../../lib/auth";
import { db } from "../../lib/db";
import { conEquipo } from "../../lib/negocio";
import { coordinar, responderTarea } from "../../lib/reservas";

export async function gestionar(id:number, anterior:string, datos:FormData) {
  const persona = await exigirRol("TIA","ADMIN");
  if (!conEquipo()) return "Coordinación desactivada.";
  const mensaje = await db.$transaction(tx=>coordinar(tx,id,persona,datos));
  if (!mensaje) revalidatePath("/", "layout");
  return mensaje;
}

export async function responder(id:number, datos:FormData) {
  const persona = await exigirRol("RESPONSABLE");
  if (!conEquipo()) return;
  await db.$transaction(tx=>responderTarea(tx,id,persona.id,String(datos.get("respuesta"))));
  revalidatePath("/", "layout");
}
