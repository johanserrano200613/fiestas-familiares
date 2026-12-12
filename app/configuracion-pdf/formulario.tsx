"use client";

import { useActionState, useState } from "react";
import type { negocioInicial } from "../../lib/configuracion-pdf";
import { actualizarImagenesPDF, guardarConfiguracionPDF } from "./acciones";

export function FormularioConfiguracionPDF({ datos, logoPropio }: { datos: typeof negocioInicial; logoPropio: boolean }) {
  const [mensaje, guardar, pendiente] = useActionState(guardarConfiguracionPDF, "");
  const [campos, cambiarCampos] = useState(datos);
  return (
    <form className="grid gap-4" action={guardar}>
      <label>Nombre del negocio<input name="nombre" value={campos.nombre} onChange={(evento) => cambiarCampos({ ...campos, nombre: evento.target.value })} maxLength={55} required /></label>
      <label>Actividad<input name="actividad" value={campos.actividad} onChange={(evento) => cambiarCampos({ ...campos, actividad: evento.target.value })} maxLength={75} /></label>
      <label>Contacto del negocio<input name="contacto" value={campos.contacto} onChange={(evento) => cambiarCampos({ ...campos, contacto: evento.target.value })} maxLength={75} /></label>
      <label>Condiciones<textarea name="condiciones" value={campos.condiciones} onChange={(evento) => cambiarCampos({ ...campos, condiciones: evento.target.value })} maxLength={500} rows={6} /></label>
      <label>Logo del negocio<input name="logo" type="file" accept="image/png,image/jpeg" /></label>
      {logoPropio && <label><input name="quitar-logo" type="checkbox" /> Restablecer logo predeterminado</label>}
      <button className="primario" disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar configuración"}</button>
      {mensaje && <p role="status">{mensaje}</p>}
    </form>
  );
}

export function FormularioImagenesPDF({ sello, firma }: { sello: boolean; firma: boolean }) {
  const [mensaje, guardar, pendiente] = useActionState(actualizarImagenesPDF, "");
  return (
    <form action={guardar} className="grid gap-4 border-t border-contorno pt-5">
      <h2 className="text-xl font-semibold">Sello y firma</h2>
      <p>PNG o JPEG de hasta 500 KB por imagen. Se aplican al emitir.</p>
      <label>Sello<input type="file" name="sello" accept="image/png,image/jpeg" /></label>
      {sello && <label><input type="checkbox" name="quitar-sello" /> Quitar sello actual</label>}
      <label>Firma<input type="file" name="firma" accept="image/png,image/jpeg" /></label>
      {firma && <label><input type="checkbox" name="quitar-firma" /> Quitar firma actual</label>}
      <button className="primario" disabled={pendiente}>Guardar imágenes</button>
      {mensaje && <p role="status">{mensaje}</p>}
    </form>
  );
}
