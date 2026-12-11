"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import type { Linea, Servicio, Version } from "../../generated/prisma/client";
import { calcularTotales, cop, MAX_PRECIO } from "../../lib/formato";
import { guardarCotizacion } from "./acciones";
import { CampoDinero } from "./campo-dinero";
import { EditorLinea } from "./linea-editor";

type ServicioCotizable = Pick<Servicio, "id" | "nombre" | "categoria" | "unidad" | "incluye" | "precioBase" | "minimo" | "maximo" | "ejemplo">;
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
};

function prepararBusqueda(texto: string) {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es-CO");
}

export function FormularioCotizacion({ servicios, version, vigenciaInicial }: {
  servicios: ServicioCotizable[];
  version?: Version & { lineas: Linea[] };
  vigenciaInicial?: string;
}) {
  const [lineas, cambiarLineas] = useState<LineaFormulario[]>(() =>
    version?.lineas.map((linea, clave) => ({
      ...linea, clave, cantidad: String(linea.cantidad), precioCobrado: String(linea.precioCobrado),
      precioBase: linea.precioBase === null ? "" : String(linea.precioBase),
      ejemplo: servicios.some((servicio) => servicio.id === linea.servicioId && servicio.ejemplo),
    })) ?? [],
  );
  const siguienteClave = useRef(lineas.length);
  const [paso, cambiarPaso] = useState<"armar" | "cerrar">("armar");
  const pasoActivo = useRef<HTMLHeadingElement>(null);
  const [busqueda, buscar] = useState("");
  const [categoria, cambiarCategoria] = useState<string | null>(null);
  const [cliente, cambiarCliente] = useState(version?.cliente ?? "");
  const [telefono, cambiarTelefono] = useState(version?.telefono ?? "");
  const [fechaEvento, cambiarFechaEvento] = useState(version?.fechaEvento ?? "");
  const [lugar, cambiarLugar] = useState(version?.lugar ?? "");
  const [vigencia, cambiarVigencia] = useState(version?.vigencia ?? vigenciaInicial ?? "");
  const [descuento, cambiarDescuento] = useState(String(version?.descuento ?? 0));
  const [anticipo, cambiarAnticipo] = useState(String(version?.anticipo ?? 0));
  const [error, guardar, pendiente] = useActionState(guardarCotizacion.bind(null, version?.id ?? null, version?.revision ?? 0), "");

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
    cambiarLineas((actuales) => actuales.length >= 50 ? actuales : [...actuales, {
      clave, servicioId: servicio?.id ?? null, descripcion: servicio?.nombre ?? "",
      unidad: servicio?.unidad ?? "", incluye: servicio?.incluye ?? "",
      precioBase: servicio?.precioBase?.toString() ?? "", precioCobrado: servicio?.precioBase?.toString() ?? "",
      cantidad: "1", minimo: servicio?.minimo ?? null, maximo: servicio?.maximo ?? null,
      ejemplo: servicio?.ejemplo ?? false,
    }]);
    if (!servicio) requestAnimationFrame(() => document.getElementById(`linea-${clave}`)?.querySelector("input")?.focus());
  }

  function editar(clave: number, cambios: Partial<LineaFormulario>) {
    cambiarLineas((actuales) => actuales.map((linea) => linea.clave === clave ? { ...linea, ...cambios } : linea));
  }

  return (
    <form className={paso === "armar" ? "space-y-4 pb-28" : "space-y-4"} onSubmit={(evento) => {
      evento.preventDefault();
      if (paso === "armar") {
        if (lineas.length) irAlPaso("cerrar");
        return;
      }
      const boton = (evento.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      const datos = new FormData(evento.currentTarget);
      datos.set("operacion", boton?.value ?? "guardar");
      datos.set("lineas", JSON.stringify(lineas));
      datos.set("descuento", descuento);
      datos.set("anticipo", anticipo);
      startTransition(() => guardar(datos));
    }}>
      <ol aria-label="Pasos de la cotización" className="flex gap-2">
        <li className={paso === "armar" ? "etiqueta bg-carbon text-white" : "etiqueta border border-contorno"} aria-current={paso === "armar" ? "step" : undefined}>1. Armar</li>
        <li className={paso === "cerrar" ? "etiqueta bg-carbon text-white" : "etiqueta border border-contorno"} aria-current={paso === "cerrar" ? "step" : undefined}>2. Cerrar</li>
      </ol>

      {paso === "armar" ? <>
        <div className="grid gap-4 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:items-start">
          <section className="panel min-w-0 space-y-4">
            <h2 ref={pasoActivo} tabIndex={-1} className="subtitulo">Servicios del catálogo</h2>
            <label>Buscar servicio<input type="search" placeholder="Nombre o categoría" value={busqueda} onChange={(e) => buscar(e.target.value)} /></label>
            <div role="group" aria-label="Categorías" className="flex max-w-full gap-2 overflow-x-auto px-1 py-1 md:flex-wrap">
              {[null, ...categorias].map((opcion) => (
                <button key={opcion ?? "todas"} type="button" aria-pressed={categoria === opcion}
                  className={`shrink-0 whitespace-nowrap ${categoria === opcion ? "boton" : "secundario"}`}
                  onClick={() => cambiarCategoria(opcion)}>{opcion ?? "Todas"}</button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="secundario gap-2" disabled={lineas.length >= 50} onClick={() => agregar()}><span aria-hidden="true">+</span> Agregar línea libre</button>
              {!!lineas.length && <a className="secundario md:hidden" href="#agregados">Ver agregados ({lineas.length})</a>}
            </div>
            {lineas.length >= 50 && <p className="aviso">Llegaste al máximo de 50 líneas.</p>}
            {visibles.length === 0 && <p className="text-piedra">No hay servicios que coincidan con la búsqueda.</p>}
            <ul className="grid gap-2 lg:grid-cols-2">
              {visibles.map((servicio) => <li key={servicio.id} className="min-w-0">
                <button type="button" disabled={lineas.length >= 50} onClick={() => agregar(servicio)}
                  className="flex min-h-20 w-full items-center justify-between gap-2 rounded-2xl border border-contorno bg-papel p-3 text-left hover:border-musgo hover:bg-menta disabled:opacity-50">
                  <span className="grid min-w-0 gap-1">
                    <span className="break-words font-semibold">{servicio.nombre}</span>
                    <span className="font-medium text-terracota tabular-nums">{servicio.precioBase === null ? "Precio por acordar" : cop(servicio.precioBase) + " / " + servicio.unidad}</span>
                    {servicio.ejemplo && <span className="text-base text-piedra">Dato de ejemplo</span>}
                  </span>
                  <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-menta text-xl text-musgo">+</span>
                </button>
              </li>)}
            </ul>
          </section>
          <section id="agregados" className="panel min-w-0 scroll-mt-4 bg-papel" aria-label="Agregados a la cotización">
            <h2 className="subtitulo">Agregados</h2>
            <p className="sr-only" role="status">{lineas.length} {lineas.length === 1 ? "línea agregada" : "líneas agregadas"}</p>
            {lineas.length === 0 && <p className="mt-3 text-piedra">Toca un servicio para agregarlo.</p>}
            <ul className="divide-y divide-contorno">
              {lineas.map((linea, indice) => (
                <li key={linea.clave} id={`linea-${linea.clave}`} className="min-w-0">
                  <EditorLinea linea={linea} indice={indice}
                    pedirBase={linea.servicioId !== null && !linea.id && servicios.some((servicio) => servicio.id === linea.servicioId && servicio.precioBase === null)}
                    editar={(cambios) => editar(linea.clave, cambios)}
                    quitar={() => cambiarLineas((actuales) => actuales.filter((item) => item.clave !== linea.clave))} />
                </li>
              ))}
            </ul>
          </section>
        </div>
        <div className="barra-cotizacion fixed inset-x-0 bottom-0 z-20 border-t border-contorno bg-crema pt-3">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 sm:px-8">
            <div className="min-w-0">
              <p className="text-piedra">Total</p>
              <output className="precio block break-words" aria-label="Total de la cotización">{cop(totales.total)}</output>
            </div>
            <button type="submit" className="boton shrink-0" disabled={!lineas.length}>Siguiente <span aria-hidden="true" className="ml-2">→</span></button>
          </div>
        </div>
      </> : <div className="grid gap-4 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:items-start">
        <fieldset disabled={pendiente} className="panel min-w-0 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 ref={pasoActivo} tabIndex={-1} className="subtitulo">Cliente y evento</h2>
            <button type="button" className="secundario" onClick={() => irAlPaso("armar")}>Volver a Armar</button>
          </div>
          <p className="text-piedra">El nombre y el teléfono son necesarios para guardar o emitir.</p>
          <div className="grid gap-3 lg:grid-cols-2">
            <label>Nombre del cliente<input name="cliente" required maxLength={100} value={cliente} onChange={(e) => cambiarCliente(e.target.value)} /></label>
            <label>Teléfono colombiano<input name="telefono" type="tel" placeholder="300 123 4567" required maxLength={40} value={telefono} onChange={(e) => cambiarTelefono(e.target.value)} /></label>
            <label>Fecha y hora del evento (opcional)<input name="fechaEvento" type="datetime-local" value={fechaEvento} onChange={(e) => cambiarFechaEvento(e.target.value)} /></label>
            <label>Lugar del evento (opcional)<input name="lugar" maxLength={200} value={lugar} onChange={(e) => cambiarLugar(e.target.value)} /></label>
            <label>Válida hasta<input name="vigencia" type="date" required value={vigencia} onChange={(e) => cambiarVigencia(e.target.value)} /></label>
          </div>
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
          {error && <p role="alert" className="error">{error}</p>}
          <div className="grid gap-2">
            <button className="boton" disabled={pendiente} value="emitir">{pendiente ? "Guardando…" : "Emitir y generar PDF"}</button>
            <button className="secundario" disabled={pendiente} value="guardar">Guardar borrador</button>
          </div>
        </section>
      </div>}
    </form>
  );
}
