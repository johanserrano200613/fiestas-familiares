"use client";

import { useState } from "react";
import { cop, excedeRango, MAX_CANTIDAD } from "../../lib/formato";
import { CampoDinero } from "./campo-dinero";
import type { LineaFormulario } from "./formulario";

export function EditorLinea({ linea, indice, pedirBase, abierto, alternar, editar, quitar }: {
  linea: LineaFormulario;
  indice: number;
  pedirBase: boolean;
  abierto: boolean;
  alternar: () => void;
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
    <article className="space-y-2 py-2">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-1">
        <button type="button" aria-expanded={abierto} onClick={alternar} className="min-h-12 min-w-0 text-left">
          <span className="break-words font-semibold">{libre ? linea.descripcion || "Línea libre " + (indice + 1) : linea.descripcion}
            {fuera && <span aria-label="Precio fuera de rango" className="text-amber-800"> ⚠</span>}</span>
        </button>
          <div className="flex items-center rounded-full border border-contorno bg-white">
            <button type="button" className="min-h-12 min-w-12 rounded-l-full text-xl hover:bg-menta disabled:opacity-40" aria-label="Restar unidad"
              disabled={cantidad <= 1} onClick={() => editar({ cantidad: String(cantidad - 1) })}>−</button>
            <input aria-label="Cantidad" type="number" inputMode="numeric" required min={1} max={MAX_CANTIDAD}
              className="m-0! w-9! appearance-none rounded-none! border-0! px-1! text-center tabular-nums [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              value={linea.cantidad} onChange={(e) => editar({ cantidad: e.target.value })} />
            <button type="button" className="min-h-12 min-w-12 rounded-r-full text-xl hover:bg-menta disabled:opacity-40" aria-label="Sumar unidad"
              disabled={cantidad >= MAX_CANTIDAD} onClick={() => editar({ cantidad: String(cantidad + 1) })}>+</button>
          </div>
        <button type="button" aria-expanded={abierto} onClick={alternar} className="min-h-12 whitespace-nowrap text-right tabular-nums">
          {cop(precio * cantidad)}
        </button>
      </div>
      {abierto && <div className="space-y-3">
      {libre ? <div className="grid gap-3 sm:grid-cols-2">
        <label>Descripción<input value={linea.descripcion} onChange={(e) => editar({ descripcion: e.target.value })} required maxLength={100} /></label>
        <label>Unidad<input value={linea.unidad} onChange={(e) => editar({ unidad: e.target.value })} required maxLength={30} /></label>
        <label className="sm:col-span-2">Qué incluye<textarea value={linea.incluye} onChange={(e) => editar({ incluye: e.target.value })} required maxLength={800} rows={2} /></label>
      </div> : <p className="break-words text-piedra">{linea.incluye} · {linea.unidad}</p>}
      {pedirBase && <CampoDinero etiqueta="Precio base acordado para esta cotización (COP)"
        valor={linea.precioBase} cambiar={(precioBase) => editar({ precioBase })} />}
      {!libre && linea.precioBase !== "" && <p className="text-piedra">Base unitaria: {cop(Number(linea.precioBase))}{linea.ejemplo ? " · Ejemplo" : ""}</p>}
      {!mostrarEdicion && <button type="button" className="secundario" onClick={() => abrirPrecio(true)}>Editar precio · {cop(precio)}</button>}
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
        <button type="button" className="enlace min-h-12" aria-label={`Quitar línea ${indice + 1}`} onClick={quitar}>Quitar</button>
      </div>}
    </article>
  );
}
