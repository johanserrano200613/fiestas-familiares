"use client";

import { useActionState } from "react";
import { restablecerPin } from "./acciones";

export function FormularioRestablecer({ id, minimo }: { id: number; minimo: number }) {
  const [mensaje, action, guardando] = useActionState(restablecerPin.bind(null, id), "");
  return (
    <details className="space-y-3">
      <summary className="enlace flex min-h-12 items-center">Restablecer PIN</summary>
      <form action={action} className="space-y-3">
        <label>PIN temporal<input name="temporal" type="password" inputMode="numeric" autoComplete="new-password" required pattern={`[0-9]{${minimo},12}`} maxLength={12} /></label>
        <p className="text-base">Usa de {minimo} a 12 dígitos. Se cerrarán las sesiones de esta cuenta.</p>
        {mensaje && <p className="aviso" role="status">{mensaje}</p>}
        <button className="secundario" disabled={guardando}>{guardando ? "Guardando…" : "Guardar PIN temporal"}</button>
      </form>
    </details>
  );
}
