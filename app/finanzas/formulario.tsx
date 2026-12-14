"use client";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { registrarFinanzas } from "./acciones";

export function FormularioFinanzas({id, operacion, children, boton, clave}: {
  id:number; operacion:string; children?:ReactNode; boton:string; clave?:string;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const claveActual = useRef(clave);
  const [estado, enviar, ocupado] = useActionState(registrarFinanzas.bind(null,id), "");
  useEffect(() => {
    if (estado.startsWith("Guardado.")) {
      ref.current?.reset();
      if (claveActual.current) claveActual.current = globalThis.crypto?.randomUUID?.() ?? clave;
    }
  }, [estado, clave]);
  return <form ref={ref} className="space-y-2" action={form=> {
    if (claveActual.current) form.set("clave",claveActual.current);
    enviar(form);
  }}>
    <input type="hidden" name="operacion" value={operacion}/>
    <fieldset disabled={ocupado} className="space-y-2">
      {children}
      <button className="secundario">{ocupado ? "Guardando…" : boton}</button>
    </fieldset>
    {estado && <p role={estado.startsWith("Guardado.")?"status":"alert"}>{estado.startsWith("Guardado.")?"Guardado.":estado}</p>}
  </form>;
}
