import { conEquipo } from "../../../lib/negocio";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "../../../lib/db";
import { exigirRol } from "../../../lib/auth";
import { FormularioServicio } from "../formulario";

export default async function EditarServicio({ params }: { params: Promise<{ servicio: string }> }) {
  await exigirRol("ADMIN");
  const { servicio: ruta } = await params;
  if (ruta !== "nuevo" && (!/^\d+$/.test(ruta) || Number(ruta) > 2_147_483_647)) notFound();
  const servicio = ruta === "nuevo" ? null : await db.servicio.findUnique({ where: { id: Number(ruta) } });
  if (ruta !== "nuevo" && !servicio) notFound();
  const responsables = await db.usuario.findMany({
    where: { rol: "RESPONSABLE", activo: true },
    select: { id: true, nombre: true },
    orderBy: { nombre: "asc" },
  });
  return (
    <section className="max-w-2xl space-y-5">
      <Link href="/catalogo" className="enlace inline-flex min-h-12 items-center">Volver al catálogo</Link>
      <h1 className="titulo">{servicio ? "Editar servicio" : "Agregar servicio"}</h1>
      <FormularioServicio equipo={conEquipo()} servicio={servicio} responsables={responsables} />
    </section>
  );
}
