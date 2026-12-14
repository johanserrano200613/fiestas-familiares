"use client";

import { startTransition, useActionState } from "react";
import type { Servicio } from "../../generated/prisma/client";
import { MAX_PRECIO } from "../../lib/formato";
import { guardarServicio } from "./acciones";

export function FormularioServicio({ servicio, responsables, equipo }: {
  equipo: boolean;
  servicio: Servicio | null;
  responsables: { id: number; nombre: string }[];
}) {
  const [error, guardar, pendiente] = useActionState(guardarServicio.bind(null, servicio?.id ?? null), "");
  return (
    <form className="panel grid gap-4" onSubmit={(evento) => {
      evento.preventDefault();
      const datos = new FormData(evento.currentTarget);
      startTransition(() => guardar(datos));
    }}>
      <label>Servicio<input name="nombre" required maxLength={100} defaultValue={servicio?.nombre} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Categoría<input name="categoria" required maxLength={60} defaultValue={servicio?.categoria} /></label>
        <label>Unidad<input name="unidad" required maxLength={30} defaultValue={servicio?.unidad} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label>Precio base (COP)<input name="precioBase" type="number" inputMode="numeric" min={0} max={MAX_PRECIO} defaultValue={servicio?.precioBase ?? ""} /></label>
        <label>Mínimo (COP)<input name="minimo" type="number" inputMode="numeric" min={0} max={MAX_PRECIO} defaultValue={servicio?.minimo ?? ""} /></label>
        <label>Máximo (COP)<input name="maximo" type="number" inputMode="numeric" min={0} max={MAX_PRECIO} defaultValue={servicio?.maximo ?? ""} /></label>
      </div>
      <label>Qué incluye<textarea name="incluye" rows={3} required maxLength={800} defaultValue={servicio?.incluye} /></label>
      <details>
        <summary className="secundario">Costos internos y montaje</summary>
        <p className="my-3">Solo para el negocio. Vacío significa pendiente. Usa 0 si no hay ese costo.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {([["costoUnidad","Costo por unidad (COP)"],["personas","Personas por montaje"],["horas","Horas por persona"],["tarifa","COP por hora y persona"]] as const).map(([campo,titulo]) =>
            <label key={campo}>{titulo}<input type="number" inputMode="numeric" min={0} name={campo} defaultValue={servicio?.[campo] ?? ""} /></label>)}
          {equipo && <label>Equipo exclusivo (identificador)<input name="equipo" maxLength={60} placeholder="Ej. Consola 1" defaultValue={servicio?.equipo ?? ""}/></label>}
        </div>
      </details>
      {equipo && <label>Responsable<select name="responsable" defaultValue={servicio?.responsableId ?? ""}>
        <option value="">Por asignar</option>
        {responsables.map((persona) => <option key={persona.id} value={persona.id}>{persona.nombre}</option>)}
      </select></label>}
      <label className="flex items-center gap-2"><input type="checkbox" name="activo" defaultChecked={servicio?.activo ?? true} /> Disponible al cotizar</label>
      <label className="flex items-center gap-2"><input type="checkbox" name="ejemplo" defaultChecked={servicio?.ejemplo ?? false} /> Dato de ejemplo</label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="boton justify-self-start" disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar servicio"}</button>
    </form>
  );
}
