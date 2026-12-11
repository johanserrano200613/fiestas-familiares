import { dirname, resolve } from "node:path";
import { db } from "../lib/db";
import { hashPin, normalizarNombre } from "../lib/pin";
import type { Rol } from "../generated/prisma/client";

async function cargarDemo() {
  const url = process.env.DATABASE_URL ?? "";
  if (!url.startsWith("file:") || dirname(resolve(url.slice(5))) !== resolve("data") || process.env.NODE_ENV === "production") {
    throw new Error("Los datos de ejemplo solo se cargan en la base local.");
  }
  const usuarios = [
    { nombre: "Tía", pin: "123456", rol: "TIA" },
    { nombre: "Admin", pin: "234567", rol: "ADMIN" },
    { nombre: "Sonido", pin: "345678", rol: "RESPONSABLE" },
  ] as const satisfies ReadonlyArray<{ nombre: string; pin: string; rol: Rol }>;
  for (const { nombre, pin, rol } of usuarios) {
    const login = normalizarNombre(nombre);
    await db.usuario.upsert({
      where: { login }, update: {},
      create: { login, nombre, pinHash: await hashPin(pin), rol },
    });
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
