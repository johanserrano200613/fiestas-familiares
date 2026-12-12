"use client";

import { useEffect } from "react";

export const prefijoBorrador = "serranos:cotizacion:";
export const guardadoPendiente = "serranos:guardado";

export function limpiarBorradores() {
  try {
    for (const clave of Object.keys(localStorage)) {
      if (clave.startsWith(prefijoBorrador)) localStorage.removeItem(clave);
    }
    sessionStorage.removeItem(guardadoPendiente);
  } catch { /* El navegador puede bloquear el almacenamiento. */ }
}

export function ConfirmarGuardado({ id, revision }: { id: number; revision: number }) {
  useEffect(() => {
    try {
      const aviso = JSON.parse(sessionStorage.getItem(guardadoPendiente) ?? "null");
      if (!aviso || (aviso.id !== null && (aviso.id !== id || aviso.revision >= revision))) return;
      if (localStorage.getItem(aviso.clave) === aviso.contenido) localStorage.removeItem(aviso.clave);
      sessionStorage.removeItem(guardadoPendiente);
    } catch { /* El servidor ya confirmó el guardado. */ }
  }, [id, revision]);
  return null;
}
