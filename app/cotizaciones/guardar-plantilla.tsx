"use client";

import { useActionState, useState } from "react";
import { guardarPlantilla } from "./plantillas-acciones";

export function GuardarPlantilla({ id }: { id: number }) {
  const [nombre, cambiarNombre] = useState("");
  const [estado, guardar, pendiente] = useActionState(guardarPlantilla.bind(null, id), { mensaje: "", ok: false });
  return (
    <details className="space-y-2">
      <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold">Guardar como plantilla</summary>
      <form action={guardar} className="grid gap-2">
        <label>Nombre de la plantilla
          <input name="nombre" required maxLength={60} value={nombre} onChange={(e) => cambiarNombre(e.target.value)} />
        </label>
        <p className="text-piedra">Guarda los servicios del catálogo y sus cantidades.</p>
        <button className="secundario" disabled={pendiente}>Guardar plantilla</button>
        {estado.mensaje && <p role={estado.ok ? "status" : "alert"}>{estado.mensaje}</p>}
      </form>
    </details>
  );
}
