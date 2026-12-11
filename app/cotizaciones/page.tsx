import Link from "next/link";
import { exigirRol } from "../../lib/auth";
import { db } from "../../lib/db";
import { fechaColombia } from "../../lib/formato";

export default async function Cotizaciones() {
  await exigirRol("TIA", "ADMIN");
  const cotizaciones = await db.cotizacion.findMany({
    orderBy: { id: "desc" },
    include: { versiones: { orderBy: { numero: "desc" }, take: 1 }, versionAceptada: { select: { numero: true } } },
  });
  return (
    <section className="space-y-5">
      <Link href="/" className="enlace">Inicio</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="titulo">Cotizaciones</h1>
        <Link href="/cotizaciones/nueva" className="boton">Nueva cotización</Link>
      </div>
      {cotizaciones.length === 0 && <p className="panel">Aún no hay cotizaciones guardadas.</p>}
      <ul className="space-y-3">
        {cotizaciones.map((cotizacion) => {
          const actual = cotizacion.versiones[0];
          const estado = actual.enviada ? "Enviada" : actual.emitida ? "Emitida" : "Borrador";
          return <li key={cotizacion.id}>
            <Link className="panel flex flex-wrap items-center justify-between gap-3 hover:border-musgo" href={`/cotizaciones/${actual.id}`}>
              <div>
                <h2 className="font-semibold">#{cotizacion.id} · {actual.cliente}</h2>
                <p className="text-sm">{actual.fechaEvento ? fechaColombia(actual.fechaEvento) : "Fecha del evento por acordar"}</p>
              </div>
              <div className="text-sm">
                <p>Versión {actual.numero} · {estado}</p>
                {cotizacion.versionAceptada && <p className="font-semibold">Versión aceptada: {cotizacion.versionAceptada.numero}</p>}
              </div>
            </Link>
          </li>;
        })}
      </ul>
    </section>
  );
}
