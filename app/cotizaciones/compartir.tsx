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
      <div className="flex flex-wrap gap-2">
        {pdf && <button className="boton" onClick={compartir}>Compartir PDF</button>}
        <a className="secundario" href={url} download>Descargar PDF</a>
        <a className="secundario" href={whatsapp} target="_blank" rel="noopener noreferrer">Abrir WhatsApp</a>
      </div>
      {error && <p className="aviso" role="status">No se pudo compartir el archivo. Descárgalo y adjúntalo en WhatsApp.</p>}
      <p className="text-sm text-stone-600">
        {pdf ? "Al compartir el PDF, elige WhatsApp y selecciona el cliente. " : ""}
        Si usas Abrir WhatsApp, adjunta el PDF descargado.
      </p>
    </div>
  );
}
