import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirRol } from "../../../lib/auth";
import { incluirVersion, numeroId } from "../../../lib/cotizacion";
import { db } from "../../../lib/db";
import { calcularTotales, cop, fechaColombia } from "../../../lib/formato";
import { crearVersion, marcarEnviada } from "../acciones";
import { AceptarVersion } from "../aceptar";
import { CompartirPDF } from "../compartir";
import { ConfirmarGuardado } from "../borrador-local";
import { FormularioCotizacion } from "../formulario";

const fechaAceptacion = new Intl.DateTimeFormat("es-CO", {
  timeZone: "America/Bogota", dateStyle: "medium", timeStyle: "short",
});

export default async function DetalleCotizacion({ params }: { params: Promise<{ version: string }> }) {
  const usuario = await exigirRol("TIA", "ADMIN");
  const id = numeroId((await params).version);
  if (id === null) notFound();
  const version = await db.version.findUnique({ where: { id }, include: incluirVersion });
  if (!version) notFound();
  const { cotizacion } = version;
  const anterior = cotizacion.versiones.find((item) => item.id === cotizacion.versionAceptadaId) ?? null;
  const aceptada = cotizacion.versionAceptadaId === id;
  const ultimoEvento = cotizacion.historialAceptaciones[0]?.id ?? null;
  const totales = calcularTotales(version.lineas, version.descuento, version.anticipo);
  const ultima = cotizacion.versiones[0].id === id;
  const servicios = version.emitida ? [] : await db.servicio.findMany({
    where: { activo: true },
    orderBy: [{ categoria: "asc" }, { nombre: "asc" }],
  });
  const referencia = `#${cotizacion.id} · Versión ${version.numero}`;

  return (
    <section className="space-y-5">
      <ConfirmarGuardado id={id} revision={version.revision} />
      <Link href="/cotizaciones" className="enlace inline-flex min-h-12 items-center">Volver a Guardadas</Link>
      <div className="space-y-1">
        <h1 className="titulo">Cotización #{cotizacion.id}</h1>
        <p className="text-piedra">Versión {version.numero} · {aceptada ? "Aceptada por el cliente" : version.enviada ? "Enviada" : version.emitida ? "Emitida" : "Borrador"}</p>
      </div>
      {cotizacion.versiones.length > 1 && (
        <nav className="panel flex flex-wrap gap-3" aria-label="Historial de versiones">
          {cotizacion.versiones.map((item) => (
            <Link key={item.id} href={`/cotizaciones/${item.id}`}
              aria-current={item.id === id ? "page" : undefined} className={item.id === id ? "boton" : "secundario"}>
              Versión {item.numero}{item.id === cotizacion.versionAceptadaId ? " · Aceptada" : ""}
            </Link>
          ))}
        </nav>
      )}
      {!version.emitida ? <FormularioCotizacion key={`${id}-${version.revision}`} usuarioId={usuario.id} version={version} servicios={servicios} /> : <>
        <section className="panel space-y-4">
          <h2 className="subtitulo">Enviar al cliente</h2>
          <CompartirPDF key={id} url={`/cotizaciones/${id}/pdf`} telefono={version.telefono}
            archivo={`cotizacion-${cotizacion.id}-v${version.numero}.pdf`}
            mensaje={`Hola, ${version.cliente}. Te comparto la cotización ${referencia} para tu evento. Total: ${cop(totales.total)}. Vigente hasta el ${fechaColombia(version.vigencia)}.`} />
          <div className="flex flex-wrap gap-2">
            {!version.enviada && <form action={marcarEnviada.bind(null, id)}><button className="secundario">Marcar como enviada</button></form>}
            {version.enviada && !aceptada && <AceptarVersion key={`${id}-${ultimoEvento ?? "sin-aceptar"}`}
              id={id} numero={version.numero} anterior={anterior} eventoAnteriorId={ultimoEvento} />}
            {ultima && <form action={crearVersion.bind(null, id)}><button className="secundario">Crear nueva versión</button></form>}
          </div>
        </section>
        <section className="panel space-y-4">
          <div>
            <h2 className="subtitulo">{version.cliente}</h2>
            <p>{version.telefono}</p>
            {version.fechaEvento && <p>{fechaColombia(version.fechaEvento)}</p>}
            {version.lugar && <p>{version.lugar}</p>}
            <p>Válida hasta el {fechaColombia(version.vigencia)}</p>
          </div>
          <ul className="divide-y divide-contorno border-y border-contorno">
            {version.lineas.map((linea) => (
              <li key={linea.id} className="space-y-1 py-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <h3 className="font-semibold">{linea.descripcion}</h3><strong>{cop(linea.cantidad * linea.precioCobrado)}</strong>
                </div>
                <p className="text-base">{linea.cantidad} × {cop(linea.precioCobrado)} por {linea.unidad}</p>
                <p className="text-base">{linea.incluye}</p>
                {linea.fueraDeRango && <p className="aviso">Precio fuera del rango del catálogo.</p>}
              </li>
            ))}
          </ul>
          <dl className="ml-auto max-w-sm space-y-1">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{cop(totales.subtotal)}</dd></div>
            <div className="flex justify-between"><dt>Descuento</dt><dd>{cop(version.descuento)}</dd></div>
            <div className="flex justify-between font-semibold"><dt>Total</dt><dd>{cop(totales.total)}</dd></div>
            <div className="flex justify-between"><dt>Anticipo solicitado</dt><dd>{cop(version.anticipo)}</dd></div>
            <div className="flex justify-between font-semibold"><dt>Saldo previsto</dt><dd>{cop(totales.saldo)}</dd></div>
          </dl>
        </section>
      </>}
      {cotizacion.historialAceptaciones.length > 0 && <section className="panel space-y-3">
        <h2 className="subtitulo">Historial de aceptaciones</h2>
        <ul className="space-y-2">
          {cotizacion.historialAceptaciones.map((evento) => (
            <li key={evento.id} className="text-base">
              <Link className="enlace inline-flex min-h-12 items-center" href={`/cotizaciones/${evento.version.id}`}>Versión {evento.version.numero}</Link>
              {" · "}{evento.usuario?.nombre ?? "Usuario sin registrar"}
              {" · "}{evento.registradaEn ? fechaAceptacion.format(evento.registradaEn) : "Fecha sin registrar"}
            </li>
          ))}
        </ul>
      </section>}
    </section>
  );
}
