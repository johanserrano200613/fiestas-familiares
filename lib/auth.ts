import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Rol } from "../generated/prisma/client";
import { db } from "./db";
import { normalizarNombre, validarPin } from "./pin";

const COOKIE = "sesion_fiestas";
const LIMITE = 5;
const MINUTOS_BLOQUEO = 15;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function entrar(nombre: string, pin: string) {
  const login = normalizarNombre(nombre);
  if (!login || login.length > 80 || !/^\d{6,12}$/.test(pin)) return false;
  const usuario = await db.usuario.findUnique({ where: { login } });
  if (!usuario?.activo) return validarPin(pin);
  const ahora = Math.floor(Date.now() / 1000);
  const hasta = ahora + MINUTOS_BLOQUEO * 60;

  // SQLite reserva el intento en una sola escritura, incluso con dos solicitudes a la vez.
  const intentos = await db.$queryRaw<{ intentos: number }[]>`
    INSERT INTO "IntentosPin" ("clave", "intentos", "ventanaHasta", "bloqueoHasta")
    VALUES (${login}, 1, ${hasta}, NULL)
    ON CONFLICT ("clave") DO UPDATE SET
      "intentos" = CASE WHEN "ventanaHasta" <= ${ahora} THEN 1 ELSE "intentos" + 1 END,
      "ventanaHasta" = CASE WHEN "ventanaHasta" <= ${ahora} THEN ${hasta} ELSE "ventanaHasta" END,
      "bloqueoHasta" = CASE WHEN "ventanaHasta" > ${ahora} AND "intentos" + 1 >= ${LIMITE}
        THEN ${hasta} ELSE NULL END
    WHERE "bloqueoHasta" IS NULL OR "bloqueoHasta" <= ${ahora}
    RETURNING "intentos"
  `;
  if (!intentos.length || !(await validarPin(pin, usuario.pinHash))) return false;
  const token = randomBytes(32).toString("hex");
  const vence = new Date(Date.now() + 12 * 60 * 60 * 1000);
  const jar = await cookies();

  await db.$transaction([
    db.intentosPin.deleteMany({ where: { clave: login } }),
    db.sesion.deleteMany({ where: { OR: [
      { usuarioId: usuario.id, vence: { lte: new Date() } },
      { tokenHash: hashToken(jar.get(COOKIE)?.value ?? "") },
    ] } }),
    db.sesion.create({ data: { tokenHash: hashToken(token), usuarioId: usuario.id, vence } }),
  ]);
  jar.set(COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: vence,
  });
  return true;
}

export async function salir() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.sesion.deleteMany({ where: { tokenHash: hashToken(token) } });
  jar.delete(COOKIE);
}

export async function usuarioActual() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const sesion = await db.sesion.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { vence: true, usuario: { select: { id: true, nombre: true, rol: true, activo: true } } },
  });
  return sesion?.usuario.activo && sesion.vence > new Date() ? sesion.usuario : null;
}

export async function exigirRol(...roles: Rol[]) {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/login");
  if (roles.length && !roles.includes(usuario.rol)) redirect("/");
  return usuario;
}
