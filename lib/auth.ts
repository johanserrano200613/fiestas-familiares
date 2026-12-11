import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Rol } from "../generated/prisma/client";
import { db } from "./db";
import { normalizarNombre } from "./pin";
import { huella, verificarIntentoPin } from "./limite-pin";

const COOKIE = "sesion_fiestas";

export async function entrar(nombre: string, pin: string) {
  const login = normalizarNombre(nombre);
  if (!login || login.length > 80) return false;
  const usuario = await db.usuario.findUnique({ where: { login } });
  const valido = await verificarIntentoPin(login, pin, usuario?.activo ? usuario.pinHash : undefined);
  if (!valido || !usuario?.activo) return false;
  const token = randomBytes(32).toString("hex");
  const vence = new Date(Date.now() + 12 * 60 * 60 * 1000);
  const jar = await cookies();
  const tokenAnterior = jar.get(COOKIE)?.value;

  const creada = await db.$transaction(async (tx) => {
    // Si el admin cambió el PIN durante la verificación, el anterior ya no puede abrir sesión.
    const vigente = await tx.usuario.updateMany({
      where: { id: usuario.id, activo: true, pinHash: usuario.pinHash },
      data: { pinHash: usuario.pinHash },
    });
    if (!vigente.count) return false;
    await tx.sesion.deleteMany({
      where: { OR: [
        { usuarioId: usuario.id, vence: { lte: new Date() } },
        ...(tokenAnterior ? [{ tokenHash: huella(tokenAnterior) }] : []),
      ] },
    });
    await tx.sesion.create({ data: { tokenHash: huella(token), usuarioId: usuario.id, vence } });
    return true;
  });
  if (!creada) return false;
  jar.set(COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: vence,
  });
  return true;
}

export async function salir() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.sesion.deleteMany({ where: { tokenHash: huella(token) } });
  jar.delete(COOKIE);
}

export async function sesionActual() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const sesion = await db.sesion.findUnique({
    where: { tokenHash: huella(token) },
    select: { tokenHash: true, vence: true, usuario: {
      select: { id: true, nombre: true, rol: true, activo: true, debeCambiarPin: true },
    } },
  });
  return sesion?.usuario.activo && sesion.vence > new Date() ? sesion : null;
}

export async function usuarioActual() {
  return (await sesionActual())?.usuario ?? null;
}

export async function exigirRol(...roles: Rol[]) {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/login");
  if (usuario.debeCambiarPin) redirect("/cambiar-pin");
  if (roles.length && !roles.includes(usuario.rol)) redirect("/");
  return usuario;
}
