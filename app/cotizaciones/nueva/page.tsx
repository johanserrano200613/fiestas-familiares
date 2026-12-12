import { exigirRol } from "../../../lib/auth";
import { db } from "../../../lib/db";
import { FormularioCotizacion } from "../formulario";

function vigenciaEnSieteDias() {
  const hoyEnColombia = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const fecha = new Date(hoyEnColombia + "T00:00:00Z");
  fecha.setUTCDate(fecha.getUTCDate() + 7);
  return fecha.toISOString().slice(0, 10);
}

export default async function NuevaCotizacion() {
  const usuario = await exigirRol("TIA", "ADMIN");
  const servicios = await db.servicio.findMany({ where: { activo: true }, orderBy: [{ categoria: "asc" }, { nombre: "asc" }] });
  return (
    <section className="space-y-5">
      <h1 className="titulo">Nueva cotización</h1>
      <FormularioCotizacion usuarioId={usuario.id} servicios={servicios} vigenciaInicial={vigenciaEnSieteDias()} />
    </section>
  );
}
