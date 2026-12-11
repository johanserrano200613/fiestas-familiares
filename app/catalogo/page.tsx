import Link from "next/link";
import { exigirRol } from "../../lib/auth";
import { db } from "../../lib/db";
import { cop } from "../../lib/formato";

export default async function Catalogo() {
  await exigirRol("ADMIN");
  const servicios = await db.servicio.findMany({
    include: { responsable: true },
    orderBy: [{ categoria: "asc" }, { nombre: "asc" }],
  });
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="titulo">Catálogo de flores y alquiler</h1>
        <Link href="/catalogo/nuevo" className="boton">Agregar servicio</Link>
      </div>
      {servicios.length === 0 && <p className="panel">Aún no hay servicios en el catálogo.</p>}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {servicios.map((servicio) => (
          <li key={servicio.id} className="panel flex min-w-0 flex-col items-start gap-2">
            <h2 className="subtitulo">{servicio.nombre}</h2>
            <p className="etiqueta bg-rubor text-terracota">{servicio.categoria}</p>
            <p className="font-semibold text-terracota">{servicio.precioBase === null ? "Precio pendiente" : cop(servicio.precioBase) + " / " + servicio.unidad}</p>
            <p className="text-base">{servicio.incluye}</p>
            {servicio.responsable && <p className="text-base">Responsable: {servicio.responsable.nombre}</p>}
            {servicio.ejemplo && <p className="text-base font-semibold text-amber-900">Dato de ejemplo</p>}
            {!servicio.activo && <p className="text-base">Inactivo</p>}
            <Link className="secundario mt-auto" href={`/catalogo/${servicio.id}`}>Editar {servicio.nombre}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
