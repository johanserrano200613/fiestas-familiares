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
      <Link href="/" className="enlace">Inicio</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="titulo">Catálogo</h1>
        <Link href="/catalogo/nuevo" className="boton">Agregar servicio</Link>
      </div>
      {servicios.length === 0 && <p className="panel">Aún no hay servicios en el catálogo.</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {servicios.map((servicio) => (
          <li key={servicio.id} className="panel space-y-2">
            <h2 className="text-lg font-semibold">{servicio.nombre}</h2>
            <p className="text-sm">{servicio.categoria} · {servicio.precioBase === null ? "Precio pendiente" : cop(servicio.precioBase)} / {servicio.unidad}</p>
            <p className="text-sm">{servicio.incluye}</p>
            {servicio.responsable && <p className="text-sm">Responsable: {servicio.responsable.nombre}</p>}
            {servicio.ejemplo && <p className="text-sm font-semibold text-amber-900">Dato de ejemplo</p>}
            {!servicio.activo && <p className="text-sm">Inactivo</p>}
            <Link className="enlace inline-block py-2" href={`/catalogo/${servicio.id}`}>Editar {servicio.nombre}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
