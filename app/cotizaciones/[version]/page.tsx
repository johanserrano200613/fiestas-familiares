import { flujoEventos, margenObjetivo } from "../../../lib/negocio";
import { EstadoAvisos } from "../../agenda/estado-avisos";
import { FichaFinanzas } from "../../finanzas/ficha";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirRol } from "../../../lib/auth";
import { incluirVersion, numeroId, serviciosParaCotizar, versionParaCotizar } from "../../../lib/cotizacion";
import { etiquetaPresupuesto, leerPresupuesto } from "../../../lib/presupuesto";
import { ventaObjetivo } from "../../../lib/costos";
import { db } from "../../../lib/db";
import { calcularTotales, cop } from "../../../lib/formato";
import { crearVersion, marcarEnviada, retirarEnlace } from "../acciones";
import { AceptarVersion } from "../aceptar";
import { enlacePublicoPDF } from "../../../lib/certificacion-pdf";
import { EnviarWhatsApp } from "../enviar-whatsapp";
import { CompartirPDF } from "../compartir";
import { ConfirmarGuardado } from "../borrador-local";
import { GuardarPlantilla } from "../guardar-plantilla";
import { FormularioCotizacion } from "../formulario";

const fechaAceptacion = new Intl.DateTimeFormat("es-CO", {
  timeZone: "America/Bogota", dateStyle: "medium", timeStyle: "short",
});

export default async function DetalleCotizacion({ params }: { params: Promise<{ version: string }> }) {
  const usuario = await exigirRol("TIA", "ADMIN");
  const admin = usuario.rol === "ADMIN";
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
  const servicios = version.emitida ? [] : await serviciosParaCotizar(admin);
  const responsables = admin && flujoEventos() ? await db.usuario.findMany({
    where:{rol:"RESPONSABLE",activo:true},select:{id:true,nombre:true},orderBy:{nombre:"asc"},
  }) : [];
  const objetivo = admin ? margenObjetivo() : null;
  const presupuesto = admin && version.emitida ? leerPresupuesto(version.presupuestoInterno) : null;
  const alertaPrivada = admin && version.emitida ? (presupuesto ? etiquetaPresupuesto(presupuesto)
    : version.costoEstimado === null ? "Costos incompletos"
      : totales.total <= version.costoEstimado || (objetivo !== null && totales.total < ventaObjetivo(version.costoEstimado, objetivo)) ? "Bajo margen" : null)
    : null;
  const estado = aceptada ? "Aceptada por el cliente" : version.enviada ? "Enviada" : version.emitida ? "Emitida" : "Borrador";
  const publica = !version.revocado && version.codigoCliente && version.sha256PDFPublico ? enlacePublicoPDF(version.codigoCliente, "c") : null;
  const mensaje = `Hola, ${version.cliente}. Te comparto la cotización N.º ${cotizacion.id}.${publica ? "\n" + publica : ""}`;
  const whatsapp = `https://wa.me/${version.telefono.replace(/^\+/, "")}?text=${encodeURIComponent(mensaje)}`;

  return (
    <section className={version.emitida ? "mx-auto max-w-2xl space-y-4" : "space-y-5"}>
      <ConfirmarGuardado id={id} revision={version.revision} />
      {!version.emitida && <Link href="/cotizaciones" className="enlace inline-flex min-h-12 items-center">Volver a Guardadas</Link>}
      <div className="space-y-1">
        <h1 className="titulo">Cotización #{cotizacion.id}</h1>
        <p className="text-piedra">Versión {version.numero} · {estado}</p>
        {version.emitida && <><p className="break-words">{version.cliente}</p>
          <p className="text-xl font-semibold">Total {cop(totales.total)}</p></>}
        {alertaPrivada && <p className="etiqueta bg-rubor text-terracota">{alertaPrivada} · Solo administración</p>}
      </div>
      {!version.emitida ? <FormularioCotizacion admin={admin} equipo={flujoEventos()} responsables={responsables} margen={objetivo} key={`${id}-${version.revision}`} usuarioId={usuario.id} version={versionParaCotizar(version, admin)} servicios={servicios} /> : <>
        {aceptada && flujoEventos() && <>
          <EstadoAvisos cotizacionId={cotizacion.id} versionId={id}/>
          <FichaFinanzas id={id} nombre={usuario.nombre} admin={usuario.rol==="ADMIN"}/>
        </>}
        {version.revocado && <p className="aviso">Enlace retirado. Emite otra versión para compartir.</p>}
        {publica && <EnviarWhatsApp key={id} id={id} href={whatsapp} enviada={Boolean(version.enviada)} />}
        {(version.enviada || (flujoEventos() && version.emitida)) && !version.revocado && !aceptada && <AceptarVersion key={`${id}-${ultimoEvento ?? "sin-aceptar"}`}
          id={id} numero={version.numero} anterior={anterior} eventoAnteriorId={ultimoEvento} />}
      </>}
      <details className="panel">
        <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Más opciones</summary>
        <div className="space-y-3 pt-2">
          {version.emitida && <>
            {publica && <form action={retirarEnlace.bind(null,id)} className="space-y-2">
              <p>Al compartir se ocultan el nombre, el teléfono y el lugar. Revisa los detalles escritos a mano.</p>
              <label><input type="checkbox" name="confirmar" value="si" required/> Retirar el enlace de esta versión definitivamente</label>
              <button className="secundario">Retirar enlace</button>
            </form>}
            <CompartirPDF key={id} compartirUrl={publica ? publica+"?pdf=1" : undefined} url={`/cotizaciones/${id}/pdf`} archivo={`cotizacion-${cotizacion.id}-v${version.numero}.pdf`} />
            {!publica && <>
              <p>Emite una nueva versión para compartir un enlace con PDF público.</p>
              {!version.enviada && <form action={marcarEnviada.bind(null, id)}>
                <button className="secundario">Marcar como enviada</button>
              </form>}
            </>}
            {ultima && <form action={crearVersion.bind(null, id)}><button className="secundario">Crear nueva versión</button></form>}
          </>}
          {version.lineas.some((linea) => linea.servicioId !== null) && <GuardarPlantilla id={id} />}
          {cotizacion.versiones.length > 1 && <nav className="flex flex-wrap gap-3" aria-label="Historial de versiones">
            {cotizacion.versiones.map((item) => <Link key={item.id} href={`/cotizaciones/${item.id}`}
              aria-current={item.id === id ? "page" : undefined} className="secundario">Versión {item.numero}</Link>)}
          </nav>}
          {cotizacion.historialAceptaciones.length > 0 && <section className="space-y-3">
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
          <Link href="/cotizaciones" className="enlace inline-flex min-h-12 items-center">Volver a Guardadas</Link>
        </div>
      </details>
    </section>
  );
}
