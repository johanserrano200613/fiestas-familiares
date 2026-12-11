import Link from "next/link";
import { exigirRol } from "../../../lib/auth";
import { db } from "../../../lib/db";
import { FormularioCotizacion } from "../formulario";

export default async function NuevaCotizacion() {
  await exigirRol("TIA", "ADMIN");
  const servicios = await db.servicio.findMany({ where: { activo: true }, orderBy: [{ categoria: "asc" }, { nombre: "asc" }] });
  return (
    <section className="space-y-5">
      <Link href="/cotizaciones" className="enlace">Volver a cotizaciones</Link>
      <h1 className="titulo">Nueva cotización</h1>
      <FormularioCotizacion servicios={servicios} />
    </section>
  );
}
