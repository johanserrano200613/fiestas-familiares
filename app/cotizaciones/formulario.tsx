"use client";

import { startTransition, useActionState, useState } from "react";
import type { Linea, Servicio, Version } from "../../generated/prisma/client";
import { guardarCotizacion } from "./acciones";
import { calcularTotales, cop, excedeRango, MAX_CANTIDAD, MAX_PRECIO } from "../../lib/formato";

type ServicioCotizable = Pick<Servicio, "id" | "nombre" | "categoria" | "unidad" | "incluye" | "precioBase" | "minimo" | "maximo" | "ejemplo">;
type LineaFormulario = {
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

export function FormularioCotizacion({ servicios, version }: {
  servicios: ServicioCotizable[];
  version?: Version & { lineas: Linea[] };
}) {
  const [lineas, cambiarLineas] = useState<LineaFormulario[]>(() =>
    version?.lineas.map((linea, clave) => ({
      ...linea, clave, cantidad: String(linea.cantidad), precioCobrado: String(linea.precioCobrado),
      precioBase: linea.precioBase === null ? "" : String(linea.precioBase),
      ejemplo: servicios.some((servicio) => servicio.id === linea.servicioId && servicio.ejemplo),
    })) ?? [],
  );
  const [siguienteClave, cambiarClave] = useState(lineas.length);
  const [seleccion, seleccionar] = useState("");
  const [descuento, cambiarDescuento] = useState(String(version?.descuento ?? 0));
  const [anticipo, cambiarAnticipo] = useState(String(version?.anticipo ?? 0));
  const [error, guardar, pendiente] = useActionState(guardarCotizacion.bind(null, version?.id ?? null, version?.revision ?? 0), "");
  const totales = calcularTotales(lineas.map((linea) => ({
    cantidad: Number(linea.cantidad), precioCobrado: Number(linea.precioCobrado),
  })), Number(descuento), Number(anticipo));

  function agregar(servicio?: ServicioCotizable) {
    if (lineas.length >= 50) return;
    cambiarLineas([...lineas, {
      clave: siguienteClave, servicioId: servicio?.id ?? null, descripcion: servicio?.nombre ?? "",
      unidad: servicio?.unidad ?? "", incluye: servicio?.incluye ?? "",
      precioBase: servicio?.precioBase?.toString() ?? "", precioCobrado: servicio?.precioBase?.toString() ?? "",
      cantidad: "1", minimo: servicio?.minimo ?? null, maximo: servicio?.maximo ?? null,
      ejemplo: servicio?.ejemplo ?? false,
    }]);
    cambiarClave(siguienteClave + 1);
    seleccionar("");
  }

  function editar(clave: number, cambios: Partial<LineaFormulario>) {
    cambiarLineas((actuales) => actuales.map((linea) => linea.clave === clave ? { ...linea, ...cambios } : linea));
  }

  return (
    <form className="space-y-5" onSubmit={(evento) => {
      evento.preventDefault();
      const boton = (evento.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      const datos = new FormData(evento.currentTarget);
      datos.set("operacion", boton?.value ?? "guardar");
      datos.set("lineas", JSON.stringify(lineas));
      startTransition(() => guardar(datos));
    }}>
      <fieldset disabled={pendiente} className="panel space-y-4">
        <h2 className="text-xl font-semibold">Cliente y evento</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Nombre del cliente<input name="cliente" required maxLength={100} defaultValue={version?.cliente} /></label>
          <label>Teléfono colombiano<input name="telefono" type="tel" placeholder="300 123 4567" required maxLength={40} defaultValue={version?.telefono} /></label>
          <label>Fecha y hora del evento (opcional)<input name="fechaEvento" type="datetime-local" defaultValue={version?.fechaEvento ?? ""} /></label>
          <label>Lugar del evento (opcional)<input name="lugar" maxLength={200} defaultValue={version?.lugar} /></label>
          <label>Válida hasta<input name="vigencia" type="date" required defaultValue={version?.vigencia} /></label>
        </div>
      </fieldset>

      <fieldset disabled={pendiente} className="panel space-y-4">
        <h2 className="text-xl font-semibold">Servicios</h2>
        <div className="grid items-end gap-2 sm:grid-cols-[1fr_auto_auto]">
          <label>Servicio del catálogo<select value={seleccion} onChange={(evento) => seleccionar(evento.target.value)}>
            <option value="">Selecciona un servicio</option>
            {servicios.map((servicio) => (
              <option key={servicio.id} value={servicio.id}>{servicio.categoria} · {servicio.nombre}{servicio.ejemplo ? " (ejemplo)" : ""}</option>
            ))}
          </select></label>
          <button type="button" className="boton" disabled={!seleccion || lineas.length >= 50}
            onClick={() => agregar(servicios.find((servicio) => servicio.id === Number(seleccion)))}>Agregar servicio</button>
          <button type="button" className="secundario disabled:opacity-50" disabled={lineas.length >= 50}
            onClick={() => agregar()}>Agregar línea libre</button>
        </div>
        {lineas.length === 0 && <p className="text-sm text-stone-600">Agrega un servicio del catálogo o una línea libre.</p>}
        {lineas.map((linea, indice) => {
          const libre = linea.servicioId === null;
          const fuera = linea.precioCobrado !== "" && excedeRango(Number(linea.precioCobrado), linea.minimo, linea.maximo);
          return (
            <article key={linea.clave} className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-3 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">{libre ? "Línea libre " + (indice + 1) : linea.descripcion}</h3>
                <button type="button" className="enlace min-h-11 px-2" aria-label={`Quitar línea ${indice + 1}`}
                  onClick={() => cambiarLineas(lineas.filter((item) => item.clave !== linea.clave))}>Quitar</button>
              </div>
              {libre ? <div className="grid gap-3 sm:grid-cols-2">
                <label>Descripción<input value={linea.descripcion} onChange={(e) => editar(linea.clave, { descripcion: e.target.value })} required maxLength={100} /></label>
                <label>Unidad<input value={linea.unidad} onChange={(e) => editar(linea.clave, { unidad: e.target.value })} required maxLength={30} /></label>
                <label className="sm:col-span-2">Qué incluye<textarea value={linea.incluye} onChange={(e) => editar(linea.clave, { incluye: e.target.value })} required maxLength={800} rows={2} /></label>
              </div> : <p className="text-sm">{linea.incluye} · {linea.unidad}</p>}
              {!libre && !linea.id && servicios.find((servicio) => servicio.id === linea.servicioId)?.precioBase === null &&
                <label>Precio base acordado para esta cotización (COP)
                  <input type="number" inputMode="numeric" required min={0} max={MAX_PRECIO} value={linea.precioBase}
                    onChange={(e) => editar(linea.clave, { precioBase: e.target.value })} />
                </label>}
              {!libre && linea.precioBase !== "" && <p className="text-sm">Base unitaria: {cop(Number(linea.precioBase))}{linea.ejemplo ? " · Ejemplo" : ""}</p>}
              <div className="grid grid-cols-2 gap-3">
                <label>Cantidad<input type="number" inputMode="numeric" min={1} max={MAX_CANTIDAD} required value={linea.cantidad}
                  onChange={(e) => editar(linea.clave, { cantidad: e.target.value })} /></label>
                <label>Precio unitario cobrado<input type="number" inputMode="numeric" min={0} max={MAX_PRECIO} required value={linea.precioCobrado}
                  onChange={(e) => editar(linea.clave, { precioCobrado: e.target.value })} /></label>
              </div>
              {fuera && <p className="aviso" role="status">Precio fuera del rango del catálogo
                {linea.minimo === null ? "" : ` · Mínimo ${cop(linea.minimo)}`}
                {linea.maximo === null ? "" : ` · Máximo ${cop(linea.maximo)}`}. Puedes continuar.</p>}
            </article>
          );
        })}
      </fieldset>

      <fieldset disabled={pendiente} className="panel space-y-4">
        <h2 className="text-xl font-semibold">Total y anticipo</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>Descuento (COP)<input name="descuento" type="number" inputMode="numeric" min={0} max={MAX_PRECIO} required value={descuento}
            onChange={(e) => cambiarDescuento(e.target.value)} /></label>
          <label>Anticipo solicitado (COP)<input name="anticipo" type="number" inputMode="numeric" min={0} max={MAX_PRECIO} required value={anticipo}
            onChange={(e) => cambiarAnticipo(e.target.value)} /></label>
        </div>
        <dl className="space-y-1">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{cop(totales.subtotal)}</dd></div>
          <div className="flex justify-between font-semibold"><dt>Total</dt><dd>{cop(totales.total)}</dd></div>
          <div className="flex justify-between"><dt>Saldo previsto</dt><dd>{cop(totales.saldo)}</dd></div>
        </dl>
      </fieldset>

      {error && <p role="alert" className="error">{error}</p>}
      <div className="grid gap-2 sm:flex">
        <button className="secundario disabled:opacity-50" disabled={pendiente || !lineas.length} value="guardar">Guardar borrador</button>
        <button className="boton" disabled={pendiente || !lineas.length} value="emitir">{pendiente ? "Guardando…" : "Emitir y generar PDF"}</button>
      </div>
    </form>
  );
}
