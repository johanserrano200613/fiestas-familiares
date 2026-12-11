"use server";

import { redirect } from "next/navigation";
import { sesionActual } from "../../lib/auth";
import { db } from "../../lib/db";
import { ERROR_ACCESO_PIN, verificarIntentoPin } from "../../lib/limite-pin";
import { hashPin } from "../../lib/pin";
import { errorPinNuevo } from "../../lib/pin-politica";

export async function cambiarPin(_estado: string, form: FormData) {
  const sesion = await sesionActual();
  if (!sesion) redirect("/login");
  const usuario = await db.usuario.findUniqueOrThrow({ where: { id: sesion.usuario.id } });
  const actual = String(form.get("actual") ?? "");
  const nuevo = String(form.get("nuevo") ?? "");

  if (!await verificarIntentoPin(usuario.login, actual, usuario.pinHash)) return ERROR_ACCESO_PIN;
  const error = errorPinNuevo(nuevo, usuario.rol);
  if (error) return error;
  if (nuevo === actual) return "Elige un PIN distinto del actual.";
  if (nuevo !== form.get("repetir")) return "Los PIN nuevos no coinciden.";

  const pinHash = await hashPin(nuevo);
  const guardado = await db.$transaction(async (tx) => {
    const cambio = await tx.usuario.updateMany({
      where: { id: usuario.id, activo: true, pinHash: usuario.pinHash },
      data: { pinHash, debeCambiarPin: false },
    });
    if (!cambio.count) return false;
    await tx.sesion.deleteMany({
      where: { usuarioId: usuario.id, tokenHash: { not: sesion.tokenHash } },
    });
    return true;
  });
  if (!guardado) return "El PIN cambió en otra sesión. Vuelve a iniciar sesión.";
  redirect("/");
}
