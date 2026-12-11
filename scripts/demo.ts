import { dirname, resolve } from "node:path";
import { db } from "../lib/db";
import { PIN_ADMIN_DEMO_ANTERIOR, PIN_DEMO } from "../lib/pin-politica";
import { hashPin, normalizarNombre, validarPin } from "../lib/pin";
import type { Rol } from "../generated/prisma/client";

async function cargarDemo() {
  const url = process.env.DATABASE_URL ?? "";
  if (!url.startsWith("file:") || dirname(resolve(url.slice(5))) !== resolve("data") || process.env.NODE_ENV === "production") {
    throw new Error("Los datos de ejemplo solo se cargan en la base local.");
  }
  const usuarios = [
    { nombre: "Tía", pin: PIN_DEMO.tia, rol: "TIA" },
    { nombre: "Admin", pin: PIN_DEMO.admin, rol: "ADMIN" },
    { nombre: "Sonido", pin: PIN_DEMO.sonido, rol: "RESPONSABLE" },
  ] as const satisfies ReadonlyArray<{ nombre: string; pin: string; rol: Rol }>;
  for (const { nombre, pin, rol } of usuarios) {
    const login = normalizarNombre(nombre);
    const existente = await db.usuario.findUnique({ where: { login } });
    if (!existente) {
      await db.usuario.create({ data: { login, nombre, pinHash: await hashPin(pin), rol } });
      continue;
    }
    // Reactiva solo las cuentas de ejemplo cuyo PIN sigue siendo el conocido.
    const pinAnterior = rol === "ADMIN" ? PIN_ADMIN_DEMO_ANTERIOR : pin;
    if (existente.rol !== rol) continue;
    const tienePinDemo = await validarPin(pin, existente.pinHash);
    if (tienePinDemo && !existente.debeCambiarPin) continue;
    if (tienePinDemo || (pinAnterior !== pin && await validarPin(pinAnterior, existente.pinHash))) {
      await db.usuario.update({
        where: { id: existente.id },
        data: { pinHash: await hashPin(pin), debeCambiarPin: false },
      });
    }
  }
  const sonido = await db.usuario.findUniqueOrThrow({ where: { login: "sonido" } });
  const servicios = [
    { nombre: "Decoración básica", categoria: "Decoración", unidad: "evento", precioBase: 450000, incluye: "Montaje de fondo y mesa principal." },
    { nombre: "Sonido para evento", categoria: "Sonido", unidad: "evento", precioBase: 350000, minimo: 300000, maximo: 500000, incluye: "Parlantes, consola, micrófono y operador.", responsableId: sonido.id },
    { nombre: "Luces ambientales", categoria: "Luces", unidad: "módulo", precioBase: 55000, incluye: "Módulo LED con montaje." },
    { nombre: "Arreglo floral", categoria: "Flores", unidad: "arreglo", precioBase: null, incluye: "Diseño floral según el evento." },
    { nombre: "Fotografía", categoria: "Fotografía", unidad: "hora", precioBase: 140000, incluye: "Cobertura y entrega digital." },
    { nombre: "Silla para evento", categoria: "Alquiler", unidad: "silla", precioBase: 4500, incluye: "Alquiler durante el evento." },
    { nombre: "Mesa para evento", categoria: "Alquiler", unidad: "mesa", precioBase: 18000, incluye: "Alquiler durante el evento." },
  ];
  for (const servicio of servicios) {
    const existe = await db.servicio.findFirst({ where: { nombre: servicio.nombre, ejemplo: true } });
    if (!existe) await db.servicio.create({ data: { ...servicio, ejemplo: true } });
  }
  console.log("Cuentas y catálogo de ejemplo listos.");
}

cargarDemo().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
