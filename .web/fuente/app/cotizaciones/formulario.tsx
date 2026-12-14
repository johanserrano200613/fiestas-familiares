"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import type { Linea, Servicio, Version } from "../../generated/prisma/client";
import { calcularTotales, cop, fechaColombia, MAX_PRECIO } from "../../lib/formato";
import { guardarCotizacion } from "./acciones";
import { evaluar, ventaObjetivo } from "../../lib/costos";
import { CampoDinero } from "./campo-dinero";
import { guardadoPendiente, prefijoBorrador } from "./borrador-local";
import { EditorLinea } from "./linea-editor";

type ServicioCotizable = Pick<Servicio, "costoUnidad" | "horas" | "personas" | "tarifa" | "id" | "nombre" | "categoria" | "unidad" | "incluye" | "precioBase" | "minimo" | "maximo" | "ejemplo"> & {desde?:boolean; encapsulado?:boolean; recomendado?:boolean};
export type LineaFormulario = {
  clave: number;
  id?: number;
  servicioId: number | null;
  descripcion: string;
  unidad: string;
  incluye: string;
  precioBase: string;
  precioCobrado: string;
  cantidad: string;
  minimo: number | null;
  maximo: number | null;
  ejemplo: boolean;
  baseCatalogo?: number | null;
};

type Plantilla = { id: number; nombre: string; lineas: { servicioId: number; cantidad: number }[] };

function prepararLinea(clave: number, servicio?: ServicioCotizable, cantidad = 1): LineaFormulario {
  const precio = servicio?.precioBase?.toString() ?? "";
  return {
    clave, servicioId: servicio?.id ?? null, descripcion: servicio?.nombre ?? "",
    unidad: servicio?.unidad ?? "", incluye: servicio?.incluye ?? "",
    precioBase: precio, precioCobrado: servicio?.desde ? "" : precio, cantidad: String(cantidad),
    minimo: servicio?.minimo ?? null, maximo: servicio?.maximo ?? null,
    ejemplo: servicio?.ejemplo ?? false, baseCatalogo: servicio?.precioBase,
  };
}

function prepararBusqueda(texto: string) {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es-CO");
}

