import { evaluar } from "./costos";
import { flujoEventos, margenObjetivo } from "./negocio";
import { costoDesdeCatalogo, estimarPresupuesto, extrasVacios, leerPresupuesto, type EdicionCosto } from "./presupuesto";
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

const servicioVisible = {
  id:true,nombre:true,categoria:true,unidad:true,incluye:true,precioBase:true,minimo:true,maximo:true,ejemplo:true,
} as const satisfies Prisma.ServicioSelect;

export async function serviciosParaCotizar(admin: boolean) {
  const consulta = { where:{activo:true}, orderBy:[{categoria:"asc"},{nombre:"asc"}] } satisfies Prisma.ServicioFindManyArgs;
  return admin
    ? db.servicio.findMany({...consulta, select:{...servicioVisible,costoUnidad:true,horas:true,personas:true,tarifa:true,responsableId:true}})
    : db.servicio.findMany({...consulta, select:servicioVisible});
}

export function versionParaCotizar(version: VersionCompleta & { trasladoAntesMin?: number; trasladoDespuesMin?: number }, admin: boolean) {
  const { id, revision, cliente, telefono, fechaEvento, montajeEvento, desmontajeEvento, lugar, vigencia, descuento, anticipo } = version;
  return {id,revision,cliente,telefono,fechaEvento,montajeEvento,desmontajeEvento,lugar,vigencia,descuento,anticipo,
    trasladoAntesMin:version.trasladoAntesMin??0,trasladoDespuesMin:version.trasladoDespuesMin??0,
    ...(admin ? {presupuestoInterno:version.presupuestoInterno} : {}),
    lineas:version.lineas.map(({id,servicioId,descripcion,unidad,incluye,cantidad,precioBase,precioCobrado,minimo,maximo}) =>
      ({id,servicioId,descripcion,unidad,incluye,cantidad,precioBase,precioCobrado,minimo,maximo})),
  };
}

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

