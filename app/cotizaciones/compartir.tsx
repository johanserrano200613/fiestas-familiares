"use client";

import { useEffect, useState } from "react";

export function CompartirPDF({ url, archivo, telefono, mensaje }: {
  url: string; archivo: string; telefono: string; mensaje: string;
}) {
  const [pdf, cambiarPdf] = useState<File | null>(null);
  const [error, cambiarError] = useState(false);

  useEffect(() => {
    if (!navigator.share || !navigator.canShare) return;
    const controlador = new AbortController();

    // El archivo se prepara antes del toque para conservar el permiso de compartir del navegador.
    async function preparar() {
      try {
        const respuesta = await fetch(url, { signal: controlador.signal, cache: "no-store" });
        if (!respuesta.ok || !respuesta.headers.get("Content-Type")?.includes("application/pdf")) return;
        const archivoPDF = new File([await respuesta.blob()], archivo, { type: "application/pdf" });
        if (!controlador.signal.aborted && navigator.canShare({ files: [archivoPDF] })) cambiarPdf(archivoPDF);
      } catch {
        // La descarga y el enlace de WhatsApp están disponibles aunque falle la vista previa.
      }
    }
    void preparar();
    return () => controlador.abort();
  }, [url, archivo]);

  async function compartir() {
    if (!pdf) return;
    cambiarError(false);
    try {
      await navigator.share({ files: [pdf], title: "Cotización", text: mensaje });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) cambiarError(true);
    }
  }

  const whatsapp = `https://wa.me/${telefono.slice(1)}?text=${encodeURIComponent(mensaje)}`;
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        {pdf
          ? <button className="boton min-h-14" onClick={compartir}>Compartir por WhatsApp</button>
          : <a className="boton min-h-14" href={whatsapp} target="_blank" rel="noopener noreferrer">Compartir por WhatsApp</a>}
        <a className="secundario" href={url} download>Descargar PDF</a>
        {pdf && <a className="secundario" href={whatsapp} target="_blank" rel="noopener noreferrer">Abrir chat de WhatsApp</a>}
      </div>
      {error && <p className="aviso" role="status">No se pudo compartir el archivo. Descárgalo y adjúntalo en el chat.</p>}
      <p className="text-piedra">{pdf
        ? "Elige WhatsApp en el menú del teléfono para enviar el PDF."
        : "Descarga el PDF y adjúntalo en el chat de WhatsApp."}</p>
    </div>
  );
}
