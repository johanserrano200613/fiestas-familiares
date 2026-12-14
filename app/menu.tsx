"use client";

import Link from "next/link";
import { useRef } from "react";
import { limpiarBorradores } from "./cotizaciones/borrador-local";
import { cerrarSesion } from "./login/acciones";

export function Menu({ equipo, rol, debeCambiarPin }: { equipo:boolean; rol: string; debeCambiarPin: boolean }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const cerrarMenu = () => { if (menu.current) menu.current.open = false; };
  return (
    <details ref={menu} className="relative shrink-0" onBlur={(evento) => {
      if (!evento.currentTarget.contains(evento.relatedTarget)) cerrarMenu();
    }} onKeyDown={(evento) => {
      if (evento.key === "Escape" && menu.current?.open) {
        menu.current.querySelector("summary")?.focus();
        cerrarMenu();
      }
    }}>
      <summary className="secundario gap-2"><span aria-hidden="true">☰</span> Menú</summary>
      <nav aria-label="Menú principal" className="absolute right-0 top-full z-40 mt-2 w-60 max-w-[calc(100vw-2rem)] rounded-[20px] border border-contorno bg-white p-2">
        {!debeCambiarPin && <>
          {rol !== "RESPONSABLE" && <Link className="flex min-h-12 items-center rounded-xl px-3 hover:bg-papel" href="/cotizaciones" onClick={cerrarMenu}>Guardadas</Link>}
          {equipo && rol !== "RESPONSABLE" && <Link href="/agenda" className="flex min-h-12 items-center px-3" onClick={cerrarMenu}>Agenda y equipo</Link>}
          {rol === "ADMIN" && <>
            <Link className="flex min-h-12 items-center rounded-xl px-3 hover:bg-papel" href="/catalogo" onClick={cerrarMenu}>Catálogo</Link>
            {equipo && <Link className="flex min-h-12 items-center rounded-xl px-3 hover:bg-papel" href="/usuarios" onClick={cerrarMenu}>Usuarios</Link>}
            <Link className="flex min-h-12 items-center rounded-xl px-3 hover:bg-papel" href="/configuracion-pdf" onClick={cerrarMenu}>Configuración del PDF</Link>
          </>}
          <Link className="flex min-h-12 items-center rounded-xl px-3 hover:bg-papel" href="/cambiar-pin" onClick={cerrarMenu}>Cambiar PIN</Link>
        </>}
        <form action={cerrarSesion} onSubmit={limpiarBorradores}><button className="flex min-h-12 w-full items-center rounded-xl px-3 text-left hover:bg-papel">Cerrar sesión</button></form>
      </nav>
    </details>
  );
}
