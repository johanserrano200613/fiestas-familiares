import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { usuarioActual } from "../lib/auth";
import { Menu } from "./menu";
import "./globals.css";

export const metadata: Metadata = {
  title: "Serrano’s | Floristería, alquiler y eventos",
  description: "Cotizaciones y catálogo de servicios para eventos de Serrano’s.",
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  const usuario = await usuarioActual();
  return (
    <html lang="es-CO">
      <body>
        <header className="border-b border-contorno bg-rubor">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3 sm:px-8">
            <Link href={usuario?.debeCambiarPin ? "/cambiar-pin" : "/"} className="flex min-w-0 items-center gap-2 sm:gap-3">
              <Image src="/serranos/logo.png" width={56} height={56} alt="" className="size-12 shrink-0 rounded-full sm:size-14" />
              <span className="min-w-0">
                <span className="block font-editorial text-[28px] leading-none">Serrano’s</span>
                <span className="mt-1 hidden text-base leading-tight text-piedra sm:block">Floristería · Alquiler · Eventos</span>
              </span>
            </Link>
            {usuario && <Menu rol={usuario.rol} debeCambiarPin={usuario.debeCambiarPin} />}
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-8 sm:py-9">{children}</main>
      </body>
    </html>
  );
}
