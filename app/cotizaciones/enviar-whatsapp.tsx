"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { marcarEnviada } from "./acciones";

function ConfirmarEnvio() {
  const { pending } = useFormStatus();
  return <button className="boton" disabled={pending}>{pending ? "Guardando…" : "Sí"}</button>;
}

export function EnviarWhatsApp({ id, href, enviada }: { id: number; href: string; enviada: boolean }) {
  const [preguntar, mostrarPregunta] = useState(false);
  const clave = "cotizacion:whatsapp:" + id;

  useEffect(() => {
    if (enviada) return;
    const volver = () => {
      if (document.visibilityState === "visible" && sessionStorage.getItem(clave)) mostrarPregunta(true);
    };
    volver();
    document.addEventListener("visibilitychange", volver);
    window.addEventListener("focus", volver);
    window.addEventListener("pageshow", volver);
    return () => {
      document.removeEventListener("visibilitychange", volver);
      window.removeEventListener("focus", volver);
      window.removeEventListener("pageshow", volver);
    };
  }, [clave, enviada]);

  function cerrarPregunta() {
    sessionStorage.removeItem(clave);
    mostrarPregunta(false);
  }

  return <>
    <a href={href} target="_blank" rel="noopener noreferrer" className="boton min-h-14 w-full"
      onClick={() => { if (!enviada) sessionStorage.setItem(clave, "1"); }}>Enviar por WhatsApp</a>
    {preguntar && !enviada && <section className="space-y-2" aria-label="Confirmar envío">
      <p className="font-semibold" role="status">¿Ya la enviaste?</p>
      <div className="flex gap-2">
        <form action={marcarEnviada.bind(null, id)} onSubmit={() => sessionStorage.removeItem(clave)}><ConfirmarEnvio /></form>
        <button type="button" className="secundario" onClick={cerrarPregunta}>No</button>
      </div>
    </section>}
  </>;
}
