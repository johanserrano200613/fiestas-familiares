import type { Metadata } from "next";
import Link from "next/link";
import { usuarioActual } from "../lib/auth";
import { cerrarSesion } from "./login/acciones";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fiestas familiares",
  description: "Cotizaciones y catálogo de servicios para eventos.",
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  const usuario = await usuarioActual();
  return (
    <html lang="es-CO">
      <body>
        <header className="border-b border-stone-200 bg-white/80">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-8">
            <Link href={usuario?.debeCambiarPin ? "/cambiar-pin" : "/"} className="text-lg font-semibold tracking-tight">Fiestas familiares</Link>
            {usuario && <div className="flex items-center gap-3">
              {!usuario.debeCambiarPin && <Link href="/cambiar-pin" className="enlace text-sm">Cambiar PIN</Link>}
              <form action={cerrarSesion}><button className="secundario">Cerrar sesión</button></form>
            </div>}
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-7 sm:px-8 sm:py-10">{children}</main>
      </body>
    </html>
  );
}
