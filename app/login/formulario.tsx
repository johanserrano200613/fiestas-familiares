"use client";

import { useActionState } from "react";
import { iniciarSesion } from "./acciones";

export function Login() {
  const [error, action, enviando] = useActionState(iniciarSesion, "");
  return (
    <form action={action} className="space-y-4">
      <label>Nombre<input name="nombre" autoComplete="username" required maxLength={80} /></label>
      <label>PIN<input name="pin" type="password" inputMode="numeric" autoComplete="current-password" required pattern="[0-9]{6,12}" maxLength={12} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="boton w-full" disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</button>
    </form>
  );
}
