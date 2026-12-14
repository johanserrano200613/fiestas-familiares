"use client";

import { useState } from "react";
import { cop, excedeRango, MAX_CANTIDAD } from "../../lib/formato";
import { CampoDinero } from "./campo-dinero";
import type { LineaFormulario } from "./formulario";

export function EditorLinea({ linea, indice, pedirBase, incompleta, abierto, alternar, editar, quitar }: {
  linea: LineaFormulario;
  indice: number;
  pedirBase: boolean;
  incompleta: boolean;
  abierto: boolean;
  alternar: () => void;
  editar: (cambios: Partial<LineaFormulario>) => void;
  quitar: () => void;
}) {
  const [editarPrecio, abrirPrecio] = useState(true);
  const libre = linea.servicioId === null;
  const cantidad = Number(linea.cantidad);
  const precio = Number(linea.precioCobrado);
  const mostrarEdicion = editarPrecio || linea.precioCobrado === "";
  const fuera = linea.precioCobrado !== "" && excedeRango(precio, linea.minimo, linea.maximo);
  const nombre = linea.descripcion || "Línea libre " + (indice + 1);
  const detalle = `campos-linea-${linea.clave}`;

  function iniciarEdicionPrecio() {
    abrirPrecio(true);
    if (!abierto) alternar();
  }

  return (
    <article className="min-w-0 space-y-2 py-3">
      <div className="flex items-start justify-between gap-3">
        <button id={`detalle-linea-${linea.clave}`} type="button" aria-expanded={abierto}
          aria-controls={abierto ? detalle : undefined} onClick={alternar} className="min-h-12 min-w-0 text-left">
          <span id={`nombre-linea-${linea.clave}`} className="block break-words font-semibold">{nombre}
            {fuera && <span aria-label="Precio fuera de rango" className="text-amber-800"> ⚠</span>}
          </span>
          <span className="text-sm text-piedra">{abierto ? "Ocultar detalles" : "Ver detalles"}</span>
        </button>
        <output className="max-w-[55%] min-w-0 wrap-anywhere text-right font-semibold tabular-nums" aria-label={`Subtotal de ${nombre}`}>
          {cop(precio * cantidad)}
        </output>
      </div>
      {!abierto && <p className="break-words text-sm text-piedra">{linea.incluye || "Detalle por completar"}{linea.unidad ? ` · ${linea.unidad}` : ""}</p>}
      {incompleta && <p className="text-sm font-semibold text-amber-900">Faltan datos o el precio de esta línea.</p>}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-center rounded-full border border-contorno bg-white">
          <button type="button" className="min-h-12 min-w-12 rounded-l-full text-xl hover:bg-menta disabled:opacity-40" aria-label="Restar unidad"
            disabled={cantidad <= 1} onClick={() => editar({ cantidad: String(cantidad - 1) })}>−</button>
          <input aria-label="Cantidad" type="number" inputMode="numeric" required min={1} max={MAX_CANTIDAD}
            className="m-0! w-9! appearance-none rounded-none! border-0! px-1! text-center tabular-nums [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            value={linea.cantidad} onChange={(e) => editar({ cantidad: e.target.value })} />
          <button type="button" className="min-h-12 min-w-12 rounded-r-full text-xl hover:bg-menta disabled:opacity-40" aria-label="Sumar unidad"
            disabled={cantidad >= MAX_CANTIDAD} onClick={() => editar({ cantidad: String(cantidad + 1) })}>+</button>
        </div>
        <button type="button" className="quitar min-h-12 rounded-lg px-2 font-semibold text-red-800 underline underline-offset-4 hover:bg-rubor"
          aria-describedby={`nombre-linea-${linea.clave}`} onClick={quitar}>Quitar</button>
      </div>
      {(!abierto || !mostrarEdicion) && <button type="button" className="secundario w-full justify-start text-left sm:w-fit" onClick={iniciarEdicionPrecio}>
        {linea.precioCobrado === "" ? "Fijar precio unitario" : `Editar precio · ${cop(precio)} por unidad`}
      </button>}
      {abierto && <div id={detalle} className="space-y-3">
        {libre && <div className="grid gap-3 sm:grid-cols-2">
          <label>Descripción<input value={linea.descripcion} onChange={(e) => editar({ descripcion: e.target.value })} required maxLength={100} /></label>
          <label>Unidad<input value={linea.unidad} onChange={(e) => editar({ unidad: e.target.value })} required maxLength={30} /></label>
        </div>}
        <label>Descripción para el cliente<textarea placeholder="Colores, mensaje y detalles acordados" value={linea.incluye} onChange={(e) => editar({ incluye: e.target.value })} required maxLength={800} rows={2} /></label>
        {pedirBase && <CampoDinero etiqueta="Precio base acordado para esta cotización (COP)"
          valor={linea.precioBase} cambiar={(precioBase) => editar({ precioBase })} />}
        {!libre && linea.precioBase !== "" && <p className="text-piedra">Base unitaria: {cop(Number(linea.precioBase))}{linea.ejemplo ? " · Ejemplo" : ""}</p>}
        {mostrarEdicion && <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-36 flex-1">
            <CampoDinero etiqueta="Precio unitario (COP)" valor={linea.precioCobrado}
              cambiar={(precioCobrado) => editar({ precioCobrado })} enfocar={false} />
          </div>
          {linea.precioCobrado !== "" && <button type="button" className="secundario" onClick={() => abrirPrecio(false)}>Listo</button>}
        </div>}
        {fuera && <p className="aviso" role="status">Precio fuera del rango del catálogo
          {linea.minimo === null ? "" : ` · Mínimo ${cop(linea.minimo)}`}
          {linea.maximo === null ? "" : ` · Máximo ${cop(linea.maximo)}`}. Puedes continuar.</p>}
      </div>}
    </article>
  );
}

