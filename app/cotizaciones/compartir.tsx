"use client";

import { useEffect, useState } from "react";

export function CompartirPDF({ url, archivo, compartirUrl }: {
  url: string; compartirUrl?: string; archivo: string;
}) {
  const [pdf, cambiarPdf] = useState<File | null>(null);
  const [error, cambiarError] = useState(false);

  useEffect(() => {
    if (!compartirUrl || !navigator.share || !navigator.canShare) return;
    const controlador = new AbortController();

    // El archivo se prepara antes del toque para conservar el permiso de compartir del navegador.
    async function preparar() {
      try {
        const respuesta = await fetch(compartirUrl!, { signal: controlador.signal, cache: "no-store" });
        if (!respuesta.ok || !respuesta.headers.get("Content-Type")?.includes("application/pdf")) return;
        const archivoPDF = new File([await respuesta.blob()], archivo, { type: "application/pdf" });
        if (!controlador.signal.aborted && navigator.canShare({ files: [archivoPDF] })) cambiarPdf(archivoPDF);
      } catch {
        // La descarga y el enlace de WhatsApp están disponibles aunque falle la vista previa.
      }
    }
    void preparar();
    return () => controlador.abort();
  }, [compartirUrl, archivo]);

  async function compartir() {
    if (!pdf) return;
    cambiarError(false);
    try {
      await navigator.share({ files: [pdf], title: "Cotización" });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) cambiarError(true);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <a className="secundario" href={url} download>Descargar PDF</a>
        {compartirUrl && <button type="button" className="secundario" onClick={pdf ? compartir : () => cambiarError(true)}>Compartir PDF</button>}
      </div>
      <p>La descarga interna incluye datos personales. Solo para archivo privado.</p>
      {error && <p className="aviso" role="status">Para compartir el archivo en este navegador, descárgalo y adjúntalo en el chat.</p>}
    </div>
  );
}
