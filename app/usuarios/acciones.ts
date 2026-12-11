"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirRol, salir } from "../../lib/auth";
import { db } from "../../lib/db";
import { alcanceLimitesCuenta } from "../../lib/limite-pin";
import { hashPin, validarPin } from "../../lib/pin";
import { errorPinNuevo } from "../../lib/pin-politica";

export async function restablecerPin(id: number, _estado: string, form: FormData) {
  const admin = await exigirRol("ADMIN");
  const usuario = await db.usuario.findFirst({ where: { id, activo: true } });
  if (!usuario) return "La cuenta ya no está activa.";
  const temporal = String(form.get("temporal") ?? "");
  const error = errorPinNuevo(temporal, usuario.rol);
  if (error) return error;
  if (await validarPin(temporal, usuario.pinHash)) return "El PIN temporal debe ser distinto del PIN actual.";

  const pinHash = await hashPin(temporal);
  const guardado = await db.$transaction(async (tx) => {
    const cambio = await tx.usuario.updateMany({
      where: { id, activo: true, pinHash: usuario.pinHash },
      data: { pinHash, debeCambiarPin: true },
    });
    if (!cambio.count) return false;
    await tx.sesion.deleteMany({ where: { usuarioId: id } });
    await tx.limitePin.deleteMany({ where: alcanceLimitesCuenta(usuario.login) });
    return true;
  });
  if (!guardado) return "La cuenta cambió mientras la editabas. Revisa los datos e inténtalo de nuevo.";
  if (id === admin.id) {
    await salir();
    redirect("/login");
  }
  revalidatePath("/usuarios");
  return "PIN temporal guardado. La cuenta deberá cambiarlo al entrar.";
}
