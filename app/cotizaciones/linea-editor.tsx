"use client";

import { useState } from "react";
import { cop, excedeRango, MAX_CANTIDAD } from "../../lib/formato";
import { CampoDinero } from "./campo-dinero";
import type { LineaFormulario } from "./formulario";

export function EditorLinea({ linea, indice, pedirBase, editar, quitar }: {
  linea: LineaFormulario;
  indice: number;
  pedirBase: boolean;
  editar: (cambios: Partial<LineaFormulario>) => void;
  quitar: () => void;
}) {
  const [editarPrecio, abrirPrecio] = useState(false);
  const libre = linea.servicioId === null;
  const cantidad = Number(linea.cantidad);
  const precio = Number(linea.precioCobrado);
  const mostrarEdicion = editarPrecio || linea.precioCobrado === "";
  const fuera = linea.precioCobrado !== "" && excedeRango(precio, linea.minimo, linea.maximo);

  return (
    <article className="space-y-3 py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 className="min-w-0 break-words text-lg font-semibold">{libre ? "Línea libre " + (indice + 1) : linea.descripcion}</h3>
        <button type="button" className="enlace min-h-12 px-1" aria-label={`Quitar línea ${indice + 1}`} onClick={quitar}>Quitar</button>
      </div>
      {libre ? <div className="grid gap-3 sm:grid-cols-2">
        <label>Descripción<input value={linea.descripcion} onChange={(e) => editar({ descripcion: e.target.value })} required maxLength={100} /></label>
        <label>Unidad<input value={linea.unidad} onChange={(e) => editar({ unidad: e.target.value })} required maxLength={30} /></label>
        <label className="sm:col-span-2">Qué incluye<textarea value={linea.incluye} onChange={(e) => editar({ incluye: e.target.value })} required maxLength={800} rows={2} /></label>
      </div> : <p className="break-words text-piedra">{linea.incluye} · {linea.unidad}</p>}
      {pedirBase && <CampoDinero etiqueta="Precio base acordado para esta cotización (COP)"
        valor={linea.precioBase} cambiar={(precioBase) => editar({ precioBase })} />}
      {!libre && linea.precioBase !== "" && <p className="text-piedra">Base unitaria: {cop(Number(linea.precioBase))}{linea.ejemplo ? " · Ejemplo" : ""}</p>}
      <div className="flex flex-wrap items-end gap-3">
        <div role="group" aria-label="Cantidad de la línea">
          <p className="font-medium">Cantidad</p>
          <div className="mt-1 flex items-center rounded-full border border-contorno bg-white">
            <button type="button" className="min-h-12 min-w-12 rounded-l-full text-xl hover:bg-menta disabled:opacity-40" aria-label="Restar unidad"
              disabled={cantidad <= 1} onClick={() => editar({ cantidad: String(cantidad - 1) })}>−</button>
            <input aria-label="Cantidad" type="number" inputMode="numeric" required min={1} max={MAX_CANTIDAD}
              className="m-0! w-14! appearance-none rounded-none! border-0! px-1! text-center tabular-nums [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              value={linea.cantidad} onChange={(e) => editar({ cantidad: e.target.value })} />
            <button type="button" className="min-h-12 min-w-12 rounded-r-full text-xl hover:bg-menta disabled:opacity-40" aria-label="Sumar unidad"
              disabled={cantidad >= MAX_CANTIDAD} onClick={() => editar({ cantidad: String(cantidad + 1) })}>+</button>
          </div>
        </div>
        {!mostrarEdicion && <button type="button" className="secundario gap-2 text-terracota" onClick={() => abrirPrecio(true)}>
          Editar precio · {cop(precio)}
        </button>}
      </div>
      {mostrarEdicion && <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-44 flex-1">
          <CampoDinero etiqueta="Precio unitario cobrado" valor={linea.precioCobrado}
            cambiar={(precioCobrado) => editar({ precioCobrado })} enfocar={editarPrecio} />
        </div>
        {linea.precioCobrado !== "" && <button type="button" className="secundario" onClick={() => abrirPrecio(false)}>Listo</button>}
      </div>}
      {fuera && <p className="aviso" role="status">Precio fuera del rango del catálogo
        {linea.minimo === null ? "" : ` · Mínimo ${cop(linea.minimo)}`}
        {linea.maximo === null ? "" : ` · Máximo ${cop(linea.maximo)}`}. Puedes continuar.</p>}
    </article>
  );
}
