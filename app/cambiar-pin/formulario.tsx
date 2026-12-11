"use client";

import { useActionState } from "react";
import { cambiarPin } from "./acciones";

export function FormularioCambioPin({ minimo }: { minimo: number }) {
  const [error, action, guardando] = useActionState(cambiarPin, "");
  return (
    <form action={action} className="space-y-4">
      <label>PIN actual<input name="actual" type="password" inputMode="numeric" autoComplete="current-password" required pattern="[0-9]{6,12}" maxLength={12} /></label>
      <label>PIN nuevo<input name="nuevo" type="password" inputMode="numeric" autoComplete="new-password" required pattern={`[0-9]{${minimo},12}`} maxLength={12} /></label>
      <label>Repite el PIN nuevo<input name="repetir" type="password" inputMode="numeric" autoComplete="new-password" required pattern={`[0-9]{${minimo},12}`} maxLength={12} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="boton w-full" disabled={guardando}>{guardando ? "Guardando…" : "Guardar PIN"}</button>
    </form>
  );
}
