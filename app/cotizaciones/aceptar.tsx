"use client";

import { useActionState, useState } from "react";
import { marcarAceptada } from "./acciones";

export function AceptarVersion({ id, numero, anterior, eventoAnteriorId }: {
  id: number;
  numero: number;
  anterior: { id: number; numero: number } | null;
  eventoAnteriorId: number | null;
}) {
  const [confirmando, pedirConfirmacion] = useState(false);
  const [error, action, guardando] = useActionState(marcarAceptada.bind(null, id, anterior?.id ?? null, eventoAnteriorId), "");

  if (anterior && !confirmando) {
    return <button type="button" className="boton" onClick={() => pedirConfirmacion(true)}>Marcar como aceptada</button>;
  }

  return (
    <form action={action} className="space-y-2">
      {anterior && <>
        <p className="aviso" role="status">¿Reemplazar la versión {anterior.numero} por la versión {numero}?</p>
        <input type="hidden" name="confirmar" value="si" />
      </>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {anterior && <button type="button" className="secundario" disabled={guardando}
          onClick={() => pedirConfirmacion(false)}>Cancelar</button>}
        <button className="boton" disabled={guardando}>
          {guardando ? "Guardando…" : anterior ? "Confirmar cambio" : "Marcar como aceptada"}
        </button>
      </div>
    </form>
  );
}