export async function leerCotizacion(form: FormData, anterior: VersionCompleta | null, admin = false) {
  const cliente = texto(form.get("cliente"), "cliente", 100);
  const telefono = normalizarTelefono(texto(form.get("telefono"), "teléfono", 40));
  const fechaEvento = texto(form.get("fechaEvento"), "fecha del evento", 16, true);
  const montajeEvento = texto(String(form.get("montajeEvento") ?? ""), "montaje", 16, true);
  const desmontajeEvento = texto(String(form.get("desmontajeEvento") ?? ""), "desmontaje", 16, true);
  if ((montajeEvento && (!validarFecha(montajeEvento, true) || !fechaEvento || montajeEvento > fechaEvento)) ||
      (desmontajeEvento && (!validarFecha(desmontajeEvento, true) || !fechaEvento || desmontajeEvento < fechaEvento))) {
    throw new ErrorFormulario("El montaje debe ser antes de la fiesta y el desmontaje después. Revisa si cambia el día.");
  }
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
  const vistas = new Set<number>();
  const lineas = capturadas.map((fila, orden): Prisma.LineaCreateWithoutVersionInput => {
    if (!fila || typeof fila !== "object") throw new ErrorFormulario("Revisa la línea " + (orden + 1) + ".");
    const guardada = anterior?.lineas.find((linea) => linea.id === fila.id && linea.servicioId === fila.servicioId);
    if (fila.id !== undefined && (!guardada || vistas.has(guardada.id))) {
      throw new ErrorFormulario("Una línea guardada cambió. Recarga y vuelve a intentar.");
    }
    if (guardada) vistas.add(guardada.id);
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
      incluye: texto(fila.incluye ?? guardada?.incluye ?? servicio?.incluye, "qué incluye " + descripcion, 800),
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
  const emitir = form.get("operacion") === "emitir";
  if (flujoEventos()) {
    const trasladoAntesMin = entero(String(form.get("trasladoAntesMin") ?? "0"), "los minutos de traslado de ida", 720);
    const trasladoDespuesMin = entero(String(form.get("trasladoDespuesMin") ?? "0"), "los minutos de traslado de regreso", 720);
    const anteriorPrivado = leerPresupuesto(anterior?.presupuestoInterno);
    const porLineaGuardada = new Map(anterior?.lineas.map((linea, i) => [linea.id, {
      servicioId: linea.servicioId, edicion: anteriorPrivado?.ediciones[i],
    }]));
    let entrada: { ediciones?: unknown[]; extras?: Record<string, unknown> } = {};
    if (admin) {
      try { entrada = JSON.parse(String(form.get("costeo") || "{}")); } catch {
        throw new ErrorFormulario("No pudimos leer los costos de la fiesta.");
      }
      if (!entrada || typeof entrada !== "object" || (entrada.ediciones && !Array.isArray(entrada.ediciones))) {
        throw new ErrorFormulario("Revisa el presupuesto de la fiesta.");
      }
    }
    // Una línea guardada tiene prioridad sobre el costo vigente del catálogo. No se acepta costeo del cliente TIA.
    const validarCosto = (v: unknown, max: number) => {
      if (v === "" || v === undefined) return "";
      if (!admin) {
        const n = typeof v === "number" || (typeof v === "string" && /^\d+$/.test(v)) ? Number(v) : NaN;
        return Number.isSafeInteger(n) && n >= 0 && n <= max ? String(n) : "";
      }
      return String(entero(v, "el costo o personal indicado", max));
    };
    const ediciones = lineas.map((_, i):EdicionCosto => {
      const fila = capturadas[i];
      const anteriorLinea = porLineaGuardada.get(fila.id);
      const guardado = anteriorLinea && anteriorLinea.servicioId === fila.servicioId ? anteriorLinea.edicion : undefined;
      const base = guardado ?? costoDesdeCatalogo(catalogo.find(s=>s.id===fila.servicioId));
      const k = admin ? entrada.ediciones?.[i] : undefined;
      const e = k && typeof k === "object" ? { ...base, ...k } as EdicionCosto : base;
      return {unidad:validarCosto(e.unidad,MAX_PRECIO), personas:validarCosto(e.personas,100),
        bloques:validarCosto(e.bloques,500), tarifa:validarCosto(e.tarifa,MAX_PRECIO),
        frecuencia:e.frecuencia === "jornada" ? "jornada" : "hora",
        responsable:admin && e.responsable !== undefined && e.responsable !== ""
          ? String(entero(e.responsable,"el responsable",2_147_483_647,1))
          : admin ? e.responsable : (lineas[i].responsableId == null ? undefined : String(lineas[i].responsableId))};
    });
    if (admin) {
      const responsables=await db.usuario.findMany({where:{
        id:{in:[...new Set(ediciones.map(e=>Number(e.responsable)).filter(x=>x>0))]},rol:"RESPONSABLE",activo:true,
      },select:{id:true,nombre:true}});
      ediciones.forEach((e,i)=>{
        if(e.responsable===undefined) return;
        const persona=responsables.find(r=>r.id===Number(e.responsable));
        if(e.responsable!=="" && !persona) throw new ErrorFormulario("Un responsable ya no está activo. Elige otro para esa línea.");
        lineas[i].responsableId=persona?.id??null;
        lineas[i].responsable=persona?.nombre??null;
      });
    }
    const extrasAnteriores = anteriorPrivado?.extras ?? extrasVacios;
    const extras = {
      transporte: validarCosto(entrada.extras?.transporte ?? extrasAnteriores.transporte, MAX_PRECIO),
      equipo: validarCosto(entrada.extras?.equipo ?? extrasAnteriores.equipo, MAX_PRECIO),
      otros: validarCosto(entrada.extras?.otros ?? extrasAnteriores.otros, MAX_PRECIO),
      colchon: validarCosto(entrada.extras?.colchon ?? extrasAnteriores.colchon, MAX_PRECIO),
    };
    const margen = margenObjetivo() ?? 20;
    const p = estimarPresupuesto(lineas.map((l,i)=>({
      clave:capturadas[i].servicioId ? "s"+capturadas[i].servicioId : "l"+i, nombre:l.descripcion,
      cantidad:l.cantidad, precio:l.precioCobrado, costo:ediciones[i],
    })),extras,descuento,margen);
    if (emitir) {
      if (!fechaEvento || !lugar) throw new ErrorFormulario("Para emitir con equipo indica la fecha, hora y lugar de la fiesta.");
      if (fechaEvento <= new Date(Date.now()-5*60*60*1000).toISOString().slice(0,16)) throw new ErrorFormulario("La fecha del evento tiene que ser futura.");
      if (lineas.some((l,i)=>!l.responsableId && (Number(ediciones[i].personas)>0 || capturadas[i].servicioId !== null && /sonido|decoraci[oó]n|flores|luces|fotograf[ií]a/i.test(l.descripcion)))) {
        throw new ErrorFormulario("Asigna un responsable en el catálogo para los servicios que requieren aviso.");
      }
      if (p.total > MAX_PRECIO) throw new ErrorFormulario("El total supera el límite permitido por fiesta.");
    }
    return {cabecera:{costoEstimado:p.completo&&p.costo<=MAX_PRECIO?p.costo:null,presupuestoInterno:JSON.stringify({...p,ediciones,extras}),
      cliente,telefono,fechaEvento:fechaEvento||null,montajeEvento:montajeEvento||null,desmontajeEvento:desmontajeEvento||null,trasladoAntesMin,trasladoDespuesMin,
      lugar,vigencia,descuento,anticipo},lineas};
  }
  const estimacion = evaluar(capturadas, catalogo, total);
  const costoEstimado = estimacion.faltan || estimacion.costo > MAX_PRECIO ? null : estimacion.costo;
  return { cabecera: { costoEstimado, cliente, telefono, fechaEvento: fechaEvento || null, lugar, vigencia, descuento, anticipo }, lineas };
}
