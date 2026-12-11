import { db } from "../lib/db";
import { hashPin, normalizarNombre } from "../lib/pin";
import { Rol } from "../generated/prisma/client";

async function crearUsuario() {
  const [rol, nombre] = process.argv.slice(2);
  const pin = process.env.USUARIO_PIN ?? "";
  if (!Object.values(Rol).includes(rol as Rol) || !nombre?.trim() || nombre.length > 80 || !/^\d{6,12}$/.test(pin)) {
    throw new Error("Indica el rol (ADMIN, TIA o RESPONSABLE), el nombre y USUARIO_PIN de 6 a 12 dígitos.");
  }
  await db.usuario.create({
    data: { nombre: nombre.trim(), login: normalizarNombre(nombre), pinHash: await hashPin(pin), rol: rol as Rol },
  });
  console.log("Usuario creado.");
}

crearUsuario().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