export function FormularioCotizacion({ margen, servicios, plantillas = [], version, vigenciaInicial, usuarioId, revisionNegocio }: {
  margen:number | null;
  servicios: ServicioCotizable[];
  plantillas?: Plantilla[];
  usuarioId: number; revisionNegocio:number;
  version?: Version & { lineas: Linea[] };
  vigenciaInicial?: string;
}) {
  const [lineas, cambiarLineas] = useState<LineaFormulario[]>(() =>
    version?.lineas.map((linea, clave) => ({
      ...linea, clave, cantidad: String(linea.cantidad), precioCobrado: String(linea.precioCobrado),
      precioBase: linea.precioBase === null ? "" : String(linea.precioBase),
      baseCatalogo: servicios.find((servicio) => servicio.id === linea.servicioId)?.precioBase,
      ejemplo: servicios.some((servicio) => servicio.id === linea.servicioId && servicio.ejemplo),
    })) ?? [],
  );
  const siguienteClave = useRef(lineas.length);
  const [paso, cambiarPaso] = useState<"armar" | "cerrar">("armar");
  const pasoActivo = useRef<HTMLHeadingElement>(null);
  const [busqueda, buscar] = useState("");
  const [categoria, cambiarCategoria] = useState<string | null>(null);
  const [cliente, cambiarCliente] = useState(version?.cliente ?? "");
  const [telefono, cambiarTelefono] = useState(version?.telefono?.replace(/^57/,"") ?? "");
  const [fechaEvento, cambiarFechaEvento] = useState(version?.fechaEvento ?? "");
  const [lugar, cambiarLugar] = useState(version?.lugar ?? "");
  const [vigencia, cambiarVigencia] = useState(version?.vigencia ?? vigenciaInicial ?? "");
  const [descuento, cambiarDescuento] = useState(String(version?.descuento ?? 0));
  const [anticipo, cambiarAnticipo] = useState(String(version?.anticipo ?? 0));
  const [error, guardar, pendiente] = useActionState(async (anterior: string, datos: FormData) => {
    const resultado = await guardarCotizacion(version?.id ?? null, revisionNegocio, anterior, datos);
    if (resultado) try { sessionStorage.removeItem(guardadoPendiente); } catch { /* Almacenamiento opcional. */ }
    return resultado;
  }, "");
  const [avisoPlantilla, mostrarAvisoPlantilla] = useState("");
  const [quitada, guardarQuitada] = useState<{linea:LineaFormulario, indice:number}|null>(null);
  const [panel, mostrarPanel] = useState(false);
  const [abiertas, cambiarAbiertas] = useState<number[]>([]);
  const [listo, activarGuardado] = useState(false);
  const claveBorrador = prefijoBorrador + usuarioId + ":" + (version?.id ?? "nueva") + ":" + "local";
  const datosLocales = { lineas, paso, cliente, telefono, fechaEvento, lugar, vigencia, descuento, anticipo };
  const contenido = JSON.stringify(datosLocales);
  const inicial = useRef(contenido);
  const [oferta, ofrecer] = useState<{ fecha: string; datos: typeof datosLocales } | null>(null);
  const [retomado, marcarRetomado] = useState(false);

  useEffect(() => {
    try {
      const encontrado = JSON.parse(sessionStorage.getItem(claveBorrador) ?? "null");
      if (Array.isArray(encontrado?.datos?.lineas) && !Number.isNaN(Date.parse(encontrado.fecha))) {
        ofrecer(encontrado);
        return;
      }
    } catch { /* El navegador puede bloquear el almacenamiento. */ }
    activarGuardado(true);
  }, [claveBorrador]);

  useEffect(() => {
    if (!listo || pendiente || contenido === inicial.current) return;
    try { sessionStorage.setItem(claveBorrador, JSON.stringify({ fecha: new Date().toISOString(), datos: JSON.parse(contenido) })); }
    catch { /* El formulario funciona aunque el almacenamiento esté bloqueado. */ }
  }, [claveBorrador, contenido, listo, pendiente]);

  useEffect(() => {
    if (!panel) return;
    // Adaptar el panel a la altura real de la barra cuando el total ocupa dos filas.
    const barra = document.querySelector(".barra-cotizacion");
    const panelActual = document.getElementById("agregados");
    const medir = new ResizeObserver(() => {
      if (panelActual && barra) {
        const alto = barra.getBoundingClientRect().height;
        panelActual.style.bottom = alto + "px";
        panelActual.style.maxHeight = "min(76dvh, calc(100dvh - " + (alto+8) + "px))";
      }
    });
    if (barra) medir.observe(barra);
    const previo = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const cerrar = (evento: KeyboardEvent) => { if (evento.key === "Escape") mostrarPanel(false); };
    window.addEventListener("keydown", cerrar);
    return () => {
      window.removeEventListener("keydown", cerrar);
      medir.disconnect(); document.body.style.overflow = previo;
    };
  }, [panel]);

  function resolverBorrador(retomar: boolean) {
    if (!oferta) return;
    if (retomar) {
      const datos = oferta.datos;
      cambiarLineas(datos.lineas);
      siguienteClave.current = Math.max(-1, ...datos.lineas.map((linea) => linea.clave)) + 1;
      cambiarCliente(datos.cliente); cambiarTelefono(datos.telefono);
      cambiarFechaEvento(datos.fechaEvento); cambiarLugar(datos.lugar); cambiarVigencia(datos.vigencia);
      cambiarDescuento(datos.descuento); cambiarAnticipo(datos.anticipo);
      cambiarPaso(datos.paso);
      marcarRetomado(true);
    } else {
      try { sessionStorage.removeItem(claveBorrador); } catch { /* Almacenamiento opcional. */ }
    }
    ofrecer(null);
    activarGuardado(true);
  }

  function cambiosCatalogo(filas: LineaFormulario[]) {
    return filas.flatMap((linea) => {
      if (linea.servicioId === null) return [];
      const actual = servicios.find((servicio) => servicio.id === linea.servicioId);
      if (!actual) return [];
      const base = actual.precioBase === null ? "" : String(actual.precioBase);
      const cambioBase = linea.baseCatalogo !== undefined
        ? actual.precioBase !== linea.baseCatalogo
        : actual.precioBase !== null && base !== linea.precioBase;
      const cambioRango = actual.minimo !== linea.minimo || actual.maximo !== linea.maximo;
      return cambioBase || cambioRango ? [{ linea, actual, base, cambioBase, cambioRango }] : [];
    });
  }

  const cambios = cambiosCatalogo(oferta?.datos.lineas ?? lineas);
  const pendientes = lineas.filter((linea) => {
    if (!linea.incluye.trim() || !linea.cantidad || Number(linea.cantidad)<1 || linea.precioCobrado === "") return true;
    if (linea.servicioId === null) return ![linea.descripcion, linea.unidad, linea.incluye].every((valor) => valor.trim());
    return linea.precioBase === "";
  });

  const categorias = [...new Set(servicios.map((servicio) => servicio.categoria))];
  const consulta = prepararBusqueda(busqueda.trim());
  const visibles = servicios.filter((servicio) =>
    (categoria === null || servicio.categoria === categoria)
    && prepararBusqueda(servicio.nombre + " " + servicio.categoria).includes(consulta),
  );
  const totales = calcularTotales(lineas.map((linea) => ({
    cantidad: Number(linea.cantidad), precioCobrado: Number(linea.precioCobrado),
  })), Number(descuento), Number(anticipo));

  function irAlPaso(siguiente: "armar" | "cerrar") {
    cambiarPaso(siguiente);
    requestAnimationFrame(() => pasoActivo.current?.focus());
  }

  function agregar(servicio?: ServicioCotizable) {
    const clave = siguienteClave.current++;
    cambiarLineas((actuales) => actuales.length >= 50 ? actuales : [...actuales, prepararLinea(clave, servicio)]);
    if (lineas.length < 50) {
      requestAnimationFrame(()=>document.getElementById("linea-"+clave)?.scrollIntoView({block:"start"}));
      cambiarAbiertas([clave]);
      mostrarPanel(true);
    }
  }

  function aplicarPlantilla(plantilla: Plantilla) {
    const disponibles = plantilla.lineas.flatMap(({ servicioId, cantidad }) => {
      const servicio = servicios.find((item) => item.id === servicioId);
      return servicio ? [{ servicio, cantidad }] : [];
    });
    if (!disponibles.length) {
      mostrarAvisoPlantilla("Los servicios de esta plantilla ya no están disponibles.");
      return;
    }
    if (lineas.length + disponibles.length > 50) {
      mostrarAvisoPlantilla("La plantilla supera el máximo de 50 líneas para esta cotización.");
      return;
    }
    const nuevas = disponibles.map(({ servicio, cantidad }) => prepararLinea(siguienteClave.current++, servicio, cantidad));
    cambiarLineas((actuales) => [...actuales, ...nuevas]);
    mostrarAvisoPlantilla(disponibles.length < plantilla.lineas.length
      ? "Plantilla agregada. Se omitieron los servicios fuera del catálogo."
      : "Plantilla agregada con los precios del catálogo.");
    const sinPrecio = nuevas.filter((linea) => !linea.precioCobrado);
    if (sinPrecio.length) {
      cambiarAbiertas((actuales) => [...actuales, ...sinPrecio.map((linea) => linea.clave)]);
      mostrarPanel(true);
    }
  }

  function editar(clave: number, cambios: Partial<LineaFormulario>) {
    cambiarLineas((actuales) => actuales.map((linea) => linea.clave === clave ? { ...linea, ...cambios } : linea));
  }

  const analisis = evaluar(lineas, servicios, totales.total);
  const objetivo = margen && !analisis.faltan ? ventaObjetivo(analisis.costo,margen) : null;
  return (
    <form className={paso === "armar" ? "space-y-4 pb-28" : "space-y-4"} onSubmit={(evento) => {
      evento.preventDefault();
      if (paso === "armar") {
        if (pendientes.length) {
          cambiarAbiertas(pendientes.map((linea) => linea.clave));
          mostrarPanel(true);
        } else if (lineas.length) {
          mostrarPanel(false);
          irAlPaso("cerrar");
        }
        return;
      }
      const boton = (evento.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      const datos = new FormData(evento.currentTarget);
      datos.set("operacion", boton?.value ?? "guardar");
      datos.set("lineas", JSON.stringify(lineas));
      datos.set("descuento", descuento);
      datos.set("anticipo", anticipo);
      try {
        sessionStorage.setItem(guardadoPendiente, JSON.stringify({
          clave: claveBorrador, contenido: sessionStorage.getItem(claveBorrador),
          id: version?.id ?? null, revision: revisionNegocio,
        }));
      } catch { /* Almacenamiento opcional. */ }
      startTransition(() => guardar(datos));
    }}>
      {oferta && <section className="panel space-y-3" aria-label="Borrador local encontrado">
        <p>Tienes una cotización sin guardar del {new Intl.DateTimeFormat("es-CO", {
          dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota",
        }).format(new Date(oferta.fecha))}.</p>
        <p>Este borrador solo está en este dispositivo. Toca Guardar borrador para conservarlo.</p>
        <div className="flex flex-wrap gap-2">
          <button className="boton" type="button" onClick={() => resolverBorrador(true)}>Retomar</button>
          <button className="secundario" type="button" onClick={() => resolverBorrador(false)}>Descartar</button>
        </div>
      </section>}
      {(oferta || retomado) && cambios.length > 0 && <section className="aviso space-y-2" aria-label="Cambios en el catálogo">
        <p>El catálogo cambió desde el borrador.</p>
        {cambios.map(({ linea, actual, base, cambioBase, cambioRango }) => <div key={linea.clave}>
          <p>{linea.descripcion}{cambioBase && `: base guardada ${linea.precioBase ? cop(Number(linea.precioBase)) : "por acordar"} · base actual ${base === "" ? "por acordar" : cop(Number(base))}`}{cambioRango && " · rango actualizado"}</p>
          {!oferta && !linea.id && <button type="button" className="secundario" onClick={() => editar(linea.clave, {
            precioBase: actual.precioBase === null ? linea.precioBase : base,
            minimo: actual.minimo, maximo: actual.maximo, baseCatalogo: actual.precioBase,
          })}>Actualizar referencia del catálogo</button>}
        </div>)}
      </section>}
      {!oferta && <>
      <ol aria-label="Pasos de la cotización" className="flex gap-2">
        <li className={paso === "armar" ? "etiqueta bg-carbon text-white" : "etiqueta border border-contorno"} aria-current={paso === "armar" ? "step" : undefined}>1. Armar</li>
        <li className={paso === "cerrar" ? "etiqueta bg-carbon text-white" : "etiqueta border border-contorno"} aria-current={paso === "cerrar" ? "step" : undefined}>2. Cerrar</li>
      </ol>

      {paso === "armar" ? <>
        <div>
          <section className="panel min-w-0 space-y-4">
            <h2 ref={pasoActivo} tabIndex={-1} className="subtitulo">Catálogo</h2>
            <label><span className="sr-only">Buscar servicio</span><input type="search" placeholder="Buscar por nombre o categoría" value={busqueda} onChange={(e) => buscar(e.target.value)} /></label>
            <div role="group" aria-label="Categorías" className="flex max-w-full gap-2 overflow-x-auto px-1 py-1 md:flex-wrap">
              {[null, ...categorias].map((opcion) => (
                <button key={opcion ?? "todas"} type="button" aria-pressed={categoria === opcion}
                  className={`shrink-0 whitespace-nowrap ${categoria === opcion ? "boton" : "secundario"}`}
                  onClick={() => cambiarCategoria(opcion)}>{opcion ?? "Todas"}</button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="enlace min-h-12 text-base" disabled={lineas.length >= 50} onClick={() => agregar()}><span aria-hidden="true">+</span> Agregar línea libre</button>

            </div>
            {plantillas.length > 0 && <details className="rounded-2xl border border-contorno px-3">
              <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Usar plantilla</summary>
              <ul className="grid gap-2 pb-3 sm:grid-cols-2">
                {plantillas.map((plantilla) => <li key={plantilla.id}>
                  <button type="button" className="secundario w-full break-words"
                    onClick={() => aplicarPlantilla(plantilla)}>{plantilla.nombre}</button>
                </li>)}
              </ul>
            </details>}
            {avisoPlantilla && <p role="status">{avisoPlantilla}</p>}
            {lineas.length >= 50 && <p className="aviso">Llegaste al máximo de 50 líneas.</p>}
            {visibles.length === 0 && <p className="text-piedra">No hay servicios que coincidan con la búsqueda.</p>}
            <ul className="grid gap-2 lg:grid-cols-2">
              {visibles.map((servicio) => <li key={servicio.id} className="min-w-0">
                <button type="button" disabled={lineas.length >= 50} onClick={() => agregar(servicio)}
                  className="flex min-h-20 w-full items-center justify-between gap-2 rounded-2xl border border-contorno bg-papel p-3 text-left hover:border-musgo hover:bg-menta disabled:opacity-50">
                  {servicio.encapsulado&&<img src="/happy-day/encapsulado.jpg" alt="" width="68" height="78" style={{width:68,height:78,objectFit:"cover",borderRadius:12,flexShrink:0}}/>}
                  <span className="grid min-w-0 gap-1" style={{flex:1}}>
                    {servicio.recomendado&&<strong className="text-terracota">★ Más usado</strong>}
                    <span className="break-words font-semibold">{servicio.nombre}</span>
                    <span className="font-medium text-terracota tabular-nums">{servicio.precioBase === null ? "Precio por acordar" : (servicio.desde ? "Desde " : "") + cop(servicio.precioBase) + " / " + servicio.unidad}</span>

                  </span>
                  <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-menta text-xl text-musgo">+</span>
                </button>
              </li>)}
            </ul>
          </section>
        </div>
        {panel && <section id="agregados" className="fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-h-[70dvh] max-w-xl flex-col rounded-t-2xl border border-contorno bg-papel px-3 pt-2" aria-label="Agregados a la cotización">
            <div className="flex shrink-0 items-center justify-between">
              <h2 className="subtitulo">Agregados</h2>
              <button type="button" className="secundario min-w-12" onClick={() => mostrarPanel(false)} aria-label="Cerrar agregados">Listo</button>
            </div>
            {quitada && lineas.length<50 && <div className="recuperar" role="status"><span>Se quitó {quitada.linea.descripcion || "la línea"}</span>
              <button className="enlace" type="button" onClick={()=>{
                const copia=[...lineas]; copia.splice(quitada.indice,0,quitada.linea);
                cambiarLineas(copia); guardarQuitada(null)
              }}>Deshacer</button></div>}
            <p className="sr-only" role="status">{lineas.length} {lineas.length === 1 ? "línea agregada" : "líneas agregadas"}</p>
            {lineas.length === 0 && <p className="mt-3 text-piedra">Toca un servicio para agregarlo.</p>}
            <ul className="min-h-0 overflow-y-auto overscroll-contain divide-y divide-contorno">
              {lineas.map((linea, indice) => (
                <li key={linea.clave} id={`linea-${linea.clave}`} className="min-w-0">
                  <EditorLinea linea={linea} indice={indice} incompleta={pendientes.includes(linea)}
                    pedirBase={linea.servicioId !== null && !linea.id && servicios.some((servicio) => servicio.id === linea.servicioId && servicio.precioBase === null)}
                    abierto={abiertas.includes(linea.clave)}
                    alternar={() => cambiarAbiertas((actuales) => actuales.includes(linea.clave) ? actuales.filter((clave) => clave !== linea.clave) : [...actuales, linea.clave])}
                    editar={(cambios) => editar(linea.clave, cambios)}
                    quitar={() => {guardarQuitada({linea,indice}); cambiarLineas((actuales) => actuales.filter((item) => item.clave !== linea.clave))}} />
                </li>
              ))}
            </ul>
          </section>}
        <div className="barra-cotizacion fixed inset-x-0 bottom-0 z-40 border-t border-contorno bg-crema pt-2">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-1.5 px-2 sm:gap-3 sm:px-8">
            <div className="min-w-0">
              <p className="text-piedra">Total</p>
              <output className="block text-base font-semibold leading-tight tabular-nums whitespace-nowrap sm:precio" aria-label="Total de la cotización">{cop(totales.total)}</output>
            </div>
            <button type="button" className="secundario shrink-0 px-2!" aria-expanded={panel} onClick={() => mostrarPanel(!panel)}>Agregados ({lineas.length})</button>
            <button type="submit" className="boton shrink-0 px-3!" disabled={!lineas.length}>Siguiente </button>
          </div>
        </div>
      </> : <div className="grid gap-4 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:items-start">
        <fieldset disabled={pendiente} className="panel min-w-0 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 ref={pasoActivo} tabIndex={-1} className="subtitulo">{usuarioId===1?"Cliente y pedido":"Cliente y evento"}</h2>
            <button type="button" className="secundario" onClick={() => irAlPaso("armar")}>Volver a Armar</button>
          </div>
          <p className="text-piedra">Escribe el celular que recibirá la cotización. No aparecerá en el PDF.</p>
          <div className="grid gap-3 lg:grid-cols-2">
            <label>Nombre del cliente<input name="cliente" required maxLength={100} value={cliente} onChange={(e) => cambiarCliente(e.target.value)} /></label>
            <label>WhatsApp del destinatario<input name="telefono" type="tel" placeholder="300 123 4567" maxLength={40} value={telefono} onChange={(e) => cambiarTelefono(e.target.value)} /></label>
            <label>{usuarioId===1?"Entrega del pedido":"Fecha del evento"} · {fechaEvento?"Cambiar fecha":"Por acordar"}
            <input name="fechaEvento" type="datetime-local" value={fechaEvento} onChange={(e) => cambiarFechaEvento(e.target.value)} /></label>
          </div>
          <p className="text-piedra">{vigencia === vigenciaInicial ? "Válida 7 días" : vigencia ? `Válida hasta el ${fechaColombia(vigencia)}` : "Vigencia pendiente"}</p>
          <details>
            <summary className="enlace flex min-h-12 items-center">Más datos</summary>
            <label>{usuarioId===1?"Lugar de entrega":"Lugar del evento"} (opcional)<input name="lugar" maxLength={200} value={lugar} onChange={(e) => cambiarLugar(e.target.value)} /></label>
            <label>Válida hasta<input name="vigencia" type="date" value={vigencia} onChange={(e) => cambiarVigencia(e.target.value)} /></label>
          </details>
          <div className="grid gap-3 border-t border-contorno pt-4 lg:grid-cols-2">
            <CampoDinero etiqueta="Descuento (COP)" valor={descuento} cambiar={cambiarDescuento} />
            <CampoDinero etiqueta="Anticipo solicitado (COP)" valor={anticipo} cambiar={cambiarAnticipo} />
            <div role="group" aria-label="Atajos de anticipo" className="flex flex-wrap gap-2 lg:col-span-2">
              {[25, 50, 75].map((porcentaje) => {
                const sugerido = Math.round(totales.total * porcentaje / 100);
                return <button key={porcentaje} type="button" className="secundario" disabled={sugerido < 0 || sugerido > MAX_PRECIO}
                  aria-label={`Anticipo del ${porcentaje} %`} onClick={() => cambiarAnticipo(String(sugerido))}>{porcentaje} %</button>;
              })}
            </div>
          </div>
        </fieldset>
        <section className="panel min-w-0 space-y-4 bg-papel">
          <h2 className="subtitulo">Resumen</h2>
          <dl className="space-y-2 tabular-nums">
            <div className="flex justify-between gap-2"><dt>Subtotal</dt><dd>{cop(totales.subtotal)}</dd></div>
            <div className="flex justify-between gap-2"><dt>Descuento</dt><dd>{cop(Number(descuento))}</dd></div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-contorno pt-3"><dt className="font-semibold">Total</dt><dd className="precio">{cop(totales.total)}</dd></div>
            <div className="flex justify-between gap-2"><dt>Saldo previsto</dt><dd>{cop(totales.saldo)}</dd></div>
          </dl>
          <details>
            <summary className="flex min-h-12 items-center font-semibold text-musgo">
              {analisis.utilidad <= 0 ? "⚠ Revisar precio" : analisis.faltan ? "⚠ Costos incompletos" : objetivo && objetivo>totales.total ? "⚠ Revisar margen" : "Ver margen privado"} ▾
            </summary>
            <p>Solo para ti · {analisis.jornadas} horas de trabajo en total</p>
            <p>Costo conocido {cop(analisis.costo)}</p>
            {analisis.faltan ? <p>Faltan costos de catálogo o líneas libres. No se puede asegurar la ganancia.</p> :
              <p>Resultado estimado {cop(analisis.utilidad)} {analisis.margen && " · "+analisis.margen+" %"}</p>}
            {objetivo !== null && <p>Venta para un margen del {margen} % · {cop(objetivo)}</p>}
            {objetivo !== null && objetivo>totales.total && <p>Faltan {cop(objetivo-totales.total)} para tu meta.</p>}
            <p>Incluye materiales, transporte y gastos proporcionales en el costo unitario. El anticipo no aumenta la ganancia.</p>
          </details>
          {error && <p role="alert" className="error">{error}</p>}
          <div className="grid gap-2">
            {usuarioId===2&&lineas.some(l=>l.ejemplo)&&<p className="aviso">Solo borrador. En Catálogo actualiza los precios y desmarca «Precio de ejemplo».</p>}
            <button className="boton" disabled={pendiente||usuarioId===2&&lineas.some(l=>l.ejemplo)} value="whatsapp">{pendiente ? "Preparando…" : "Enviar por WhatsApp"}</button>
            <details><summary className="secundario">Más opciones</summary>
            <button className="secundario" disabled={pendiente||usuarioId===2&&lineas.some(l=>l.ejemplo)} value="emitir">Emitir sin enviar</button>
            <button className="secundario" disabled={pendiente} value="guardar">Guardar borrador</button></details>
          </div>
        </section>
      </div>}
      </>}
    </form>
  );
}
