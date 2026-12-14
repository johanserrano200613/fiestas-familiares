import { parsePhoneNumberFromString } from "libphonenumber-js/max";
import type { Prisma } from "../generated/prisma/client";
import { db } from "./db";
import { calcularTotales, excedeRango, MAX_CANTIDAD, MAX_PRECIO } from "./formato";
import { entero, ErrorFormulario, texto } from "./validacion";

export const incluirVersion = {
  lineas: { orderBy: { orden: "asc" } },
  cotizacion: { include: {
    versiones: {
      orderBy: { numero: "desc" },
      select: { id: true, numero: true, emitida: true, enviada: true },
    },
    historialAceptaciones: {
      orderBy: { id: "desc" },
      select: {
        id: true, registradaEn: true,
        usuario: { select: { nombre: true } },
        version: { select: { id: true, numero: true } },
      },
    },
  } },
} satisfies Prisma.VersionInclude;

export type VersionCompleta = Prisma.VersionGetPayload<{ include: typeof incluirVersion }>;

export function numeroId(ruta: string) {
  return /^[1-9]\d*$/.test(ruta) && Number(ruta) <= 2_147_483_647 ? Number(ruta) : null;
}

export function normalizarTelefono(valor: string) {
  let numero = valor.replace(/[\s().-]/g, "");
  if (/^57\d{10}$/.test(numero)) numero = "+" + numero;
  if (numero.startsWith("00")) numero = "+" + numero.slice(2);
  const telefono = parsePhoneNumberFromString(numero, { defaultCountry: "CO", extract: false });
  if (!telefono?.isValid() || telefono.country !== "CO") {
    throw new ErrorFormulario("Ingresa un teléfono colombiano válido, por ejemplo 300 123 4567.");
  }
  return telefono.number;
}

function validarFecha(valor: string, conHora: boolean) {
  const formato = conHora ? /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/ : /^\d{4}-\d{2}-\d{2}$/;
  const fecha = new Date(conHora ? valor + ":00Z" : valor + "T00:00:00Z");
  if (!formato.test(valor) || Number.isNaN(fecha.getTime())) return false;
  return fecha.toISOString().startsWith(valor);
}

import { evaluar } from "./costos";

export async function leerCotizacion(form: FormData, anterior: VersionCompleta | null) {
  const cliente = texto(form.get("cliente"), "cliente", 100);
  const telefono = normalizarTelefono(texto(form.get("telefono"), "teléfono", 40));
  const fechaEvento = texto(form.get("fechaEvento"), "fecha del evento", 16, true);
  const lugar = texto(form.get("lugar"), "lugar del evento", 200, true);
  const vigencia = texto(form.get("vigencia"), "vigencia", 10);
  if (!validarFecha(vigencia, false)) throw new ErrorFormulario("Selecciona una fecha de vigencia válida.");
  if (fechaEvento && !validarFecha(fechaEvento, true)) throw new ErrorFormulario("Revisa la fecha y hora del evento.");

  let capturadas: unknown;
  try {
    capturadas = JSON.parse(String(form.get("lineas") ?? ""));
  } catch {
    throw new ErrorFormulario("Revisa los servicios de la cotización.");
  }
  if (!Array.isArray(capturadas) || capturadas.length < 1 || capturadas.length > 50) {
    throw new ErrorFormulario("Agrega entre 1 y 50 líneas.");
  }

  const catalogo = await db.servicio.findMany({
    where: { activo: true, id: { in: capturadas.flatMap((fila) => Number.isInteger(fila?.servicioId) ? [fila.servicioId] : []) } },
    include: { responsable: { select: { nombre: true } } },
  });
  const lineas = capturadas.map((fila, orden): Prisma.LineaCreateWithoutVersionInput => {
    if (!fila || typeof fila !== "object") throw new ErrorFormulario("Revisa la línea " + (orden + 1) + ".");
    const guardada = anterior?.lineas.find((linea) => linea.id === fila.id && linea.servicioId === fila.servicioId);
    const servicio = catalogo.find((item) => item.id === fila.servicioId);
    if (fila.servicioId !== null && !servicio && !guardada) {
      throw new ErrorFormulario("Un servicio dejó de estar disponible. Retíralo y selecciona otro.");
    }
    if (!guardada && servicio && (
      fila.minimo !== servicio.minimo || fila.maximo !== servicio.maximo
      || (servicio.precioBase !== null && fila.precioBase !== String(servicio.precioBase))
    )) throw new ErrorFormulario("Cambió un precio o rango del catálogo. Recarga para revisar los valores nuevos.");

    const libre = fila.servicioId === null;
    const descripcion = libre
      ? texto(fila.descripcion, "descripción de la línea " + (orden + 1), 100)
      : guardada?.descripcion ?? servicio!.nombre;
    const precioCobrado = entero(fila.precioCobrado, "el precio cobrado de " + descripcion, MAX_PRECIO);
    const minimo = guardada ? guardada.minimo : servicio?.minimo ?? null;
    const maximo = guardada ? guardada.maximo : servicio?.maximo ?? null;

    // Los valores de una línea de catálogo existente quedan congelados con esa versión.
    const precioBase = libre ? null : guardada?.precioBase ?? servicio?.precioBase
      ?? entero(fila.precioBase, "el precio base de " + descripcion, MAX_PRECIO);
    return {
      orden, descripcion, precioBase, precioCobrado, minimo, maximo,
      cantidad: entero(fila.cantidad, "la cantidad de " + descripcion, MAX_CANTIDAD, 1),
      unidad: libre ? texto(fila.unidad, "unidad de " + descripcion, 30) : guardada?.unidad ?? servicio!.unidad,
      incluye: libre ? texto(fila.incluye, "qué incluye " + descripcion, 800) : guardada?.incluye ?? servicio!.incluye,
      responsableId: guardada ? guardada.responsableId : servicio?.responsableId ?? null,
      responsable: guardada ? guardada.responsable : servicio?.responsable?.nombre ?? null,
      fueraDeRango: excedeRango(precioCobrado, minimo, maximo),
      servicio: libre ? undefined : { connect: { id: fila.servicioId } },
    };
  });

  const descuento = entero(form.get("descuento"), "el descuento", MAX_PRECIO);
  const anticipo = entero(form.get("anticipo"), "el anticipo", MAX_PRECIO);
  const { total, saldo } = calcularTotales(lineas, descuento, anticipo);
  if (total < 0) throw new ErrorFormulario("El descuento supera el subtotal.");
  if (saldo < 0) throw new ErrorFormulario("El anticipo supera el total.");
  const estimacion = evaluar(capturadas, catalogo, total);
  if (form.get("operacion") === "emitir" && total <= estimacion.costo) {
    throw new ErrorFormulario("El precio no deja ganancia sobre los costos conocidos. Revisa los precios o guarda un borrador.");
  }
  const costoEstimado = estimacion.faltan ? null : estimacion.costo;
  return { cabecera: { costoEstimado, cliente, telefono, fechaEvento: fechaEvento || null, lugar, vigencia, descuento, anticipo }, lineas };
}
