import { db } from "../lib/db";
import { hashPin, normalizarNombre } from "../lib/pin";
import { errorPinNuevo } from "../lib/pin-politica";
import { Rol } from "../generated/prisma/client";

async function crearUsuario() {
  const [rol, nombre] = process.argv.slice(2);
  const pin = process.env.USUARIO_PIN ?? "";
  if (!Object.values(Rol).includes(rol as Rol) || !nombre?.trim() || nombre.length > 80) {
    throw new Error("Indica el rol (ADMIN, TIA o RESPONSABLE) y el nombre.");
  }
  const error = errorPinNuevo(pin, rol);
  if (error) throw new Error(error);
  await db.usuario.create({
    data: {
      nombre: nombre.trim(), login: normalizarNombre(nombre),
      pinHash: await hashPin(pin), rol: rol as Rol, debeCambiarPin: true,
    },
  });
  console.log("Usuario creado.");
}

crearUsuario().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
