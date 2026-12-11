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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="titulo">Cotizaciones guardadas</h1>
        <Link href="/cotizaciones/nueva" className="boton">Nueva cotización</Link>
      </div>
      {cotizaciones.length === 0 && <p className="panel">Aún no hay cotizaciones guardadas.</p>}
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {cotizaciones.map((cotizacion) => {
          const actual = cotizacion.versiones[0];
          const versionAceptada = cotizacion.versionAceptada?.numero;
          const aceptada = versionAceptada === actual.numero;
          const estado = aceptada ? "Aceptada" : actual.enviada ? "Enviada" : actual.emitida ? "Emitida · por enviar" : "Borrador";
          const tonoEstado = aceptada ? "bg-menta text-musgo"
            : actual.enviada ? "bg-rubor text-terracota" : actual.emitida ? "bg-[#fef3d6] text-[#5c4309]" : "bg-papel text-piedra";
          return <li className="min-w-0" key={cotizacion.id}>
            <Link className="panel flex h-full min-h-12 flex-col items-start gap-3 hover:border-musgo hover:bg-papel" href={`/cotizaciones/${actual.id}`}>
              <span className="codigo">#{cotizacion.id} · Versión {actual.numero}</span>
              <h2 className="break-words text-xl font-semibold">{actual.cliente}</h2>
              <p className="text-piedra">{actual.fechaEvento ? fechaColombia(actual.fechaEvento) : "Fecha del evento por acordar"}</p>
              <div className="flex flex-wrap gap-2">
                <span className={`etiqueta ${tonoEstado}`}>{estado}</span>
                {versionAceptada !== undefined && !aceptada &&
                  <span className="etiqueta bg-menta text-musgo">Versión {versionAceptada} aceptada</span>}
              </div>
            </Link>
          </li>;
        })}
      </ul>
    </section>
  );
}
